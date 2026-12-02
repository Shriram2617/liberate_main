// Tests for section mapping service
//
// All tests use synthetic FIR extraction data — no real case data.
// Tests verify: parsing, framework detection, mapping to verified DB,
// unmapped sections, flags, determinism, special acts, empty input.

import { describe, it, expect } from 'vitest'
import { mapSections, parseSectionString } from './sectionMappingService'
import { emptyExtraction } from '../../types/case'
import type { CaseExtraction, ExtractedField } from '../../types/case'

// ---- Helpers ----

function foundField<T>(
  value: T,
  sourcePassage: string,
  confidence: 'high' | 'medium' | 'low' = 'high',
): ExtractedField<T> {
  return {
    value,
    status: 'found',
    confidence,
    source_passage: sourcePassage,
    source_page: null,
    supplied_by: 'extraction',
    extracted_value: value,
    corrected_value: null,
  }
}

function makeExtraction(
  sections: string[],
  acts: string[],
  incidentDate: string | null,
): CaseExtraction {
  const ext = emptyExtraction()
  ext.legal.sections = foundField<string[]>(sections, `Sections: ${sections.join(', ')}`, 'medium')
  ext.legal.acts = foundField<string[]>(acts, `Acts: ${acts.join(', ')}`, 'high')
  if (incidentDate) {
    ext.facts.incident_date = foundField(incidentDate, `Date: ${incidentDate}`, 'high')
  }
  return ext
}

// ---- parseSectionString tests ----

describe('parseSectionString', () => {
  it('parses a simple section number', () => {
    const result = parseSectionString('302')
    expect(result.sectionNumber).toBe('302')
    expect(result.act).toBeNull()
    expect(result.subSections).toEqual([])
    expect(result.readWith).toEqual([])
  })

  it('parses section with act suffix', () => {
    const result = parseSectionString('302 IPC')
    expect(result.sectionNumber).toBe('302')
    expect(result.act).toBe('IPC')
  })

  it('parses u/s prefix', () => {
    const result = parseSectionString('u/s 324')
    expect(result.sectionNumber).toBe('324')
  })

  it('parses section with sub-sections', () => {
    const result = parseSectionString('324(2)')
    expect(result.sectionNumber).toBe('324')
    expect(result.subSections).toEqual(['(2)'])
  })

  it('parses multiple sub-sections', () => {
    const result = parseSectionString('294(b)(a)')
    expect(result.sectionNumber).toBe('294')
    expect(result.subSections).toEqual(['(b)', '(a)'])
  })

  it('parses read-with', () => {
    const result = parseSectionString('323 r/w 506')
    expect(result.sectionNumber).toBe('323')
    expect(result.readWith).toEqual(['506'])
  })

  it('parses "read with" spelled out', () => {
    const result = parseSectionString('420 read with 120B')
    expect(result.sectionNumber).toBe('420')
    expect(result.readWith).toEqual(['120B'])
  })

  it('parses section prefix "Section"', () => {
    const result = parseSectionString('Section 379')
    expect(result.sectionNumber).toBe('379')
  })

  it('handles letter-suffixed sections like 304A', () => {
    const result = parseSectionString('304A')
    expect(result.sectionNumber).toBe('304A')
  })
})

// ---- mapSections tests ----

