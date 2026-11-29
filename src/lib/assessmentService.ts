// Assessment service
//
// Converts a confirmed CaseExtraction + SectionMapping[] into the
// BailEngineInputs the rules engine needs, runs evaluateAllRoutes,
// and saves the results to the assessments table.
//
// This is DETERMINISTIC: same inputs → same results. The rules engine
// never grants bail or predicts a court decision. Draft rules always
// return "Requires Legal Review".

import type { CaseExtraction, SectionMapping, AssessmentResult } from '../types/case'
import type { BailEngineInputs } from './rulesEngine'
import { evaluateAllRoutes, getRules } from './rulesEngine'

// ---- Convert extraction + mappings → engine inputs ----

function parseNumber(value: string | null | undefined): number | null {
  if (!value) return null
  const n = parseInt(value, 10)
  return isNaN(n) ? null : n
}

function parseBoolean(value: string | null | undefined): boolean | null {
  if (!value) return null
  const lower = value.toLowerCase().trim()
  if (lower === 'yes' || lower === 'true' || lower === '1' || lower === 'y') return true
  if (lower === 'no' || lower === 'false' || lower === '0' || lower === 'n') return false
  return null
}

function parseDate(value: string | null | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  // Already ISO format
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
  // DD-MM-YYYY or DD/MM/YYYY
  const m = trimmed.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/)
  if (m) {
    let [, day, month, year] = m
    if (day.length === 1) day = '0' + day
    if (month.length === 1) month = '0' + month
    if (year.length === 2) year = '20' + year
    return `${year}-${month}-${day}`
  }
  return null
}

// Parse custody breaks from a string like "2024-01-15 to 2024-01-20; 2024-03-01 to 2024-03-05"
function parseCustodyBreaks(value: string | null | undefined): Array<{ from: string; to: string }> | null {
  if (!value || !value.trim()) return null
  const breaks: Array<{ from: string; to: string }> = []
  const parts = value.split(/[;,\n]/)
  for (const part of parts) {
    const match = part.trim().match(/(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2})\s*(?:to|-)\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2})/i)
    if (match) {
      const from = parseDate(match[1])
      const to = parseDate(match[2])
      if (from && to) breaks.push({ from, to })
    }
  }
  return breaks.length > 0 ? breaks : null
}

// Infer max imprisonment years from punishment text (conservative)
function inferMaxImprisonment(punishment: string): number | null {
  if (!punishment) return null
  // Look for "imprisonment for life" or "life imprisonment"
  if (/life\s+imprisonment/i.test(punishment) || /imprisonment\s+for\s+life/i.test(punishment)) {
    return -1 // sentinel for life imprisonment
  }
  // Look for "death"
  if (/\bdeath\b/i.test(punishment)) {
    return -2 // sentinel for death
  }
  // Look for "up to N years" or "N years"
  const yearMatch = punishment.match(/(?:up\s+to\s+)?(\d+)\s+years?/i)
  if (yearMatch) {
    return parseInt(yearMatch[1], 10)
  }
  // Look for "N months"
  const monthMatch = punishment.match(/(\d+)\s+months?/i)
  if (monthMatch) {
    return Math.ceil(parseInt(monthMatch[1], 10) / 12)
  }
  return null
}

// Check if punishable with death or life
function isPunishableWithDeathOrLife(punishment: string | null): boolean | null {
  if (!punishment) return null
  if (/life\s+imprisonment/i.test(punishment) || /imprisonment\s+for\s+life/i.test(punishment)) return true
  if (/\bdeath\b/i.test(punishment)) return true
  return false
}

