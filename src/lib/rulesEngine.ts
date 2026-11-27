// Deterministic bail rules engine
//
// This engine evaluates bail eligibility routes based on confirmed case inputs.
// It is DETERMINISTIC: same inputs + same rule version = same result.
// It never predicts a court decision. It evaluates statutory conditions
// and returns structured outcomes.
//
// IMPORTANT: Only rules with review_status = 'reviewed' or 'published'
// may produce an eligibility result. Draft rules return
// "Requires Legal Review".
//
// Discretionary routes (s.480, s.482, s.483) NEVER return "potentially_eligible".
// They list factors and mark for legal review.

import type {
  AssessmentResult,
  AssessmentOutcome,
  BailRoute,
} from '../types/case'

// ---- Input shape (confirmed case data) ----

export interface BailEngineInputs {
  // Section information
  sections: Array<{
    act: string
    section: string
    bailable: 'bailable' | 'non_bailable' | 'unknown'
    punishable_with_death_or_life: boolean | null
    max_imprisonment_years: number | null
    is_special_act: boolean
    special_act_name: string | null
  }>
  // Custody information
  arrest_date: string | null
  first_remand_date: string | null
  custody_start_date: string | null
  custody_breaks: Array<{ from: string; to: string }> | null
  charge_sheet_filed: boolean | null
  charge_sheet_date: string | null
  // Accused information
  is_first_time_offender: boolean | null // never convicted of ANY offence
  is_juvenile: boolean | null
  age_of_accused: number | null
  prior_convictions: number | null
  other_pending_cases: number | null
  // Assessment date
  as_of_date: string
  // Investigation period
  investigation_period_days: number | null // 60 or 90
  default_bail_claimed: boolean | null
  // Previous bail
  previous_bail_orders: string | null
  // Delay
  delay_attributable_to_accused: boolean | null
}

// ---- Rule metadata ----

export interface RuleMeta {
  id: string
  route: BailRoute
  act: string
  section: string
  version: number
  review_status: 'draft' | 'in_review' | 'reviewed' | 'published'
  explanation_template: string
}

// ---- All rules are DRAFT until a qualified legal person reviews them ----
// This is a starting scope. The conditions are based on the statutory text.
// They MUST be verified against official text before being marked 'reviewed'.

const RULES: RuleMeta[] = [
  {
    id: 'rule_bailable_s478_v1',
    route: 'bailable_s478',
    act: 'BNSS',
    section: '478',
    version: 1,
    review_status: 'draft',
    explanation_template:
      'Section 478 BNSS provides that a person accused of a bailable offence shall be released on bail as a matter of right. The offence(s) identified {bailable_status}. {reasoning}',
  },
  {
    id: 'rule_non_bailable_s480_v1',
    route: 'non_bailable_s480',
    act: 'BNSS',
    section: '480',
    version: 1,
    review_status: 'draft',
    explanation_template:
      'Section 480 BNSS provides discretionary bail for non-bailable offences. The Court considers: nature and gravity of the offence, severity of punishment, character of evidence, likelihood of the accused fleeing, and danger to the community. This route requires legal review — the system does not compute eligibility for discretionary routes.',
  },
  {
    id: 'rule_default_bail_s187_v1',
    route: 'default_bail_s187',
    act: 'BNSS',
    section: '187',
    version: 1,
    review_status: 'draft',
    explanation_template:
      'Section 187(3) BNSS provides default bail when the investigation period expires without a charge sheet being filed. The applicable period is {period} days. {calculation} {result}',
  },
  {
    id: 'rule_max_detention_s479_v1',
    route: 'max_detention_s479',
    act: 'BNSS',
    section: '479',
    version: 1,
    review_status: 'draft',
    explanation_template:
      'Section 479 BNSS limits undertrial detention to {threshold} of the maximum imprisonment. {calculation} The Supreme Court directed in August 2024 that this provision also applies to cases registered before 1 July 2024. {exceptions} {result}',
  },
  {
    id: 'rule_anticipatory_s482_v1',
    route: 'anticipatory_s482',
    act: 'BNSS',
    section: '482',
    version: 1,
    review_status: 'draft',
    explanation_template:
      'Section 482 BNSS provides anticipatory bail at the discretion of the High Court or Sessions Court. Factors include: nature and gravity of the accusation, criminal antecedents, likelihood of fleeing from justice, and whether the accusation appears to be aimed at humiliating or injuring the applicant. This route requires legal review.',
  },
  {
    id: 'rule_sessions_hc_s483_v1',
    route: 'sessions_hc_s483',
    act: 'BNSS',
    section: '483',
    version: 1,
    review_status: 'draft',
    explanation_template:
      'Section 483 BNSS provides the general discretionary bail jurisdiction of the Sessions Court and High Court for non-bailable offences. The Court may impose conditions. This route requires legal review.',
  },
]

