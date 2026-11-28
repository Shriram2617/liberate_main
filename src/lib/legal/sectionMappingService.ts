// Section mapping service
//
// Takes a CONFIRMED CaseExtraction and produces SectionMapping[] —
// each extracted section string is looked up against the verified
// legal knowledge base (sections.ts). For every section we record:
//   - official description, punishment, bailable/non-bailable,
//     cognizable/non-cognizable, triable court, bail provision
//   - source URL and effective date
//   - IPC↔BNS equivalent (informational only)
//   - flags for unmapped / ambiguous / mis-read / special-act sections
//
// The legal framework (IPC vs BNS) is decided by the offence
// (incident) date — substantive law follows the offence date.
// Procedural law (BNSS vs CrPC) is decided separately but for the
// starting scope we use BNSS for offences on/after 2024-07-01 and
// flag the procedural framework for legal review on pre-2024 cases.
//
// This is DETERMINISTIC: same confirmed extraction → same mappings.
// No LLM, no mock data. Sections not in the verified DB are flagged
// "unmapped" with "No verified source available" — never invented.

import type { CaseExtraction, SectionMapping, LegalFramework } from '../../types/case'
import {
  findSection,
  findSectionByNumber,
  determineFramework,
  type LegalSectionData,
  COVERED_SECTIONS,
} from './sections'

// ---- Types ----

export interface SectionMappingResult {
  mappings: SectionMapping[]
  framework: 'IPC' | 'BNS' | 'mixed' | 'unknown'
  frameworkNotes: string[]
  unmappedSections: string[]
  coveredSectionsList: string[]
}

// ---- Helpers ----

// Parse a raw section string like "302", "294(b)", "323 r/w 506",
// "u/s 302 IPC", "sec 324(2)" into components
export interface ParsedSection {
  act: string | null
  sectionNumber: string
  subSections: string[]
  readWith: string[]
  raw: string
}

export function parseSectionString(raw: string): ParsedSection {
  const cleaned = raw.trim()

  // Extract act if present: "302 IPC", "u/s 302 BNS"
  const actMatch = cleaned.match(/\b(IPC|BNS|CrPC|BNSS)\b/i)
  const act = actMatch ? actMatch[1].toUpperCase() : null

  // Remove the act suffix for further parsing
  let withoutAct = cleaned.replace(/\b(IPC|BNS|CrPC|BNSS)\b/gi, '').trim()

  // Remove prefixes like "u/s", "section", "sec.", "s."
  withoutAct = withoutAct.replace(/^(?:u\/s|section|sec\.?|s\.)\s*/i, '').trim()

  // Handle "read with" / "r/w" — split into main + read-with
  const readWithSplit = withoutAct.split(/\s*(?:read\s+with|r\/w|rw)\s*/i)
  const mainPart = readWithSplit[0] || ''
  const readWithParts = readWithSplit.slice(1).map((s) => s.trim()).filter(Boolean)

  // Extract sub-sections from main part: "324(2)(a)" → section "324", subs ["(2)", "(a)"]
  const mainMatch = mainPart.match(/^(\d+[A-Za-z]?)((?:\([^)]+\))*)/)
  let sectionNumber = ''
  let subSections: string[] = []

  if (mainMatch) {
    sectionNumber = mainMatch[1]
    if (mainMatch[2]) {
      subSections = mainMatch[2].match(/\([^)]+\)/g) || []
    }
  } else {
    // Fallback: take the whole main part as the section number
    sectionNumber = mainPart.replace(/[()]/g, '').trim()
  }

  return {
    act,
    sectionNumber: sectionNumber.toUpperCase(),
    subSections,
    readWith: readWithParts,
    raw: cleaned,
  }
}

// Detect common Special Acts that have their own bail restrictions
const SPECIAL_ACT_PATTERNS: Array<{ pattern: RegExp; act: string }> = [
  { pattern: /\bNDPS\b/i, act: 'NDPS Act' },
  { pattern: /\bPMLA\b/i, act: 'PMLA' },
  { pattern: /\bUAPA\b/i, act: 'UAPA' },
  { pattern: /\bSC\s*\/\s*ST\b/i, act: 'SC/ST Act' },
  { pattern: /\bPOCSO\b/i, act: 'POCSO Act' },
]

function detectSpecialActs(ocrText: string): string[] {
  const found: string[] = []
  for (const { pattern, act } of SPECIAL_ACT_PATTERNS) {
    if (pattern.test(ocrText)) {
      found.push(act)
    }
  }
  return found
}