export function buildEngineInputs(
  extraction: CaseExtraction,
  mappings: SectionMapping[],
  asOfDate?: string,
): BailEngineInputs {
  const bail = extraction.bail
  const today = asOfDate || new Date().toISOString().split('T')[0]

  // Build sections array from mappings
  const sections = mappings.map((m) => {
    const isSpecialAct = m.flags.includes('special_act_restriction') || m.act === 'SpecialAct'
    let specialActName: string | null = null
    if (isSpecialAct) {
      // Try to extract act name from flags or description
      const desc = m.official_description.toLowerCase()
      if (desc.includes('ndps')) specialActName = 'NDPS Act'
      else if (desc.includes('pmla')) specialActName = 'PMLA'
      else if (desc.includes('uapa')) specialActName = 'UAPA'
      else if (desc.includes('pocso')) specialActName = 'POCSO Act'
      else if (desc.includes('sc/st')) specialActName = 'SC/ST Act'
      else specialActName = m.act
    }

    const maxYears = inferMaxImprisonment(m.punishment || '')

    return {
      act: m.act,
      section: m.section_number,
      bailable: m.bailable,
      punishable_with_death_or_life: isPunishableWithDeathOrLife(m.punishment || null),
      max_imprisonment_years: maxYears,
      is_special_act: isSpecialAct,
      special_act_name: specialActName,
    }
  })

  // Parse age
  const ageRaw = bail.age_of_accused.value as string | null
  const age = parseNumber(ageRaw)
  const isJuvenile = age !== null ? age < 18 : null

  // Parse prior convictions
  const priorConvictionsRaw = bail.prior_convictions.value as string | null
  const priorConvictions = parseNumber(priorConvictionsRaw)
  const isFirstTimeOffender = priorConvictions !== null ? priorConvictions === 0 : null

  // Parse other pending cases
  const otherPendingRaw = bail.other_pending_cases.value as string | null
  const otherPendingCases = parseNumber(otherPendingRaw)

  // Parse charge sheet
  const chargeSheetDate = parseDate(bail.charge_sheet_date.value as string | null)
  const chargeSheetFiled = chargeSheetDate !== null ? true : null

  // Parse dates
  const arrestDate = parseDate(bail.arrest_date.value as string | null)
  const firstRemandDate = parseDate(bail.first_remand_date.value as string | null)
  const custodyStart = parseDate(bail.custody_start.value as string | null) || firstRemandDate || arrestDate

  // Parse custody breaks
  const custodyBreaks = parseCustodyBreaks(bail.custody_breaks.value as string | null)

  // Determine investigation period (60 or 90 days)
  // 90 days for offences punishable with death, life, or 10+ years
  // 60 days for other offences
  let investigationPeriodDays: number | null = null
  const hasSeriousOffence = sections.some(
    (s) => s.punishable_with_death_or_life === true ||
    (s.max_imprisonment_years !== null && s.max_imprisonment_years >= 10 && s.max_imprisonment_years > 0)
  )
  const hasMinorOffence = sections.some(
    (s) => s.punishable_with_death_or_life === false &&
    (s.max_imprisonment_years === null || (s.max_imprisonment_years > 0 && s.max_imprisonment_years < 10))
  )
  if (hasSeriousOffence && !hasMinorOffence) {
    investigationPeriodDays = 90
  } else if (hasMinorOffence && !hasSeriousOffence) {
    investigationPeriodDays = 60
  } else if (hasSeriousOffence && hasMinorOffence) {
    // Mixed — needs legal review to determine which period applies
    investigationPeriodDays = null
  }

  // Default bail claimed
  const defaultBailClaimed = parseBoolean(bail.previous_bail_orders.value as string | null)

  // Delay attributable to accused
  const delayAttributable = null // cannot be determined from extraction — needs legal review

  return {
    sections,
    arrest_date: arrestDate,
    first_remand_date: firstRemandDate,
    custody_start_date: custodyStart,
    custody_breaks: custodyBreaks,
    charge_sheet_filed: chargeSheetFiled,
    charge_sheet_date: chargeSheetDate,
    is_first_time_offender: isFirstTimeOffender,
    is_juvenile: isJuvenile,
    age_of_accused: age,
    prior_convictions: priorConvictions,
    other_pending_cases: otherPendingCases,
    as_of_date: today,
    investigation_period_days: investigationPeriodDays,
    default_bail_claimed: defaultBailClaimed,
    previous_bail_orders: bail.previous_bail_orders.value as string | null,
    delay_attributable_to_accused: delayAttributable,
  }
}

// ---- Run assessment and save ----

export interface AssessmentSummary {
  results: AssessmentResult[]
  inputs: BailEngineInputs
  ruleCount: number
  hasDraftRules: boolean
}

export function runAssessment(
  extraction: CaseExtraction,
  mappings: SectionMapping[],
  asOfDate?: string,
): AssessmentSummary {
  const inputs = buildEngineInputs(extraction, mappings, asOfDate)
  const results = evaluateAllRoutes(inputs)
  const rules = getRules()
  const hasDraftRules = rules.some((r) => r.review_status === 'draft')

  return {
    results,
    inputs,
    ruleCount: rules.length,
    hasDraftRules,
  }
}

export async function saveAssessments(
  caseId: string,
  results: AssessmentResult[],
  inputs: BailEngineInputs,
): Promise<void> {
  const { supabase } = await import('./supabaseClient')

  const rows = results.map((r) => ({
    case_id: caseId,
    route: r.route,
    rule_version: r.rule_version,
    outcome: r.outcome,
    inputs_snapshot: r.inputs_snapshot,
    conditions_passed: r.conditions_passed,
    conditions_failed: r.conditions_failed,
    conditions_unknown: r.conditions_unknown,
    exceptions_applied: r.exceptions_applied,
    missing_information: r.missing_information,
    calculation: r.calculation,
    reasoning: r.reasoning,
    sources: r.sources,
    as_of_date: r.as_of_date,
    is_outdated: false,
  }))

  const { error } = await supabase.from('assessments').insert(rows as any)

  if (error) {
    throw new Error(`Failed to save assessments: ${error.message}`)
  }

  // Update case status to assessment_pending (stays here until lawyer review)
  await supabase
    .from('cases')
    .update({ status: 'assessment_pending' })
    .eq('id', caseId)
}
