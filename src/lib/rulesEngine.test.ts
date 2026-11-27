import { describe, it, expect } from 'vitest'
import {
  daysBetween,
  addDays,
  calculateCustodyDays,
  evaluateAllRoutes,
  getRules,
  getRule,
  OUTCOME_LABELS,
  ROUTE_LABELS,
  type BailEngineInputs,
} from './rulesEngine'
import type { BailRoute, AssessmentOutcome } from '../types/case'

// ---- Helpers ----

function baseInputs(overrides: Partial<BailEngineInputs> = {}): BailEngineInputs {
  return {
    sections: [],
    arrest_date: null,
    first_remand_date: null,
    custody_start_date: null,
    custody_breaks: null,
    charge_sheet_filed: null,
    charge_sheet_date: null,
    is_first_time_offender: null,
    is_juvenile: null,
    age_of_accused: null,
    prior_convictions: null,
    other_pending_cases: null,
    as_of_date: '2024-12-01',
    investigation_period_days: null,
    default_bail_claimed: null,
    previous_bail_orders: null,
    delay_attributable_to_accused: null,
    ...overrides,
  }
}

const bailableSection = {
  act: 'BNS',
  section: '296',
  bailable: 'bailable' as const,
  punishable_with_death_or_life: false,
  max_imprisonment_years: 0.25,
  is_special_act: false,
  special_act_name: null,
}

const nonBailableSection = {
  act: 'BNS',
  section: '318',
  bailable: 'non_bailable' as const,
  punishable_with_death_or_life: false,
  max_imprisonment_years: 7,
  is_special_act: false,
  special_act_name: null,
}

const murderSection = {
  act: 'BNS',
  section: '103',
  bailable: 'non_bailable' as const,
  punishable_with_death_or_life: true,
  max_imprisonment_years: 20,
  is_special_act: false,
  special_act_name: null,
}

// ---- Date arithmetic ----

describe('daysBetween', () => {
  it('counts days between two dates', () => {
    expect(daysBetween('2024-01-01', '2024-01-31')).toBe(30)
    expect(daysBetween('2024-01-01', '2024-01-02')).toBe(1)
    expect(daysBetween('2024-01-01', '2024-01-01')).toBe(0)
  })

  it('returns negative for reversed dates', () => {
    expect(daysBetween('2024-01-31', '2024-01-01')).toBe(-30)
  })

  it('handles month boundaries', () => {
    expect(daysBetween('2024-01-01', '2024-03-01')).toBe(60) // 2024 is leap year
  })
})

describe('addDays', () => {
  it('adds days to a date', () => {
    expect(addDays('2024-01-01', 30)).toBe('2024-01-31')
    expect(addDays('2024-01-01', 0)).toBe('2024-01-01')
  })

  it('handles month rollover', () => {
    expect(addDays('2024-01-31', 1)).toBe('2024-02-01')
  })

  it('handles year rollover', () => {
    expect(addDays('2024-12-31', 1)).toBe('2025-01-01')
  })
})

describe('calculateCustodyDays', () => {
  it('calculates days without breaks', () => {
    expect(calculateCustodyDays('2024-01-01', '2024-02-01', null)).toBe(31)
  })

  it('subtracts break periods (inclusive)', () => {
    const breaks = [{ from: '2024-01-10', to: '2024-01-12' }]
    // 31 days total - 3 days break (inclusive) = 28
    expect(calculateCustodyDays('2024-01-01', '2024-02-01', breaks)).toBe(28)
  })

  it('subtracts multiple breaks', () => {
    const breaks = [
      { from: '2024-01-05', to: '2024-01-05' },
      { from: '2024-01-10', to: '2024-01-12' },
    ]
    // 31 - 1 - 3 = 27
    expect(calculateCustodyDays('2024-01-01', '2024-02-01', breaks)).toBe(27)
  })

  it('returns 0 for future as_of_date', () => {
    expect(calculateCustodyDays('2024-02-01', '2024-01-01', null)).toBe(0)
  })
})

// ---- Rules metadata ----

