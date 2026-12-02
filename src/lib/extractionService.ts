// Case extraction service
//
// Parses OCR text from an FIR and extracts structured case data into
// the CaseExtraction schema. This is a DETERMINISTIC pattern-based
// extraction — no LLM, no mock data. Same input = same output.
//
// The extraction is conservative: it only marks a field as 'found'
// when it has reasonable confidence in the pattern match. Anything
// ambiguous stays 'not_mentioned' or 'needs_verification'.
//
// Most bail-related facts (arrest date, remand date, custody start,
// charge sheet date, prior convictions) are NOT in an FIR. Those
// fields stay 'not_mentioned' and must be entered manually or from
// other documents (remand orders, charge sheets).

import type { CaseExtraction, ExtractedField, Confidence, FieldStatus } from '../types/case'
import { emptyExtraction } from '../types/case'

// ---- Helpers ----

function foundField<T>(
  value: T,
  sourcePassage: string,
  confidence: Confidence = 'high',
  page: number | null = null
): ExtractedField<T> {
  return {
    value,
    status: 'found' as FieldStatus,
    confidence,
    source_passage: sourcePassage,
    source_page: page,
    supplied_by: 'extraction',
    extracted_value: value,
    corrected_value: null,
  }
}

function notMentionedField<T>(): ExtractedField<T> {
  return {
    value: null,
    status: 'not_mentioned' as FieldStatus,
    confidence: 'low',
    source_passage: null,
    source_page: null,
    supplied_by: 'extraction',
    extracted_value: null,
    corrected_value: null,
  }
}

function needsVerificationField<T>(
  value: T,
  sourcePassage: string,
  confidence: Confidence = 'medium',
  page: number | null = null
): ExtractedField<T> {
  return {
    value,
    status: 'needs_verification' as FieldStatus,
    confidence,
    source_passage: sourcePassage,
    source_page: page,
    supplied_by: 'extraction',
    extracted_value: value,
    corrected_value: null,
  }
}

// Extract the passage context around a match (up to 80 chars each side)
function extractContext(text: string, matchIndex: number, matchLength: number): string {
  const start = Math.max(0, matchIndex - 80)
  const end = Math.min(text.length, matchIndex + matchLength + 80)
  return text.substring(start, end).replace(/\s+/g, ' ').trim()
}

// ---- Extraction patterns ----

// FIR number patterns: "FIR No. 229/2023", "FIR No. 1/2023", "First Information Report No. 1040/2020"
const FIR_NUMBER_PATTERNS = [
  /FIR\s*(?:No\.?|Number|num\.?)\s*[:.]?\s*(\d{1,6}\s*\/\s*\d{2,4})/i,
  /First\s+Information\s+Report\s*(?:No\.?|Number)\s*[:.]?\s*(\d{1,6}\s*\/\s*\d{2,4})/i,
  /FIR\s*(?:No\.?|Number|num\.?)\s*[:.]?\s*(\d{1,6})(?!\s*\/)/i,
  /(?:^|\s)(\d{1,6}\/\d{4})\s*$/im,
]

// Date patterns: DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY
const DATE_PATTERN = /(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/g

// Section patterns: "Section 302", "u/s 302 IPC", "sec. 294(b)", "S.323"
const SECTION_PATTERNS = [
  /(?:section|sec\.?|s\.?)\s*(\d+[A-Za-z]?(?:\s*\([^)]+\))*)/gi,
  /u\s*\/\s*s\s*[:.]?\s*(\d+[A-Za-z]?(?:\s*\([^)]+\))*)/gi,
  /(\d+[A-Za-z]?(?:\s*\([^)]+\))*)\s*(?:IPC|BNS|CrPC|BNSS)/gi,
]

// Act patterns
const ACT_PATTERNS = [
  /\b(Indian Penal Code|IPC)\b/gi,
  /\b(Bharatiya Nyaya Sanhita|BNS)\b/gi,
  /\b(Code of Criminal Procedure|CrPC)\b/gi,
  /\b(Bharatiya Nagarik Suraksha Sanhita|BNSS)\b/gi,
]

// Police station patterns
const POLICE_STATION_PATTERNS = [
  /(?:police\s+station|P\.?\s*S\.?|ps)\s*[:.]?\s*([A-Za-z][A-Za-z\s]+?)(?=\s+(?:district|dist\.?|year|FIR|date)\b|[,\n]|$)/i,
  /(?:registered\s+at|lodged\s+at)\s*[:.]?\s*([A-Za-z][A-Za-z\s]+?)(?=\s+(?:district|dist\.?|year|FIR|date)\b|[,\n]|$)/i,
]