describe('mapSections', () => {
  it('returns empty mappings for no sections', () => {
    const ext = makeExtraction([], [], null)
    const result = mapSections(ext)
    expect(result.mappings).toEqual([])
    expect(result.unmappedSections).toEqual([])
    expect(result.coveredSectionsList.length).toBeGreaterThan(0)
  })

  it('maps a known IPC section', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(1)
    expect(result.mappings[0].section_number).toBe('302')
    expect(result.mappings[0].act).toBe('IPC')
    expect(result.mappings[0].bailable).toBe('non_bailable')
    expect(result.mappings[0].official_description).not.toBe('No verified source available.')
    expect(result.mappings[0].source_url).toBeTruthy()
  })

  it('maps a known BNS section', () => {
    const ext = makeExtraction(['103'], ['BNS'], '2024-08-01')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(1)
    expect(result.mappings[0].section_number).toBe('103')
    expect(result.mappings[0].act).toBe('BNS')
    expect(result.mappings[0].bailable).toBe('non_bailable')
  })

  it('detects IPC framework for pre-2024 offence date', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2023-06-15')
    const result = mapSections(ext)
    expect(result.framework).toBe('IPC')
  })

  it('detects BNS framework for post-2024 offence date', () => {
    const ext = makeExtraction(['103'], ['BNS'], '2024-07-02')
    const result = mapSections(ext)
    expect(result.framework).toBe('BNS')
  })

  it('returns unknown framework for missing date', () => {
    const ext = makeExtraction(['302'], ['IPC'], null)
    const result = mapSections(ext)
    expect(result.framework).toBe('unknown')
  })

  it('flags unmapped sections', () => {
    const ext = makeExtraction(['999'], [], '2024-08-01')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(1)
    expect(result.mappings[0].flags).toContain('unmapped')
    expect(result.mappings[0].official_description).toBe('No verified source available.')
    expect(result.mappings[0].bailable).toBe('unknown')
    expect(result.unmappedSections).toEqual(['999'])
  })

  it('flags framework mismatch when IPC section found with BNS offence date', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2024-08-01')
    const result = mapSections(ext)
    // 302 maps to IPC, but framework is BNS
    const ipcMapping = result.mappings.find((m) => m.section_number === '302')
    if (ipcMapping) {
      expect(ipcMapping.act).toBe('IPC')
      expect(ipcMapping.flags).toContain('framework_mismatch')
      expect(ipcMapping.flags).toContain('needs_legal_review')
    }
  })

  it('flags read-with provisions', () => {
    const ext = makeExtraction(['323 r/w 506'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(1)
    expect(result.mappings[0].read_with).toEqual(['506'])
    expect(result.mappings[0].flags).toContain('read_with')
  })

  it('flags sub-sections', () => {
    const ext = makeExtraction(['324(2)'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings[0].sub_sections).toEqual(['(2)'])
    expect(result.mappings[0].flags).toContain('has_sub_sections')
  })

  it('deduplicates identical sections', () => {
    const ext = makeExtraction(['302', '302', '302 IPC'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(1)
  })

  it('maps the Kilpauk FIR sections as bailable IPC offences', () => {
    const ext = makeExtraction(['294(b)', '447', '323'], ['IPC'], '2023-10-11')
    const result = mapSections(ext)

    expect(result.framework).toBe('IPC')
    expect(result.mappings).toHaveLength(3)
    expect(result.mappings.map((mapping) => mapping.section_number)).toEqual(['294', '447', '323'])
    expect(result.mappings.every((mapping) => mapping.act === 'IPC')).toBe(true)
    expect(result.mappings.every((mapping) => mapping.bailable === 'bailable')).toBe(true)
  })

  it('maps multiple sections', () => {
    const ext = makeExtraction(['302', '379', '447'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(3)
    const nums = result.mappings.map((m) => m.section_number)
    expect(nums).toContain('302')
    expect(nums).toContain('379')
    expect(nums).toContain('447')
  })

  it('detects special acts from OCR text', () => {
    const ext = makeExtraction(['21'], ['NDPS'], '2024-08-01')
    const result = mapSections(ext, 'NDPS Act section 21')
    expect(result.frameworkNotes.some((n) => n.includes('NDPS Act'))).toBe(true)
    expect(result.mappings[0].flags).toContain('special_act_restriction')
  })

  it('detects POCSO from OCR text', () => {
    const ext = makeExtraction(['4'], ['POCSO'], '2024-08-01')
    const result = mapSections(ext, 'under POCSO Act section 4')
    expect(result.frameworkNotes.some((n) => n.includes('POCSO Act'))).toBe(true)
  })

  it('is deterministic — same input produces same output', () => {
    const ext = makeExtraction(['302', '379'], ['IPC'], '2023-01-15')
    const result1 = mapSections(ext)
    const result2 = mapSections(ext)
    expect(JSON.stringify(result1)).toBe(JSON.stringify(result2))
  })

  it('includes framework notes', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.frameworkNotes.length).toBeGreaterThan(0)
    expect(result.frameworkNotes.some((n) => n.includes('IPC'))).toBe(true)
  })

  it('provides IPC↔BNS equivalent for mapped sections', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings[0].ipc_bns_equivalent).toBeTruthy()
  })

  it('returns covered sections list', () => {
    const ext = makeExtraction([], [], null)
    const result = mapSections(ext)
    expect(result.coveredSectionsList.length).toBeGreaterThan(0)
    // Should contain entries like "IPC s.302"
    expect(result.coveredSectionsList.some((s) => s.includes('IPC'))).toBe(true)
    expect(result.coveredSectionsList.some((s) => s.includes('BNS'))).toBe(true)
    expect(result.coveredSectionsList.some((s) => s.includes('BNSS'))).toBe(true)
  })

  it('maps a bailable IPC section correctly', () => {
    const ext = makeExtraction(['379'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings[0].bailable).toBe('bailable')
    expect(result.mappings[0].bail_provision).toContain('bailable')
  })

  it('maps BNSS bail provision sections', () => {
    // If someone references BNSS s.478 directly
    const ext = makeExtraction(['478'], ['BNSS'], '2024-08-01')
    const result = mapSections(ext)
    expect(result.mappings).toHaveLength(1)
    expect(result.mappings[0].act).toBe('BNSS')
    expect(result.mappings[0].official_description).not.toBe('No verified source available.')
  })

  it('handles empty section string gracefully', () => {
    const ext = makeExtraction(['', '302'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    // Empty string should be unmapped, 302 should map
    expect(result.mappings.length).toBeGreaterThanOrEqual(1)
    const mapped302 = result.mappings.find((m) => m.section_number === '302')
    expect(mapped302).toBeDefined()
  })

  it('flags attempt modifier', () => {
    const ext = makeExtraction(['511 attempt'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    // 511 is not in our DB, but attempt flag should be set
    expect(result.mappings[0].flags).toContain('attempt')
  })

  it('flags common intention', () => {
    const ext = makeExtraction(['34 common intention'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings[0].flags).toContain('common_intention')
  })

  it('stores source URL for mapped sections', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings[0].source_url).toBeTruthy()
    expect(result.mappings[0].source_url).toMatch(/^https?:\/\//)
  })

  it('stores effective date for mapped sections', () => {
    const ext = makeExtraction(['302'], ['IPC'], '2023-01-15')
    const result = mapSections(ext)
    expect(result.mappings[0].effective_date).toBeTruthy()
  })
})
