// Tests for assessment service
//
// Verifies the conversion from CaseExtraction + SectionMappings to
// BailEngineInputs, and that the rules engine runs correctly on
// the converted inputs. Uses synthetic data only.

import { describe, it, expect } from 'vitest'
import { buildEngineInputs, runAssessment } from './assessmentService'
import { emptyExtraction } from '../types/case'
import type { CaseExtraction, SectionMapping, ExtractedField } from '../types/case'

function foundField<T>(
  value: T,
  confidence: 'high' | 'medium' | 'low' = 'high',
): ExtractedField<T> {
  return {
    value,
    status: 'found',
    confidence,
    source_passage: 'test',
    source_page: null,
    supplied_by: 'extraction',
    extracted_value: value,
    corrected_value: null,
  }
}

function makeMapping(
  act: string,
  section: string,
  bailable: 'bailable' | 'non_bailable' | 'unknown',
  punishment: string,
  flags: string[] = [],
): SectionMapping {
  return {
    id: '',
    act: act as any,
    section_number: section,
    sub_sections: [],
    read_with: [],
    official_description: 'test',
    punishment,
    bailable,
    cognizable: 'unknown',
    triable_court: 'test',
    bail_provision: 'test',
    source_id: null,
    source_url: 'https://example.com',
    effective_date: '2024-07-01',
    ipc_bns_equivalent: null,
    flags,
  }
}

describe('buildEngineInputs', () => {
  it('returns empty sections for no mappings', () => {
    const ext = emptyExtraction()
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.sections).toEqual([])
  })

  it('converts section mappings to engine sections', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '302', 'non_bailable', 'Death or life imprisonment')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.sections).toHaveLength(1)
    expect(inputs.sections[0].act).toBe('IPC')
    expect(inputs.sections[0].section).toBe('302')
    expect(inputs.sections[0].bailable).toBe('non_bailable')
  })

  it('detects death/life punishment', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '302', 'non_bailable', 'Death, or imprisonment for life, and fine')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.sections[0].punishable_with_death_or_life).toBe(true)
  })

  it('detects non-death/life punishment', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '379', 'bailable', 'Imprisonment up to 3 years')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.sections[0].punishable_with_death_or_life).toBe(false)
  })

  it('infers max imprisonment years', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '420', 'non_bailable', 'Imprisonment up to 7 years, and fine')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.sections[0].max_imprisonment_years).toBe(7)
  })

  it('infers life imprisonment as sentinel -1', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '302', 'non_bailable', 'Imprisonment for life')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.sections[0].max_imprisonment_years).toBe(-1)
  })

  it('parses age from extraction', () => {
    const ext = emptyExtraction()
    ext.bail.age_of_accused = foundField('25')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.age_of_accused).toBe(25)
    expect(inputs.is_juvenile).toBe(false)
  })

  it('detects juvenile from age < 18', () => {
    const ext = emptyExtraction()
    ext.bail.age_of_accused = foundField('16')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.is_juvenile).toBe(true)
  })

  it('parses prior convictions', () => {
    const ext = emptyExtraction()
    ext.bail.prior_convictions = foundField('0')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.prior_convictions).toBe(0)
    expect(inputs.is_first_time_offender).toBe(true)
  })

  it('parses prior convictions > 0 as not first-time', () => {
    const ext = emptyExtraction()
    ext.bail.prior_convictions = foundField('2')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.prior_convictions).toBe(2)
    expect(inputs.is_first_time_offender).toBe(false)
  })

  it('parses arrest date in DD-MM-YYYY format', () => {
    const ext = emptyExtraction()
    ext.bail.arrest_date = foundField('15-01-2024')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.arrest_date).toBe('2024-01-15')
  })

  it('parses arrest date in ISO format', () => {
    const ext = emptyExtraction()
    ext.bail.arrest_date = foundField('2024-01-15')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.arrest_date).toBe('2024-01-15')
  })

  it('uses custody_start, falls back to remand, then arrest', () => {
    const ext = emptyExtraction()
    ext.bail.arrest_date = foundField('2024-01-10')
    ext.bail.first_remand_date = foundField('2024-01-12')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.custody_start_date).toBe('2024-01-12')
  })

  it('parses charge sheet date and sets filed=true', () => {
    const ext = emptyExtraction()
    ext.bail.charge_sheet_date = foundField('2024-03-15')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.charge_sheet_date).toBe('2024-03-15')
    expect(inputs.charge_sheet_filed).toBe(true)
  })

  it('parses custody breaks', () => {
    const ext = emptyExtraction()
    ext.bail.custody_breaks = foundField('2024-01-20 to 2024-01-25; 2024-02-10 to 2024-02-15')
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.custody_breaks).toHaveLength(2)
    expect(inputs.custody_breaks![0].from).toBe('2024-01-20')
    expect(inputs.custody_breaks![0].to).toBe('2024-01-25')
  })

  it('determines 90-day investigation period for serious offences', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '302', 'non_bailable', 'Death or imprisonment for life')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.investigation_period_days).toBe(90)
  })

  it('determines 60-day investigation period for minor offences', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '379', 'bailable', 'Imprisonment up to 3 years')]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.investigation_period_days).toBe(60)
  })

  it('sets null investigation period for mixed offences', () => {
    const ext = emptyExtraction()
    const mappings = [
      makeMapping('IPC', '302', 'non_bailable', 'Death or imprisonment for life'),
      makeMapping('IPC', '379', 'bailable', 'Imprisonment up to 3 years'),
    ]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.investigation_period_days).toBeNull()
  })

  it('uses provided as-of date', () => {
    const ext = emptyExtraction()
    const inputs = buildEngineInputs(ext, [], '2024-06-01')
    expect(inputs.as_of_date).toBe('2024-06-01')
  })

  it('detects special act from flags', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('SpecialAct', '21', 'non_bailable', 'test', ['special_act_restriction'])]
    const inputs = buildEngineInputs(ext, mappings)
    expect(inputs.sections[0].is_special_act).toBe(true)
  })

  it('handles empty extraction gracefully', () => {
    const ext = emptyExtraction()
    const inputs = buildEngineInputs(ext, [])
    expect(inputs.arrest_date).toBeNull()
    expect(inputs.is_juvenile).toBeNull()
    expect(inputs.prior_convictions).toBeNull()
  })
})