// ---- Core mapping function ----

export function mapSections(
  extraction: CaseExtraction,
  ocrText?: string,
): SectionMappingResult {
  const sectionsField = extraction.legal.sections
  const rawSections = (sectionsField.value as string[] | null) || []
  const actsField = extraction.legal.acts
  const foundActs = (actsField.value as string[] | null) || []

  // Determine framework from offence (incident) date
  const incidentDate = extraction.facts.incident_date.value as string | null
  const framework = determineFramework(incidentDate || '')

  const frameworkNotes: string[] = []
  const mappings: SectionMapping[]
  const unmappedSections: string[] = []

  // Detect special acts from OCR text or extracted acts
  const specialActs = ocrText ? detectSpecialActs(ocrText) : []
  for (const act of foundActs) {
    if (/\bNDPS\b/i.test(act) && !specialActs.includes('NDPS Act')) specialActs.push('NDPS Act')
    if (/\bPMLA\b/i.test(act) && !specialActs.includes('PMLA')) specialActs.push('PMLA')
    if (/\bUAPA\b/i.test(act) && !specialActs.includes('UAPA')) specialActs.push('UAPA')
    if (/\bPOCSO\b/i.test(act) && !specialActs.includes('POCSO Act')) specialActs.push('POCSO Act')
  }

  if (specialActs.length > 0) {
    frameworkNotes.push(
      `Special Act(s) detected: ${specialActs.join(', ')}. These Acts have their own bail restrictions that must be checked before any general BNSS/CrPC rule applies.`,
    )
  }

  if (framework === 'IPC') {
    frameworkNotes.push(
      'Offence date is before 2024-07-01. Substantive law: IPC. Procedural law: CrPC (with transition provisions). BNSS bail provisions shown for reference where applicable per the Supreme Court August 2024 order on s.479.',
    )
  } else if (framework === 'BNS') {
    frameworkNotes.push(
      'Offence date is on or after 2024-07-01. Substantive law: BNS. Procedural law: BNSS.',
    )
  } else {
    frameworkNotes.push(
      'Offence date is missing or unclear. Legal framework could not be determined automatically. IPC/BNS sections are shown where matched — a lawyer must confirm the applicable framework.',
    )
  }

  // If no sections extracted, return empty mappings
  if (rawSections.length === 0) {
    return {
      mappings: [],
      framework,
      frameworkNotes,
      unmappedSections: [],
      coveredSectionsList: COVERED_SECTIONS,
    }
  }

  const seen = new Set<string>()
  mappings = [] as SectionMapping[]

  for (const rawSection of rawSections) {
    const parsed = parseSectionString(rawSection)

    if (!parsed.sectionNumber || parsed.sectionNumber.length === 0) {
      unmappedSections.push(rawSection)
      continue
    }

    // Dedup key
    const dedupKey = `${parsed.act || framework}-${parsed.sectionNumber}`
    if (seen.has(dedupKey)) continue
    seen.add(dedupKey)

    // Try to find in the legal DB
    // First try with the detected act, then by number alone
    let sectionData: LegalSectionData | null = null

    if (parsed.act) {
      sectionData = findSection(parsed.act, parsed.sectionNumber)
    }

    // If no act specified, try the framework-appropriate act first
    if (!sectionData && !parsed.act) {
      const frameworkAct = framework === 'IPC' ? 'IPC' : framework === 'BNS' ? 'BNS' : null
      if (frameworkAct) {
        sectionData = findSection(frameworkAct, parsed.sectionNumber)
      }
    }

    // Fallback: search by number alone across all sections
    if (!sectionData) {
      sectionData = findSectionByNumber(parsed.sectionNumber)
    }

    // Build flags
    const flags: string[] = []

    if (!sectionData) {
      flags.push('unmapped')
      unmappedSections.push(rawSection)
    } else {
      // Check if the matched section's act is consistent with the framework
      if (framework === 'IPC' && sectionData.act === 'BNS') {
        flags.push('framework_mismatch')
        flags.push('needs_legal_review')
      } else if (framework === 'BNS' && sectionData.act === 'IPC') {
        flags.push('framework_mismatch')
        flags.push('needs_legal_review')
      }
    }

    // Check for sub-sections that might change bailability
    if (parsed.subSections.length > 0 && sectionData) {
      flags.push('has_sub_sections')
    }

    // Check for read-with provisions
    if (parsed.readWith.length > 0) {
      flags.push('read_with')
    }

    // Check for attempt/abetment/common intention modifiers
    const lowerRaw = rawSection.toLowerCase()
    if (/\battempt\b/i.test(lowerRaw) || /\bs\s*\.?\s*511\b/i.test(lowerRaw)) {
      flags.push('attempt')
    }
    if (/\babet\b/i.test(lowerRaw) || /\bs\s*\.?\s*107\b/i.test(lowerRaw) || /\bs\s*\.?\s*108\b/i.test(lowerRaw)) {
      flags.push('abetment')
    }
    if (/common\s+intention/i.test(lowerRaw) || /\bs\s*\.?\s*34\b/i.test(lowerRaw)) {
      flags.push('common_intention')
    }

    // Special act flag
    if (specialActs.length > 0) {
      flags.push('special_act_restriction')
    }

    // Build the mapping
    const mapping: SectionMapping = {
      id: '', // will be assigned by DB on save
      act: (sectionData?.act as LegalFramework) || (parsed.act as LegalFramework) || (framework === 'IPC' ? 'IPC' : framework === 'BNS' ? 'BNS' : 'SpecialAct'),
      section_number: parsed.sectionNumber,
      sub_sections: parsed.subSections,
      read_with: parsed.readWith,
      official_description: sectionData?.description || 'No verified source available.',
      punishment: sectionData?.punishment || 'No verified source available.',
      bailable: (sectionData?.bailable as 'bailable' | 'non_bailable') || 'unknown',
      cognizable: (sectionData?.cognizable as 'cognizable' | 'non_cognizable') || 'unknown',
      triable_court: sectionData?.triable_by || 'No verified source available.',
      bail_provision: sectionData?.bail_provision || 'No verified source available.',
      source_id: null,
      source_url: sectionData?.source_url || null,
      effective_date: sectionData?.effective_from || null,
      ipc_bns_equivalent: sectionData?.ipc_bns_equivalent || null,
      flags,
    }

    mappings.push(mapping)
  }

  return {
    mappings,
    framework,
    frameworkNotes,
    unmappedSections,
    coveredSectionsList: COVERED_SECTIONS,
  }
}