// District patterns
const DISTRICT_PATTERNS = [
  /(?:district|dist\.?)\s*[:.]?\s*([A-Za-z][A-Za-z\s]+?)(?=\s+(?:P\.?\s*S\.?|police\s+station|state|year|FIR|date)\b|[,\n]|$)/i,
]

// State patterns (common Indian states)
const STATE_PATTERNS = [
  /\b(Tamil Nadu|Kerala|Karnataka|Andhra Pradesh|Telangana|Maharashtra|Gujarat|Rajasthan|Uttar Pradesh|Bihar|West Bengal|Odisha|Madhya Pradesh|Punjab|Haryana|Delhi|Jharkhand|Chhattisgarh|Assam|Himachal Pradesh|Uttarakhand|Goa|Manipur|Meghalaya|Mizoram|Nagaland|Sikkim|Tripura|Arunachal Pradesh)\b/i,
]

// Complainant patterns: "Complainant: X", "Complainant Name: X", "De facto complainant: X"
const COMPLAINANT_PATTERNS = [
  /(?:complainant\s*\/\s*informant|informant\s*\/\s*complainant)\s*(?:\([^)]+\)\s*)?(?:name)?\s*[:.]?\s*([A-Za-z][A-Za-z\s]+?)(?=\s+\([cd]\)|\s+(?:date|nationality|address|accused)\b|$|\n)/i,
  /(?:complainant|de\s+facto\s+complainant)\s*(?:name)?\s*[:.]?\s*([A-Z][a-zA-Z\s]+?)(?:\s*(?:accused|victim|age|$|\n))/i,
]

// Accused patterns: "Accused: X", "Accused Name: X"
const ACCUSED_PATTERNS = [
  /(?:accused)\s*(?:name)?\s*[:.]?\s*([A-Z][a-zA-Z\s]+?)(?:\s*(?:complainant|victim|age|s\/o|d\/o|w\/o|son|daughter|wife|$|\n))/i,
]

// Age patterns: "Age: 25", "aged 25 years", "age 25"
const AGE_PATTERNS = [
  /(?:age|aged)\s*[:.]?\s*(\d{1,3})\s*(?:years|yrs|year)?/i,
  /(\d{1,3})\s*(?:years|yrs)\s*(?:old|of age)/i,
]

// ---- Main extraction function ----