// ---- Date arithmetic ----
// All dates are treated as IST (Indian Standard Time, UTC+5:30).
// Day counting is EXCLUSIVE of the start date and INCLUSIVE of the end date
// (i.e., the day after remand = day 1 of custody).

export function daysBetween(startDate: string, endDate: string): number {
  const start = new Date(startDate)
  const end = new Date(endDate)
  const diffMs = end.getTime() - start.getTime()
  return Math.floor(diffMs / (1000 * 60 * 60 * 24))
}

export function addDays(date: string, days: number): string {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

// Calculate total custody days minus breaks
export function calculateCustodyDays(
  custodyStart: string,
  asOfDate: string,
  breaks: Array<{ from: string; to: string }> | null
): number {
  let totalDays = daysBetween(custodyStart, asOfDate)
  if (totalDays < 0) return 0

  if (breaks && breaks.length > 0) {
    for (const brk of breaks) {
      const breakDays = daysBetween(brk.from, brk.to) + 1 // inclusive
      if (breakDays > 0) totalDays -= breakDays
    }
  }

  return Math.max(0, totalDays)
}

// ---- Route evaluators ----

function evaluateBailableS478(
  inputs: BailEngineInputs,
  rule: RuleMeta
): AssessmentResult {
  const conditionsPassed: string[] = []
  const conditionsFailed: string[] = []
  const conditionsUnknown: string[] = []
  const missingInfo: string[] = []
  const reasoning: string[] = []

  const bailableSections = inputs.sections.filter((s) => s.bailable === 'bailable')
  const nonBailableSections = inputs.sections.filter((s) => s.bailable === 'non_bailable')
  const unknownSections = inputs.sections.filter((s) => s.bailable === 'unknown')

  if (bailableSections.length > 0) {
    conditionsPassed.push('At least one bailable offence identified')
    reasoning.push(
      `Bailable offence(s): ${bailableSections.map((s) => `${s.act} s.${s.section}`).join(', ')}. Under BNSS s.478, bail is a matter of right for bailable offences.`
    )
  }

  if (nonBailableSections.length > 0) {
    conditionsFailed.push('Non-bailable offence(s) present — s.478 does not apply to these')
    reasoning.push(
      `Non-bailable offence(s): ${nonBailableSections.map((s) => `${s.act} s.${s.section}`).join(', ')}. Section 478 does not apply to non-bailable offences.`
    )
  }

  if (unknownSections.length > 0) {
    conditionsUnknown.push('Bailability unknown for some sections')
    missingInfo.push('Bailability classification for: ' + unknownSections.map((s) => `${s.act} s.${s.section}`).join(', '))
  }

  // Special Act check
  const specialActSections = inputs.sections.filter((s) => s.is_special_act)
  if (specialActSections.length > 0) {
    conditionsFailed.push('Special Act offence present — general bail rules may not apply')
    reasoning.push(
      `Special Act offence(s): ${specialActSections.map((s) => s.special_act_name || 'unknown').join(', ')}. Special Act restrictions must be checked before applying general bail rules.`
    )
  }

  // Juvenile check
  if (inputs.is_juvenile === true) {
    conditionsFailed.push('Accused is a juvenile — Juvenile Justice Act applies')
    reasoning.push('The accused is a juvenile. The case must be routed under the Juvenile Justice Act, not general bail provisions.')
  }

  let outcome: AssessmentOutcome
  if (inputs.is_juvenile === true || specialActSections.length > 0) {
    outcome = 'requires_legal_review'
  } else if (nonBailableSections.length > 0 && bailableSections.length === 0) {
    outcome = 'not_currently_eligible'
    reasoning.push('No bailable offences identified. Section 478 does not apply. Other routes (s.480, s.482, s.483) may be available.')
  } else if (bailableSections.length > 0 && unknownSections.length === 0 && nonBailableSections.length === 0) {
    // All bailable — but rule is draft, so requires legal review
    outcome = 'requires_legal_review'
    reasoning.push('All identified offences are bailable. However, this rule is in draft status and requires legal review before producing an eligibility result.')
  } else if (unknownSections.length > 0) {
    outcome = 'insufficient_information'
  } else {
    outcome = 'requires_legal_review'
  }

  const exceptionsApplied: string[] = []
  if (inputs.is_juvenile === true) exceptionsApplied.push('Juvenile Justice Act')
  if (specialActSections.length > 0) exceptionsApplied.push('Special Act restriction check required')

  return {
    route: 'bailable_s478',
    rule_id: rule.id,
    rule_version: rule.version,
    outcome,
    inputs_snapshot: inputs as any,
    conditions_passed: conditionsPassed,
    conditions_failed: conditionsFailed,
    conditions_unknown: conditionsUnknown,
    exceptions_applied: exceptionsApplied,
    missing_information: missingInfo,
    calculation: null,
    reasoning: reasoning.join(' '),
    sources: inputs.is_juvenile === true ? ['BNSS s.478', 'Juvenile Justice Act, 2015'] : ['BNSS s.478'],
    as_of_date: inputs.as_of_date,
    is_outdated: false,
  }
}

function evaluateNonBailableS480(
  inputs: BailEngineInputs,
  rule: RuleMeta
): AssessmentResult {
  // Discretionary route — NEVER returns potentially_eligible
  const missingInfo: string[] = []
  const factors: string[] = []

  const nonBailableSections = inputs.sections.filter((s) => s.bailable === 'non_bailable')

  factors.push('Nature and gravity of the offence')
  factors.push('Severity of punishment prescribed')
  factors.push('Character and quality of evidence')
  factors.push('Likelihood of the accused fleeing from justice')
  factors.push('Danger to the community if released')
  factors.push('Criminal antecedents and prior convictions')
  factors.push('Possibility of tampering with evidence or witnesses')

  if (inputs.prior_convictions === null) missingInfo.push('Prior conviction history')
  if (inputs.other_pending_cases === null) missingInfo.push('Other pending cases')
  if (inputs.arrest_date === null) missingInfo.push('Arrest date')

  // Special Act check
  const specialActSections = inputs.sections.filter((s) => s.is_special_act)
  if (specialActSections.length > 0) {
    factors.push(`Special Act restriction check required: ${specialActSections.map((s) => s.special_act_name).join(', ')}`)
  }

  // Juvenile check
  if (inputs.is_juvenile === true) {
    return {
      route: 'non_bailable_s480',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'requires_legal_review',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: ['Accused is a juvenile — Juvenile Justice Act applies'],
      conditions_unknown: [],
      exceptions_applied: ['Juvenile Justice Act'],
      missing_information: missingInfo,
      calculation: null,
      reasoning: 'The accused is a juvenile. The case must be routed under the Juvenile Justice Act, not general bail provisions.',
      sources: ['BNSS s.480', 'Juvenile Justice Act, 2015'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  if (nonBailableSections.length === 0) {
    return {
      route: 'non_bailable_s480',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'not_currently_eligible',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: ['No non-bailable offence identified — s.480 is not applicable'],
      conditions_unknown: [],
      exceptions_applied: [],
      missing_information: [],
      calculation: null,
      reasoning: 'No non-bailable offences identified. Section 480 (discretionary bail for non-bailable offences) does not apply. If all offences are bailable, s.478 may apply instead.',
      sources: ['BNSS s.480'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  // Always requires legal review for discretionary routes
  return {
    route: 'non_bailable_s480',
    rule_id: rule.id,
    rule_version: rule.version,
    outcome: 'requires_legal_review',
    inputs_snapshot: inputs as any,
    conditions_passed: [],
    conditions_failed: [],
    conditions_unknown: factors,
    exceptions_applied: specialActSections.length > 0 ? ['Special Act restriction check required'] : [],
    missing_information: missingInfo,
    calculation: null,
    reasoning: `Section 480 BNSS provides discretionary bail for non-bailable offences. Non-bailable offence(s): ${nonBailableSections.map((s) => `${s.act} s.${s.section}`).join(', ')}. The Court considers: ${factors.join('; ')}. This route requires legal review — the system does not compute eligibility for discretionary routes.`,
    sources: ['BNSS s.480'],
    as_of_date: inputs.as_of_date,
    is_outdated: false,
  }
}

function evaluateDefaultBailS187(
  inputs: BailEngineInputs,
  rule: RuleMeta
): AssessmentResult {
  const conditionsPassed: string[] = []
  const conditionsFailed: string[] = []
  const conditionsUnknown: string[] = []
  const missingInfo: string[] = []
  const reasoning: string[] = []
  let calculation: Record<string, any> | null = null

  // Check if charge sheet was filed
  if (inputs.charge_sheet_filed === true) {
    conditionsFailed.push('Charge sheet has been filed — default bail right under s.187(3) is not available')
    if (inputs.charge_sheet_date) {
      reasoning.push(`Charge sheet was filed on ${inputs.charge_sheet_date}. The default bail right under s.187(3) accrues only if the charge sheet is NOT filed within the prescribed period.`)
    }
    return {
      route: 'default_bail_s187',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'not_currently_eligible',
      inputs_snapshot: inputs as any,
      conditions_passed: conditionsPassed,
      conditions_failed: conditionsFailed,
      conditions_unknown: [],
      exceptions_applied: [],
      missing_information: [],
      calculation: null,
      reasoning: reasoning.join(' ') + ' Other routes (s.480, s.483) may still be available.',
      sources: ['BNSS s.187(3)'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  if (inputs.charge_sheet_filed === null) {
    missingInfo.push('Whether charge sheet has been filed')
    conditionsUnknown.push('Charge sheet filing status unknown')
  }

  // Check remand date
  if (!inputs.first_remand_date) {
    missingInfo.push('First remand date (to count investigation period)')
    conditionsUnknown.push('First remand date unknown')
  }

  // Check investigation period (60 or 90 days)
  let periodDays: number | null = inputs.investigation_period_days
  if (periodDays === null) {
    // Determine from sections: 90 days if punishable with death, life, or 10+ years
    const severeSections = inputs.sections.filter(
      (s) => s.punishable_with_death_or_life === true || (s.max_imprisonment_years !== null && s.max_imprisonment_years >= 10)
    )
    if (severeSections.length > 0) {
      periodDays = 90
      reasoning.push('Investigation period is 90 days because the offence is punishable with death, life imprisonment, or imprisonment for 10 years or more.')
    } else {
      const nonSevere = inputs.sections.filter(
        (s) => s.punishable_with_death_or_life === false && s.max_imprisonment_years !== null && s.max_imprisonment_years < 10
      )
      if (nonSevere.length > 0) {
        periodDays = 60
        reasoning.push('Investigation period is 60 days because the offence is punishable with imprisonment for less than 10 years.')
      } else {
        missingInfo.push('Whether the 60-day or 90-day investigation period applies (offence punishment category unknown)')
      }
    }
  }

  // Calculate if period has expired
  if (inputs.first_remand_date && periodDays !== null) {
    const remandDate = inputs.first_remand_date
    const expiryDate = addDays(remandDate, periodDays)
    const asOf = inputs.as_of_date
    const daysSinceRemand = daysBetween(remandDate, asOf)

    calculation = {
      remand_date: remandDate,
      investigation_period_days: periodDays,
      expiry_date: expiryDate,
      as_of_date: asOf,
      days_since_remand: daysSinceRemand,
      period_expired: daysSinceRemand >= periodDays,
    }

    conditionsPassed.push(`Investigation period: ${periodDays} days`)
    reasoning.push(`The investigation period is ${periodDays} days, counting from the first remand date (${remandDate}). The period expires on ${expiryDate}. As of ${asOf}, ${daysSinceRemand} days have elapsed since remand.`)

    if (daysSinceRemand >= periodDays) {
      conditionsPassed.push('Investigation period has expired')
      if (inputs.charge_sheet_filed === false) {
        conditionsPassed.push('No charge sheet filed')
        if (inputs.default_bail_claimed === true) {
          conditionsPassed.push('Default bail was claimed in time')
          reasoning.push('The investigation period has expired, no charge sheet has been filed, and default bail was claimed. The right to default bail has accrued.')
        } else if (inputs.default_bail_claimed === false) {
          conditionsFailed.push('Default bail was not claimed')
          reasoning.push('The investigation period has expired and no charge sheet has been filed, but it appears default bail was not claimed. The right must be claimed to be enforced.')
        } else {
          missingInfo.push('Whether default bail was claimed in time')
          conditionsUnknown.push('Default bail claim status unknown')
        }
      }
    } else {
      conditionsFailed.push(`Investigation period has NOT expired (${daysSinceRemand} of ${periodDays} days elapsed)`)
      reasoning.push(`Only ${daysSinceRemand} of ${periodDays} days have elapsed. The default bail right has not yet accrued.`)
    }
  }

  // Special Act check
  const specialActSections = inputs.sections.filter((s) => s.is_special_act)
  if (specialActSections.length > 0) {
    conditionsFailed.push('Special Act offence present — Special Act investigation periods may override BNSS s.187')
    reasoning.push(`Special Act offence(s): ${specialActSections.map((s) => s.special_act_name).join(', ')}. Special Act provisions may have different investigation periods that override the general BNSS provisions.`)
  }

  // Juvenile check
  if (inputs.is_juvenile === true) {
    return {
      route: 'default_bail_s187',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'requires_legal_review',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: [],
      conditions_unknown: [],
      exceptions_applied: ['Juvenile Justice Act'],
      missing_information: [],
      calculation,
      reasoning: 'The accused is a juvenile. The case must be routed under the Juvenile Justice Act.',
      sources: ['BNSS s.187(3)', 'Juvenile Justice Act, 2015'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  // Determine outcome
  let outcome: AssessmentOutcome
  if (missingInfo.length > 0 && conditionsUnknown.length > 0) {
    outcome = 'insufficient_information'
  } else if (conditionsFailed.some((c) => c.includes('NOT expired'))) {
    outcome = 'not_currently_eligible'
    reasoning.push('The default bail right has not yet accrued. Other routes (s.480, s.483) may be available.')
  } else if (conditionsFailed.some((c) => c.includes('Charge sheet has been filed'))) {
    outcome = 'not_currently_eligible'
  } else if (conditionsPassed.includes('Investigation period has expired') && conditionsPassed.includes('No charge sheet filed') && conditionsPassed.includes('Default bail was claimed in time')) {
    // Rule is draft — cannot return potentially_eligible
    outcome = 'requires_legal_review'
    reasoning.push('The conditions for default bail appear to be met. However, this rule is in draft status and requires legal review before producing an eligibility result.')
  } else {
    outcome = 'insufficient_information'
  }

  if (specialActSections.length > 0) {
    outcome = 'requires_legal_review'
  }

  return {
    route: 'default_bail_s187',
    rule_id: rule.id,
    rule_version: rule.version,
    outcome,
    inputs_snapshot: inputs as any,
    conditions_passed: conditionsPassed,
    conditions_failed: conditionsFailed,
    conditions_unknown: conditionsUnknown,
    exceptions_applied: specialActSections.length > 0 ? ['Special Act check required'] : [],
    missing_information: missingInfo,
    calculation,
    reasoning: reasoning.join(' '),
    sources: ['BNSS s.187(3)'],
    as_of_date: inputs.as_of_date,
    is_outdated: false,
  }
}

function evaluateMaxDetentionS479(
  inputs: BailEngineInputs,
  rule: RuleMeta
): AssessmentResult {
  const conditionsPassed: string[] = []
  const conditionsFailed: string[] = []
  const conditionsUnknown: string[] = []
  const missingInfo: string[] = []
  const reasoning: string[] = []
  let calculation: Record<string, any> | null = null

  // Exclusion: offences punishable with death or life imprisonment
  const deathOrLifeSections = inputs.sections.filter(
    (s) => s.punishable_with_death_or_life === true
  )
  if (deathOrLifeSections.length > 0) {
    conditionsFailed.push('Offence punishable with death or life imprisonment — s.479 exclusion applies')
    reasoning.push(
      `Section(s) ${deathOrLifeSections.map((s) => `${s.act} s.${s.section}`).join(', ')} punishable with death or life imprisonment. Section 479 BNSS does not apply to such offences.`
    )
    return {
      route: 'max_detention_s479',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'not_currently_eligible',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: conditionsFailed,
      conditions_unknown: [],
      exceptions_applied: ['Death/life imprisonment exclusion'],
      missing_information: [],
      calculation: null,
      reasoning: reasoning.join(' ') + ' Other routes (s.480, s.483) may be available.',
      sources: ['BNSS s.479'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  // Check for unknown death/life status
  const unknownPunishment = inputs.sections.filter((s) => s.punishable_with_death_or_life === null)
  if (unknownPunishment.length > 0) {
    missingInfo.push('Whether any offence is punishable with death or life imprisonment')
    conditionsUnknown.push('Punishment category unknown for some sections')
  }

  // Determine threshold: one-half or one-third
  let threshold: string
  let thresholdFraction: number

  if (inputs.is_first_time_offender === true) {
    threshold = 'one-third'
    thresholdFraction = 1 / 3
    conditionsPassed.push('First-time offender (never convicted of any offence) — one-third threshold applies')
    reasoning.push('The accused is a first-time offender (never convicted of any offence). The one-third threshold applies under s.479 BNSS.')
  } else if (inputs.is_first_time_offender === false) {
    threshold = 'one-half'
    thresholdFraction = 1 / 2
    conditionsPassed.push('Not a first-time offender — one-half threshold applies')
    reasoning.push('The accused is not a first-time offender. The one-half threshold applies under s.479 BNSS.')
  } else {
    threshold = 'one-half (default, pending verification)'
    thresholdFraction = 1 / 2
    missingInfo.push('Whether the accused is a first-time offender (never convicted of any offence)')
    conditionsUnknown.push('First-time offender status unknown — defaulting to one-half threshold')
  }

  // Multiple offences / pending cases bar
  if (inputs.other_pending_cases !== null && inputs.other_pending_cases > 0) {
    conditionsFailed.push('Multiple pending cases — s.479 bar may apply')
    reasoning.push(`The accused has ${inputs.other_pending_cases} other pending case(s). Section 479 BNSS may not apply where multiple offences or cases are pending against the accused.`)
  } else if (inputs.other_pending_cases === null) {
    missingInfo.push('Whether the accused has other pending cases')
  }

  // Delay attributable to accused
  if (inputs.delay_attributable_to_accused === true) {
    conditionsFailed.push('Delay attributable to the accused — period may be excluded')
    reasoning.push('Delay in proceedings attributable to the accused. The period of delay may be excluded from the custody calculation.')
  } else if (inputs.delay_attributable_to_accused === null) {
    missingInfo.push('Whether any delay is attributable to the accused')
  }

  // Calculate custody days
  if (inputs.custody_start_date && inputs.as_of_date) {
    const custodyDays = calculateCustodyDays(
      inputs.custody_start_date,
      inputs.as_of_date,
      inputs.custody_breaks
    )

    // Find the maximum imprisonment across all sections
    const maxImprisonment = Math.max(
      ...inputs.sections
        .map((s) => s.max_imprisonment_years)
        .filter((v): v is number => v !== null)
    )

    if (maxImprisonment && maxImprisonment > 0) {
      const maxDetentionDays = Math.floor(maxImprisonment * 365 * thresholdFraction)

      calculation = {
        custody_start: inputs.custody_start_date,
        as_of_date: inputs.as_of_date,
        custody_days: custodyDays,
        max_imprisonment_years: maxImprisonment,
        threshold: threshold,
        max_detention_days: maxDetentionDays,
        threshold_exceeded: custodyDays >= maxDetentionDays,
      }

      conditionsPassed.push(`Maximum imprisonment: ${maxImprisonment} years`)
      conditionsPassed.push(`Threshold: ${threshold} = ${maxDetentionDays} days`)
      conditionsPassed.push(`Custody days as of ${inputs.as_of_date}: ${custodyDays}`)

      reasoning.push(
        `The maximum imprisonment for the offence(s) is ${maxImprisonment} years. The ${threshold} threshold is ${maxDetentionDays} days. The accused has been in custody for ${custodyDays} days as of ${inputs.as_of_date}.`
      )

      if (custodyDays >= maxDetentionDays) {
        conditionsPassed.push('Custody period has exceeded the maximum detention threshold')
        reasoning.push('The custody period has exceeded the maximum detention threshold.')
      } else {
        conditionsFailed.push(`Custody period has NOT exceeded the threshold (${custodyDays} of ${maxDetentionDays} days)`)
        reasoning.push(`The custody period has not yet exceeded the threshold. ${maxDetentionDays - custodyDays} more days are needed.`)
      }
    } else {
      missingInfo.push('Maximum imprisonment for the offence(s) — needed to calculate the threshold')
    }
  } else {
    if (!inputs.custody_start_date) missingInfo.push('Custody start date')
  }

  // Supreme Court August 2024 direction
  reasoning.push(
    'The Supreme Court directed in August 2024 that section 479 BNSS also applies to cases registered before 1 July 2024. This should be verified against the order and later developments.'
  )

  // Juvenile check
  if (inputs.is_juvenile === true) {
    return {
      route: 'max_detention_s479',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'requires_legal_review',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: [],
      conditions_unknown: [],
      exceptions_applied: ['Juvenile Justice Act'],
      missing_information: [],
      calculation,
      reasoning: 'The accused is a juvenile. The case must be routed under the Juvenile Justice Act.',
      sources: ['BNSS s.479', 'Juvenile Justice Act, 2015'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  // Special Act check
  const specialActSections = inputs.sections.filter((s) => s.is_special_act)
  if (specialActSections.length > 0) {
    reasoning.push(`Special Act offence(s): ${specialActSections.map((s) => s.special_act_name).join(', ')}. Special Act provisions may have different detention limits.`)
  }

  // Determine outcome
  let outcome: AssessmentOutcome
  if (conditionsFailed.some((c) => c.includes('death or life imprisonment'))) {
    outcome = 'not_currently_eligible'
  } else if (conditionsFailed.some((c) => c.includes('NOT exceeded'))) {
    outcome = 'not_currently_eligible'
    reasoning.push('The maximum detention threshold has not been reached. Other routes (s.480, s.483) may be available.')
  } else if (conditionsPassed.some((c) => c.includes('exceeded the maximum detention threshold'))) {
    // Rule is draft — cannot return potentially_eligible
    outcome = 'requires_legal_review'
    reasoning.push('The custody period appears to have exceeded the maximum detention threshold. However, this rule is in draft status and requires legal review before producing an eligibility result.')
  } else if (missingInfo.length > 0) {
    outcome = 'insufficient_information'
  } else {
    outcome = 'insufficient_information'
  }

  if (conditionsFailed.some((c) => c.includes('Multiple pending cases'))) {
    outcome = 'requires_legal_review'
  }
  if (specialActSections.length > 0) {
    outcome = 'requires_legal_review'
  }

  return {
    route: 'max_detention_s479',
    rule_id: rule.id,
    rule_version: rule.version,
    outcome,
    inputs_snapshot: inputs as any,
    conditions_passed: conditionsPassed,
    conditions_failed: conditionsFailed,
    conditions_unknown: conditionsUnknown,
    exceptions_applied: conditionsFailed.filter((c) => c.includes('exclusion') || c.includes('bar') || c.includes('delay')),
    missing_information: missingInfo,
    calculation,
    reasoning: reasoning.join(' '),
    sources: ['BNSS s.479'],
    as_of_date: inputs.as_of_date,
    is_outdated: false,
  }
}

function evaluateAnticipatoryS482(
  inputs: BailEngineInputs,
  rule: RuleMeta
): AssessmentResult {
  // Discretionary route — NEVER returns potentially_eligible
  const factors = [
    'Nature and gravity of the accusation',
    'Criminal antecedents of the applicant',
    'Likelihood of the applicant fleeing from justice',
    'Whether the accusation appears aimed at humiliating or injuring the applicant',
  ]

  const nonBailableSections = inputs.sections.filter((s) => s.bailable === 'non_bailable')

  if (nonBailableSections.length === 0) {
    return {
      route: 'anticipatory_s482',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'not_currently_eligible',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: ['No non-bailable offence — s.482 is for non-bailable offences only'],
      conditions_unknown: [],
      exceptions_applied: [],
      missing_information: [],
      calculation: null,
      reasoning: 'No non-bailable offences identified. Section 482 (anticipatory bail) applies only to non-bailable offences. If all offences are bailable, bail is a matter of right under s.478.',
      sources: ['BNSS s.482'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  if (inputs.is_juvenile === true) {
    return {
      route: 'anticipatory_s482',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'requires_legal_review',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: [],
      conditions_unknown: [],
      exceptions_applied: ['Juvenile Justice Act'],
      missing_information: [],
      calculation: null,
      reasoning: 'The accused is a juvenile. The Juvenile Justice Act applies.',
      sources: ['BNSS s.482', 'Juvenile Justice Act, 2015'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  return {
    route: 'anticipatory_s482',
    rule_id: rule.id,
    rule_version: rule.version,
    outcome: 'requires_legal_review',
    inputs_snapshot: inputs as any,
    conditions_passed: [],
    conditions_failed: [],
    conditions_unknown: factors,
    exceptions_applied: [],
    missing_information: ['Criminal antecedents', 'Whether arrest is apprehended'],
    calculation: null,
    reasoning: `Section 482 BNSS provides anticipatory bail at the discretion of the High Court or Sessions Court. The Court considers: ${factors.join('; ')}. This route requires legal review — the system does not compute eligibility for discretionary routes.`,
    sources: ['BNSS s.482'],
    as_of_date: inputs.as_of_date,
    is_outdated: false,
  }
}

function evaluateSessionsHcS483(
  inputs: BailEngineInputs,
  rule: RuleMeta
): AssessmentResult {
  const nonBailableSections = inputs.sections.filter((s) => s.bailable === 'non_bailable')

  if (nonBailableSections.length === 0) {
    return {
      route: 'sessions_hc_s483',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'not_currently_eligible',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: ['No non-bailable offence — s.483 general jurisdiction is for non-bailable offences'],
      conditions_unknown: [],
      exceptions_applied: [],
      missing_information: [],
      calculation: null,
      reasoning: 'No non-bailable offences identified. Section 483 (general discretionary bail by Sessions/HC) applies to non-bailable offences. If all offences are bailable, s.478 applies instead.',
      sources: ['BNSS s.483'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  if (inputs.is_juvenile === true) {
    return {
      route: 'sessions_hc_s483',
      rule_id: rule.id,
      rule_version: rule.version,
      outcome: 'requires_legal_review',
      inputs_snapshot: inputs as any,
      conditions_passed: [],
      conditions_failed: [],
      conditions_unknown: [],
      exceptions_applied: ['Juvenile Justice Act'],
      missing_information: [],
      calculation: null,
      reasoning: 'The accused is a juvenile. The Juvenile Justice Act applies.',
      sources: ['BNSS s.483', 'Juvenile Justice Act, 2015'],
      as_of_date: inputs.as_of_date,
      is_outdated: false,
    }
  }

  return {
    route: 'sessions_hc_s483',
    rule_id: rule.id,
    rule_version: rule.version,
    outcome: 'requires_legal_review',
    inputs_snapshot: inputs as any,
    conditions_passed: [],
    conditions_failed: [],
    conditions_unknown: ['Court discretion — factors to be evaluated by the Court'],
    exceptions_applied: [],
    missing_information: ['Judicial consideration factors (gravity, criminal history, flight risk, witness influence, evidence tampering, earlier bail orders)'],
    calculation: null,
    reasoning: 'Section 483 BNSS provides the general discretionary bail jurisdiction of the Sessions Court and High Court for non-bailable offences. The Court may impose conditions. This route requires legal review — the system does not compute eligibility for discretionary routes.',
    sources: ['BNSS s.483'],
    as_of_date: inputs.as_of_date,
    is_outdated: false,
  }
}

// ---- Main evaluation function ----

export function evaluateAllRoutes(inputs: BailEngineInputs): AssessmentResult[] {
  const results: AssessmentResult[] = []

  for (const rule of RULES) {
    let result: AssessmentResult
    switch (rule.route) {
      case 'bailable_s478':
        result = evaluateBailableS478(inputs, rule)
        break
      case 'non_bailable_s480':
        result = evaluateNonBailableS480(inputs, rule)
        break
      case 'default_bail_s187':
        result = evaluateDefaultBailS187(inputs, rule)
        break
      case 'max_detention_s479':
        result = evaluateMaxDetentionS479(inputs, rule)
        break
      case 'anticipatory_s482':
        result = evaluateAnticipatoryS482(inputs, rule)
        break
      case 'sessions_hc_s483':
        result = evaluateSessionsHcS483(inputs, rule)
        break
      default:
        continue
    }
    results.push(result)
  }

  return results
}

// ---- Get rule metadata ----

export function getRules(): RuleMeta[] {
  return RULES
}

export function getRule(route: BailRoute): RuleMeta | null {
  return RULES.find((r) => r.route === route) || null
}

// ---- Outcome label helper ----

export const OUTCOME_LABELS: Record<AssessmentOutcome, string> = {
  potentially_eligible: 'Potentially Eligible',
  requires_legal_review: 'Requires Legal Review',
  not_currently_eligible: 'Not Currently Eligible Under the Evaluated Provision',
  insufficient_information: 'Insufficient Information — Legal Review Required',
}

export const ROUTE_LABELS: Record<BailRoute, string> = {
  bailable_s478: 'Bailable Offence (BNSS s.478)',
  non_bailable_s480: 'Non-Bailable Offence — Discretionary (BNSS s.480)',
  default_bail_s187: 'Default Bail — Investigation Period Expired (BNSS s.187(3))',
  max_detention_s479: 'Maximum Undertrial Detention (BNSS s.479)',
  anticipatory_s482: 'Anticipatory Bail (BNSS s.482)',
  sessions_hc_s483: 'Sessions Court / High Court Powers (BNSS s.483)',
}