describe('runAssessment', () => {
  it('produces 6 results (one per route)', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '379', 'bailable', 'Imprisonment up to 3 years')]
    const summary = runAssessment(ext, mappings, '2024-06-01')
    expect(summary.results).toHaveLength(6)
  })

  it('marks draft rules in summary', () => {
    const ext = emptyExtraction()
    const summary = runAssessment(ext, [])
    expect(summary.hasDraftRules).toBe(true)
  })

  it('never returns potentially_eligible for draft rules', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '379', 'bailable', 'Imprisonment up to 3 years')]
    const summary = runAssessment(ext, mappings, '2024-06-01')
    const eligibleResults = summary.results.filter((r) => r.outcome === 'potentially_eligible')
    expect(eligibleResults).toHaveLength(0)
  })

  it('discretionary routes never return potentially_eligible', () => {
    const ext = emptyExtraction()
    const mappings = [makeMapping('IPC', '302', 'non_bailable', 'Death or life imprisonment')]
    const summary = runAssessment(ext, mappings, '2024-06-01')
    const discretionaryRoutes = ['non_bailable_s480', 'anticipatory_s482', 'sessions_hc_s483']
    for (const route of discretionaryRoutes) {
      const result = summary.results.find((r) => r.route === route)
      if (result) {
        expect(result.outcome).not.toBe('potentially_eligible')
      }
    }
  })

  it('is deterministic — same inputs produce same results', () => {
    const ext = emptyExtraction()
    ext.bail.arrest_date = foundField('2024-01-01')
    ext.bail.first_remand_date = foundField('2024-01-01')
    const mappings = [makeMapping('IPC', '379', 'bailable', 'Imprisonment up to 3 years')]
    const s1 = runAssessment(ext, mappings, '2024-06-01')
    const s2 = runAssessment(ext, mappings, '2024-06-01')
    expect(JSON.stringify(s1.results)).toBe(JSON.stringify(s2.results))
  })
})