describe('getRules', () => {
  it('returns all 6 rules', () => {
    expect(getRules()).toHaveLength(6)
  })

  it('all rules are draft status', () => {
    for (const rule of getRules()) {
      expect(rule.review_status).toBe('draft')
    }
  })

  it('each route has a unique id', () => {
    const ids = getRules().map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('getRule', () => {
  it('returns rule by route', () => {
    const rule = getRule('bailable_s478')
    expect(rule).not.toBeNull()
    expect(rule?.section).toBe('478')
  })

  it('returns null for unknown route', () => {
    expect(getRule('nonexistent' as BailRoute)).toBeNull()
  })
})

// ---- Label maps ----

describe('OUTCOME_LABELS', () => {
  it('has labels for all outcomes', () => {
    const outcomes: AssessmentOutcome[] = [
      'potentially_eligible',
      'requires_legal_review',
      'not_currently_eligible',
      'insufficient_information',
    ]
    for (const o of outcomes) {
      expect(OUTCOME_LABELS[o]).toBeTruthy()
    }
  })
})

describe('ROUTE_LABELS', () => {
  it('has labels for all routes', () => {
    const routes: BailRoute[] = [
      'bailable_s478',
      'non_bailable_s480',
      'default_bail_s187',
      'max_detention_s479',
      'anticipatory_s482',
      'sessions_hc_s483',
    ]
    for (const r of routes) {
      expect(ROUTE_LABELS[r]).toBeTruthy()
    }
  })
})

// ---- Route evaluators ----

describe('evaluateAllRoutes — bailable s.478', () => {
  it('returns 6 results for any input', () => {
    const results = evaluateAllRoutes(baseInputs())
    expect(results).toHaveLength(6)
  })

  it('marks requires_legal_review for bailable offence (draft rule)', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [bailableSection],
    }))
    const s478 = results.find((r) => r.route === 'bailable_s478')
    expect(s478).toBeDefined()
    expect(s478!.outcome).toBe('requires_legal_review')
    expect(s478!.conditions_passed).toContain('At least one bailable offence identified')
  })

  it('returns not_currently_eligible when no bailable sections', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s478 = results.find((r) => r.route === 'bailable_s478')
    expect(s478!.outcome).toBe('not_currently_eligible')
  })

  it('returns insufficient_information when bailability unknown', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [{
        ...bailableSection,
        bailable: 'unknown',
      }],
    }))
    const s478 = results.find((r) => r.route === 'bailable_s478')
    expect(s478!.outcome).toBe('insufficient_information')
    expect(s478!.missing_information.length).toBeGreaterThan(0)
  })

  it('routes juvenile to Juvenile Justice Act', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [bailableSection],
      is_juvenile: true,
    }))
    const s478 = results.find((r) => r.route === 'bailable_s478')
    expect(s478!.outcome).toBe('requires_legal_review')
    expect(s478!.exceptions_applied).toContain('Juvenile Justice Act')
  })

  it('flags special act offences', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [{ ...bailableSection, is_special_act: true, special_act_name: 'NDPS Act' }],
    }))
    const s478 = results.find((r) => r.route === 'bailable_s478')
    expect(s478!.outcome).toBe('requires_legal_review')
  })
})

describe('evaluateAllRoutes — non-bailable s.480 (discretionary)', () => {
  it('never returns potentially_eligible', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s480 = results.find((r) => r.route === 'non_bailable_s480')
    expect(s480!.outcome).not.toBe('potentially_eligible')
  })

  it('returns requires_legal_review for non-bailable offences', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s480 = results.find((r) => r.route === 'non_bailable_s480')
    expect(s480!.outcome).toBe('requires_legal_review')
  })

  it('returns not_currently_eligible when no non-bailable sections', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [bailableSection],
    }))
    const s480 = results.find((r) => r.route === 'non_bailable_s480')
    expect(s480!.outcome).toBe('not_currently_eligible')
  })
})

describe('evaluateAllRoutes — default bail s.187(3)', () => {
  it('returns not_currently_eligible when charge sheet filed', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
      charge_sheet_filed: true,
      charge_sheet_date: '2024-10-01',
    }))
    const s187 = results.find((r) => r.route === 'default_bail_s187')
    expect(s187!.outcome).toBe('not_currently_eligible')
  })

  it('detects 60-day period for non-severe offences', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection], // 7 years < 10
      first_remand_date: '2024-09-01',
      charge_sheet_filed: false,
      default_bail_claimed: true,
      as_of_date: '2024-11-01', // 61 days later
    }))
    const s187 = results.find((r) => r.route === 'default_bail_s187')
    expect(s187!.calculation).not.toBeNull()
    expect(s187!.calculation!.investigation_period_days).toBe(60)
    expect(s187!.calculation!.period_expired).toBe(true)
  })

  it('detects 90-day period for severe offences', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [murderSection], // death/life
      first_remand_date: '2024-09-01',
      charge_sheet_filed: false,
      default_bail_claimed: true,
      as_of_date: '2024-12-01', // 91 days
    }))
    const s187 = results.find((r) => r.route === 'default_bail_s187')
    expect(s187!.calculation!.investigation_period_days).toBe(90)
    expect(s187!.calculation!.period_expired).toBe(true)
  })

  it('returns not_currently_eligible when period not expired', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
      first_remand_date: '2024-11-01',
      charge_sheet_filed: false,
      as_of_date: '2024-11-15', // 14 days < 60
    }))
    const s187 = results.find((r) => r.route === 'default_bail_s187')
    expect(s187!.outcome).toBe('not_currently_eligible')
    expect(s187!.calculation!.period_expired).toBe(false)
  })

  it('returns insufficient_information when remand date missing', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
      charge_sheet_filed: false,
    }))
    const s187 = results.find((r) => r.route === 'default_bail_s187')
    expect(s187!.missing_information).toContain('First remand date (to count investigation period)')
  })
})