export function extractCaseData(ocrText: string): CaseExtraction {
  const extraction = emptyExtraction()

  if (!ocrText || ocrText.trim().length === 0) {
    return extraction
  }

  const text = ocrText

  // --- FIR Number ---
  for (const pattern of FIR_NUMBER_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      let firNumber = match[1].replace(/\s+/g, '')
      if (!firNumber.includes('/')) {
        const nearbyYear = text.slice(Math.max(0, idx - 120), idx + 180).match(/\byear\s*[:.]?\s*(\d{4})\b/i)
        if (nearbyYear) firNumber = `${firNumber}/${nearbyYear[1]}`
      }
      extraction.case.fir_number = foundField(
        firNumber,
        extractContext(text, idx, match[0].length),
        'high'
      )
      break
    }
  }

  // --- Registration Date ---
  // Look for dates near "registered" or "date of registration" or first date in document
  const regDateMatch = text.match(/(?:date\s+of\s+registration|registered\s+on|registration\s+date|date)\s*[:.]?\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i)
  if (regDateMatch && regDateMatch[1]) {
    const idx = regDateMatch.index || 0
    extraction.case.registration_date = foundField(
      normalizeDate(regDateMatch[1]),
      extractContext(text, idx, regDateMatch[0].length),
      'medium'
    )
  } else {
    // Try first date in the document as a fallback (low confidence)
    const firstDate = text.match(DATE_PATTERN)
    if (firstDate) {
      const idx = text.indexOf(firstDate[0])
      extraction.case.registration_date = needsVerificationField(
        normalizeDate(firstDate[0]),
        extractContext(text, idx, firstDate[0].length),
        'low'
      )
    }
  }

  // --- Police Station ---
  for (const pattern of POLICE_STATION_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      const stationName = match[1].trim()
      extraction.case.police_station = foundField(
        stationName,
        extractContext(text, idx, match[0].length),
        'medium'
      )
      break
    }
  }

  // --- District ---
  for (const pattern of DISTRICT_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      extraction.case.district = foundField(
        match[1].trim(),
        extractContext(text, idx, match[0].length),
        'medium'
      )
      break
    }
  }

  // --- State ---
  for (const pattern of STATE_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      extraction.case.state = foundField(
        match[1],
        extractContext(text, idx, match[0].length),
        'high'
      )
      break
    }
  }

  // --- Acts ---
  const foundActs = new Set<string>()
  for (const pattern of ACT_PATTERNS) {
    let match
    const re = new RegExp(pattern.source, pattern.flags)
    while ((match = re.exec(text)) !== null) {
      const actName = match[1]
      // Normalize to abbreviation
      const normalized = actName.toLowerCase().includes('indian penal') ? 'IPC'
        : actName.toLowerCase().includes('bharatiya nyaya') ? 'BNS'
        : actName.toLowerCase().includes('criminal procedure') ? 'CrPC'
        : actName.toLowerCase().includes('nagarik suraksha') ? 'BNSS'
        : actName.toUpperCase()
      foundActs.add(normalized)
    }
  }
  if (foundActs.size > 0) {
    const acts = Array.from(foundActs)
    extraction.legal.acts = foundField(
      acts,
      `Found acts: ${acts.join(', ')}`,
      'high'
    )
  }

  // --- Sections ---
  const foundSections = new Set<string>()
  const addSection = (value: string) => {
    const normalized = value.replace(/\s+/g, '').trim()
    if (/^\d{1,4}[A-Za-z]?(?:\([^)]+\))*$/.test(normalized)) {
      foundSections.add(normalized)
    }
  }

  for (const pattern of SECTION_PATTERNS) {
    let match
    const re = new RegExp(pattern.source, pattern.flags)
    while ((match = re.exec(text)) !== null) {
      const matchStart = match.index ?? 0
      const beforeMatch = text.slice(Math.max(0, matchStart - 24), matchStart)
      const afterMatch = text.slice(matchStart, matchStart + match[0].length + 40)
      const isFormReference = /under\s*$/i.test(beforeMatch) && /cr\.?\s*p\.?\s*c\.?|crpc/i.test(afterMatch)
      if (match[1] && !isFormReference) addSection(match[1])
    }
  }

  // Printed FIRs often put the complete section list under one table heading:
  // "Sections 294(b) 323 447". Read a short window after each heading so
  // comma-separated and vertically stacked entries are retained.
  const sectionHeading = /\bsections\b\s*[:.]?([\s\S]{0,180})/gi
  let headingMatch
  while ((headingMatch = sectionHeading.exec(text)) !== null) {
    const sectionWindow = headingMatch[1]
    const tokenPattern = /\b(\d{1,4}[A-Za-z]?(?:\s*\([^)]+\))*)(?=\s|,|$)/g
    let tokenMatch
    while ((tokenMatch = tokenPattern.exec(sectionWindow)) !== null) {
      const before = sectionWindow[tokenMatch.index - 1]
      const after = sectionWindow[tokenMatch.index + tokenMatch[0].length]
      const token = tokenMatch[1].replace(/\s+/g, '')
      const number = Number.parseInt(token, 10)
      if (before !== '/' && before !== '-' && after !== '/' && after !== '-' && number < 1900) {
        addSection(token)
      }
    }
  }
  if (foundSections.size > 0) {
    const sections = Array.from(foundSections)
    extraction.legal.sections = foundField(
      sections,
      `Found sections: ${sections.join(', ')}`,
      'medium' // OCR may misread section numbers
    )
  }

  // --- Complainant ---
  for (const pattern of COMPLAINANT_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      extraction.parties.complainant = foundField(
        match[1].trim(),
        extractContext(text, idx, match[0].length),
        'medium'
      )
      break
    }
  }

  // --- Accused ---
  for (const pattern of ACCUSED_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      extraction.parties.accused = foundField(
        match[1].trim(),
        extractContext(text, idx, match[0].length),
        'medium'
      )
      break
    }
  }

  // --- Age of Accused ---
  for (const pattern of AGE_PATTERNS) {
    const match = text.match(pattern)
    if (match && match[1]) {
      const idx = match.index || 0
      extraction.bail.age_of_accused = needsVerificationField(
        match[1],
        extractContext(text, idx, match[0].length),
        'low'
      )
      break
    }
  }

  // --- Incident Date ---
  const incidentDateMatch = text.match(/(?:date\s+of\s+incident|incident\s+date|occurred\s+on|occurrence\s+date|occurrence\s+of\s+offence|date\s+from)\s*[^\d]{0,40}(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/i)
  if (incidentDateMatch && incidentDateMatch[1]) {
    const idx = incidentDateMatch.index || 0
    extraction.facts.incident_date = foundField(
      normalizeDate(incidentDateMatch[1]),
      extractContext(text, idx, incidentDateMatch[0].length),
      'medium'
    )
  }

  // --- Incident Place ---
  const placeMatch = text.match(/(?:place\s+of\s+incident|incident\s+place|place\s+of\s+occurrence)\s*[:.]?\s*(?:\([a-z]\)\s*)?([A-Za-z][A-Za-z0-9\s,.'-]+?)(?=\s+(?:date|time|beat|district)\b|$|\n)/i)
  if (placeMatch && placeMatch[1]) {
    const idx = placeMatch.index || 0
    extraction.facts.incident_place = foundField(
      placeMatch[1].trim(),
      extractContext(text, idx, placeMatch[0].length),
      'low'
    )
  }

  // --- Allegations ---
  // Look for text after "allegation" or the main body of the FIR
  const allegationsMatch = text.match(/(?:allegation|alleged|states\s+that|complainant\s+states)\s*[:.]?\s*(.{20,500}?)(?:\s*(?:section|accused|witness|evidence|$))/is)
  if (allegationsMatch && allegationsMatch[1]) {
    extraction.facts.allegations = foundField(
      allegationsMatch[1].trim().substring(0, 500),
      allegationsMatch[1].trim().substring(0, 200),
      'low'
    )
  }

  // --- Bail-related fields ---
  // These are almost never in an FIR. Mark as not_mentioned.
  // They will be filled from remand orders, charge sheets, or manual entry.
  extraction.bail.arrest_date = notMentionedField()
  extraction.bail.first_remand_date = notMentionedField()
  extraction.bail.custody_start = notMentionedField()
  extraction.bail.custody_breaks = notMentionedField()
  extraction.bail.charge_sheet_date = notMentionedField()
  extraction.bail.prior_convictions = notMentionedField()
  extraction.bail.other_pending_cases = notMentionedField()
  extraction.bail.previous_bail_orders = notMentionedField()
  extraction.bail.conditions = notMentionedField()

  return extraction
}

// Normalize date to YYYY-MM-DD format
function normalizeDate(dateStr: string): string {
  const parts = dateStr.split(/[\/\-.]/)
  if (parts.length !== 3) return dateStr

  let [day, month, year] = parts
  if (day.length === 1) day = '0' + day
  if (month.length === 1) month = '0' + month
  if (year.length === 2) year = '20' + year

  return `${year}-${month}-${day}`
}

// Save extraction to database
export async function saveExtraction(
  caseId: string,
  documentId: string,
  extraction: CaseExtraction
): Promise<string> {
  const { supabase } = await import('./supabaseClient')

  const { data, error } = await supabase
    .from('extracted_data')
    .insert({
      case_id: caseId,
      document_id: documentId,
      extraction_json: extraction as any,
      is_confirmed: false,
    })
    .select('id')
    .single()

  if (error || !data) {
    throw new Error(`Failed to save extraction: ${error?.message || 'Unknown error'}`)
  }

  // Update case status
  await supabase
    .from('cases')
    .update({ status: 'extraction_review' })
    .eq('id', caseId)

  return data.id
}

// Update extraction with user corrections (confirmed values)
export async function confirmExtraction(
  extractionId: string,
  confirmedJson: CaseExtraction,
  caseId: string
): Promise<void> {
  const { supabase } = await import('./supabaseClient')

  const { error } = await supabase
    .from('extracted_data')
    .update({
      confirmed_json: confirmedJson as any,
      is_confirmed: true,
      confirmed_at: new Date().toISOString(),
    })
    .eq('id', extractionId)

  if (error) {
    throw new Error(`Failed to confirm extraction: ${error.message}`)
  }

  // Update case status to section_mapping
  await supabase
    .from('cases')
    .update({ status: 'section_mapping' })
    .eq('id', caseId)
}

// Load extraction from database
export async function loadExtraction(caseId: string): Promise<{ extractionId: string; extraction: CaseExtraction; isConfirmed: boolean } | null> {
  const { supabase } = await import('./supabaseClient')

  const { data, error } = await supabase
    .from('extracted_data')
    .select('id, extraction_json, confirmed_json, is_confirmed')
    .eq('case_id', caseId)
    .order('created_at', { ascending: false })
    .maybeSingle()

  if (error || !data) {
    return null
  }

  return {
    extractionId: data.id,
    extraction: data.extraction_json as CaseExtraction,
    isConfirmed: data.is_confirmed,
  }
}