// ---- Database operations ----

export async function saveSectionMappings(
  caseId: string,
  mappings: SectionMapping[],
): Promise<void> {
  const { supabase } = await import('../supabaseClient')

  const rows = mappings.map((m) => ({
    case_id: caseId,
    act: m.act,
    section_number: m.section_number,
    sub_sections: m.sub_sections,
    read_with: m.read_with,
    official_description: m.official_description,
    punishment: m.punishment,
    bailable: m.bailable,
    cognizable: m.cognizable,
    triable_court: m.triable_court,
    bail_provision: m.bail_provision,
    source_url: m.source_url,
    effective_date: m.effective_date,
    ipc_bns_equivalent: m.ipc_bns_equivalent,
    flags: m.flags,
  }))

  const { error } = await supabase.from('section_mappings').insert(rows as any)

  if (error) {
    throw new Error(`Failed to save section mappings: ${error.message}`)
  }

  // Update case status to assessment_pending
  await supabase
    .from('cases')
    .update({ status: 'assessment_pending' })
    .eq('id', caseId)
}

export async function loadSectionMappings(
  caseId: string,
): Promise<SectionMapping[] | null> {
  const { supabase } = await import('../supabaseClient')

  const { data, error } = await supabase
    .from('section_mappings')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: true })

  if (error || !data || data.length === 0) {
    return null
  }

  return data.map((row: any) => ({
    id: row.id,
    act: row.act as LegalFramework,
    section_number: row.section_number,
    sub_sections: row.sub_sections || [],
    read_with: row.read_with || [],
    official_description: row.official_description || '',
    punishment: row.punishment || '',
    bailable: row.bailable as 'bailable' | 'non_bailable' | 'unknown',
    cognizable: row.cognizable as 'cognizable' | 'non_cognizable' | 'unknown',
    triable_court: row.triable_court || '',
    bail_provision: row.bail_provision || '',
    source_id: row.source_id,
    source_url: row.source_url,
    effective_date: row.effective_date,
    ipc_bns_equivalent: row.ipc_bns_equivalent,
    flags: row.flags || [],
  }))
}