describe('evaluateAllRoutes — max detention s.479', () => {
  it('excludes offences punishable with death or life', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [murderSection],
      custody_start_date: '2024-01-01',
      as_of_date: '2024-12-01',
    }))
    const s479 = results.find((r) => r.route === 'max_detention_s479')
    expect(s479!.outcome).toBe('not_currently_eligible')
    expect(s479!.exceptions_applied).toContain('Death/life imprisonment exclusion')
  })

  it('uses one-third threshold for first-time offenders', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection], // 7 years max
      custody_start_date: '2024-01-01',
      as_of_date: '2024-12-01', // ~335 days
      is_first_time_offender: true,
    }))
    const s479 = results.find((r) => r.route === 'max_detention_s479')
    // 7 * 365 * 1/3 = 851 days — not exceeded
    expect(s479!.calculation).not.toBeNull()
    expect(s479!.calculation!.threshold).toContain('one-third')
  })

  it('uses one-half threshold for repeat offenders', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
      custody_start_date: '2024-01-01',
      as_of_date: '2024-12-01',
      is_first_time_offender: false,
    }))
    const s479 = results.find((r) => r.route === 'max_detention_s479')
    expect(s479!.calculation!.threshold).toContain('one-half')
  })

  it('calculates custody days with breaks', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
      custody_start_date: '2024-01-01',
      as_of_date: '2024-04-01', // 91 days
      custody_breaks: [{ from: '2024-02-01', to: '2024-02-10' }], // 10 days
      is_first_time_offender: false,
    }))
    const s479 = results.find((r) => r.route === 'max_detention_s479')
    // 91 - 10 = 81 custody days
    expect(s479!.calculation!.custody_days).toBe(81)
  })

  it('never returns potentially_eligible (draft rule)', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection], // 7 years, 1/2 = 1277 days
      custody_start_date: '2020-01-01',
      as_of_date: '2024-12-01', // way past threshold
      is_first_time_offender: false,
    }))
    const s479 = results.find((r) => r.route === 'max_detention_s479')
    expect(s479!.outcome).not.toBe('potentially_eligible')
    expect(s479!.outcome).toBe('requires_legal_review')
  })
})

describe('evaluateAllRoutes — anticipatory s.482 (discretionary)', () => {
  it('never returns potentially_eligible', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s482 = results.find((r) => r.route === 'anticipatory_s482')
    expect(s482!.outcome).not.toBe('potentially_eligible')
  })

  it('returns requires_legal_review for non-bailable offences', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s482 = results.find((r) => r.route === 'anticipatory_s482')
    expect(s482!.outcome).toBe('requires_legal_review')
  })

  it('returns not_currently_eligible when all bailable', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [bailableSection],
    }))
    const s482 = results.find((r) => r.route === 'anticipatory_s482')
    expect(s482!.outcome).toBe('not_currently_eligible')
  })
})

describe('evaluateAllRoutes — sessions/HC s.483 (discretionary)', () => {
  it('never returns potentially_eligible', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s483 = results.find((r) => r.route === 'sessions_hc_s483')
    expect(s483!.outcome).not.toBe('potentially_eligible')
  })

  it('returns requires_legal_review for non-bailable offences', () => {
    const results = evaluateAllRoutes(baseInputs({
      sections: [nonBailableSection],
    }))
    const s483 = results.find((r) => r.route === 'sessions_hc_s483')
    expect(s483!.outcome).toBe('requires_legal_review')
  })
})

// ---- Determinism ----

describe('determinism', () => {
  it('same inputs produce identical results', () => {
    const inputs = baseInputs({
      sections: [nonBailableSection],
      first_remand_date: '2024-09-01',
      charge_sheet_filed: false,
      as_of_date: '2024-12-01',
    })
    const r1 = evaluateAllRoutes(inputs)
    const r2 = evaluateAllRoutes(inputs)
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2))
  })
})

// ---- No rule ever returns potentially_eligible while draft ----

describe('draft rules never grant eligibility', () => {
  it('no route returns potentially_eligible for any test scenario', () => {
    const scenarios: BailEngineInputs[] = [
      baseInputs({ sections: [bailableSection] }),
      baseInputs({ sections: [nonBailableSection] }),
      baseInputs({
        sections: [nonBailableSection],
        first_remand_date: '2024-09-01',
        charge_sheet_filed: false,
        default_bail_claimed: true,
        as_of_date: '2024-11-01',
      }),
      baseInputs({
        sections: [nonBailableSection],
        custody_start_date: '2020-01-01',
        as_of_date: '2024-12-01',
        is_first_time_offender: true,
      }),
    ]

    for (const scenario of scenarios) {
      const results = evaluateAllRoutes(scenario)
      for (const result of results) {
        expect(result.outcome).not.toBe('potentially_eligible')
      }
    }
  })
})
