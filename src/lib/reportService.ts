// Report service
//
// Builds a structured, explainable report from:
//   - Confirmed CaseExtraction
//   - SectionMapping[]
//   - AssessmentResult[]
//
// The report includes:
//   - Case summary
//   - Each section with description, punishment, classification, source
//   - Assessment with calculation
//   - Missing facts
//   - Next steps
//   - Judicial consideration factors (no AI risk score)
//   - Case-specific checklist
//
// The report is "Unverified" until a lawyer reviews it.
// The court alone decides bail — this report never predicts a decision.

import type {
  CaseExtraction,
  SectionMapping,
  AssessmentResult,
  AssessmentOutcome,
} from '../types/case'
import { OUTCOME_LABELS, ROUTE_LABELS } from './rulesEngine'

// ---- Report types ----

export interface CaseSummaryField {
  label: string
  value: string | null
  status: string
}

export interface ReportSection {
  act: string
  section: string
  description: string
  punishment: string
  bailable: string
  cognizable: string
  triable_court: string
  bail_provision: string
  source_url: string | null
  ipc_bns_equivalent: string | null
  flags: string[]
}

export interface ReportAssessment {
  route: string
  route_label: string
  outcome: string
  outcome_label: string
  reasoning: string
  calculation: Record<string, any> | null
  conditions_passed: string[]
  conditions_failed: string[]
  conditions_unknown: string[]
  exceptions_applied: string[]
  missing_information: string[]
  sources: string[]
  rule_id: string
  rule_version: number
}

export interface JudicialFactor {
  factor: string
  description: string
  known: boolean
  value: string | null
}

export interface ChecklistItem {
  category: string
  item: string
  done: boolean
  notes: string | null
}

export interface LegalAidInfo {
  name: string
  description: string
  url: string | null
}

export interface CaseReport {
  as_of_date: string
  case_summary: CaseSummaryField[]
  preliminary_status: string
  preliminary_route: string
  sections: ReportSection[]
  assessments: ReportAssessment[]
  missing_facts: string[]
  next_steps: string[]
  judicial_factors: JudicialFactor[]
  checklist: ChecklistItem[]
  legal_aid: LegalAidInfo[]
  disclaimer: string
  is_verified: boolean
  legal_framework: string
  framework_notes: string[]
}

// ---- Build report ----

function fieldToSummary(
  label: string,
  field: { value: string | string[] | null; status: string },
): CaseSummaryField {
  let value: string | null = null
  if (field.value !== null && field.value !== undefined) {
    if (Array.isArray(field.value)) {
      value = field.value.length > 0 ? field.value.join(', ') : null
    } else {
      value = String(field.value)
    }
  }
  return { label, value, status: field.status }
}

export function buildReport(
  extraction: CaseExtraction,
  mappings: SectionMapping[],
  assessments: AssessmentResult[],
  framework: string,
  frameworkNotes: string[],
): CaseReport {
  const asOfDate = new Date().toISOString().split('T')[0]

  // ---- Case summary ----
  const caseSummary: CaseSummaryField[] = [
    fieldToSummary('FIR Number', extraction.case.fir_number as any),
    fieldToSummary('Police Station', extraction.case.police_station as any),
    fieldToSummary('District', extraction.case.district as any),
    fieldToSummary('State', extraction.case.state as any),
    fieldToSummary('Registration Date', extraction.case.registration_date as any),
    fieldToSummary('Accused', extraction.parties.accused as any),
    fieldToSummary('Complainant', extraction.parties.complainant as any),
    fieldToSummary('Incident Date', extraction.facts.incident_date as any),
    fieldToSummary('Incident Place', extraction.facts.incident_place as any),
    fieldToSummary('Arrest Date', extraction.bail.arrest_date as any),
    fieldToSummary('First Remand Date', extraction.bail.first_remand_date as any),
    fieldToSummary('Custody Start', extraction.bail.custody_start as any),
    fieldToSummary('Charge Sheet Date', extraction.bail.charge_sheet_date as any),
    fieldToSummary('Age of Accused', extraction.bail.age_of_accused as any),
  ]

  // ---- Sections ----
  const sections: ReportSection[] = mappings.map((m) => ({
    act: m.act,
    section: m.section_number,
    description: m.official_description,
    punishment: m.punishment,
    bailable: m.bailable,
    cognizable: m.cognizable,
    triable_court: m.triable_court,
    bail_provision: m.bail_provision,
    source_url: m.source_url,
    ipc_bns_equivalent: m.ipc_bns_equivalent,
    flags: m.flags,
  }))

  // ---- Assessments ----
  const reportAssessments: ReportAssessment[] = assessments.map((a) => ({
    route: a.route,
    route_label: ROUTE_LABELS[a.route as keyof typeof ROUTE_LABELS] || a.route,
    outcome: a.outcome,
    outcome_label: OUTCOME_LABELS[a.outcome as AssessmentOutcome] || a.outcome,
    reasoning: a.reasoning,
    calculation: a.calculation,
    conditions_passed: a.conditions_passed,
    conditions_failed: a.conditions_failed,
    conditions_unknown: a.conditions_unknown,
    exceptions_applied: a.exceptions_applied,
    missing_information: a.missing_information,
    sources: a.sources,
    rule_id: a.rule_id,
    rule_version: a.rule_version,
  }))

  const allSectionsBailable = sections.length > 0 && sections.every((section) => section.bailable === 'bailable')
  const preliminaryStatus = allSectionsBailable
    ? 'Bailable offences identified — additional accused and custody information required.'
    : sections.some((section) => section.bailable === 'unknown')
      ? 'Some offence classifications are unknown — legal review is required before applying a bail route.'
      : 'No verified bailable-offence route identified from the confirmed sections.'
  const preliminaryRoute = allSectionsBailable
    ? framework === 'IPC'
      ? 'Bailable-offence route — CrPC s.436'
      : framework === 'BNS'
        ? 'Bailable-offence route — BNSS s.478'
        : 'Bailable-offence route — applicable provision requires legal confirmation'
    : 'Not determined'

  // ---- Missing facts (from extraction fields with not_mentioned or needs_verification) ----
  const missingFacts: string[] = []
  const checkField = (label: string, field: { status: string; value: any }) => {
    if (field.status === 'not_mentioned' && !field.value) {
      missingFacts.push(`${label} — UNKNOWN; not mentioned in FIR and needs manual entry`)
    } else if (field.status === 'needs_verification') {
      missingFacts.push(`${label} — UNKNOWN; needs verification`)
    }
  }
  checkField('Arrest date', extraction.bail.arrest_date as any)
  checkField('First remand date', extraction.bail.first_remand_date as any)
  checkField('Custody start date', extraction.bail.custody_start as any)
  checkField('Charge sheet date', extraction.bail.charge_sheet_date as any)
  checkField('Prior convictions', extraction.bail.prior_convictions as any)
  checkField('Other pending cases', extraction.bail.other_pending_cases as any)
  checkField('Previous bail orders', extraction.bail.previous_bail_orders as any)
  checkField('Age of accused', extraction.bail.age_of_accused as any)

  // Also add missing info from assessment results
  const assessmentMissing = new Set<string>()
  for (const a of assessments) {
    for (const m of a.missing_information) {
      assessmentMissing.add(m)
    }
  }
  for (const m of assessmentMissing) {
    if (!missingFacts.includes(m)) {
      missingFacts.push(m)
    }
  }

  // ---- Next steps ----
  const nextSteps: string[] = []
  const hasEligible = assessments.some((a) => a.outcome === 'potentially_eligible')
  const hasRequiresReview = assessments.some((a) => a.outcome === 'requires_legal_review')
  const hasInsufficient = assessments.some((a) => a.outcome === 'insufficient_information')

  if (hasEligible || hasRequiresReview) {
    nextSteps.push('Have a lawyer review this assessment before filing any bail application.')
  }
  if (hasInsufficient) {
    nextSteps.push('Gather the missing information listed above — especially arrest date, remand date, and charge sheet status.')
  }
  if (missingFacts.some((f) => f.includes('Arrest date') || f.includes('remand'))) {
    nextSteps.push('Upload the remand order to fill in arrest and remand dates automatically.')
  }
  if (missingFacts.some((f) => f.includes('Charge sheet'))) {
    nextSteps.push('Check whether a charge sheet has been filed. Upload it if available.')
  }
  nextSteps.push('Prepare the bail application with the help of a lawyer or legal aid service.')
  nextSteps.push('File the application in the appropriate court (check the triable court for each section).')

  // ---- Judicial consideration factors (no AI risk score) ----
  const judicialFactors: JudicialFactor[] = [
    {
      factor: 'Gravity of the offence',
      description: 'The seriousness of the alleged offence and its impact on society.',
      known: sections.length > 0,
      value: sections.length > 0 ? sections.map((s) => `${s.act} s.${s.section}`).join(', ') : null,
    },
    {
      factor: 'Criminal history',
      description: 'Prior convictions and other pending cases against the accused.',
      known: extraction.bail.prior_convictions.value !== null || extraction.bail.other_pending_cases.value !== null,
      value: [
        extraction.bail.prior_convictions.value ? `Prior convictions: ${extraction.bail.prior_convictions.value}` : null,
        extraction.bail.other_pending_cases.value ? `Other pending cases: ${extraction.bail.other_pending_cases.value}` : null,
      ].filter(Boolean).join('; ') || null,
    },
    {
      factor: 'Flight risk',
      description: 'Likelihood of the accused fleeing from justice if released on bail.',
      known: false,
      value: null,
    },
    {
      factor: 'Witness influence',
      description: 'Possibility of the accused influencing or threatening witnesses.',
      known: false,
      value: null,
    },
    {
      factor: 'Evidence tampering',
      description: 'Risk of the accused tampering with evidence.',
      known: false,
      value: null,
    },
    {
      factor: 'Earlier bail orders',
      description: 'Any previous bail orders in this or related cases.',
      known: extraction.bail.previous_bail_orders.value !== null,
      value: extraction.bail.previous_bail_orders.value as string | null,
    },
  ]

  // ---- Checklist ----
  const checklist: ChecklistItem[] = [
    // Documents
    { category: 'Documents', item: 'FIR copy uploaded and OCR-processed', done: true, notes: null },
    { category: 'Documents', item: 'Remand order uploaded (for arrest/remand dates)', done: false, notes: null },
    { category: 'Documents', item: 'Charge sheet uploaded (if filed)', done: extraction.bail.charge_sheet_date.value !== null, notes: null },
    { category: 'Documents', item: 'Previous bail order uploaded (if any)', done: false, notes: null },
    // Facts to verify
    { category: 'Facts to verify', item: 'Arrest date confirmed', done: extraction.bail.arrest_date.status === 'found' || extraction.bail.arrest_date.status === 'manual_entry', notes: null },
    { category: 'Facts to verify', item: 'First remand date confirmed', done: extraction.bail.first_remand_date.status === 'found' || extraction.bail.first_remand_date.status === 'manual_entry', notes: null },
    { category: 'Facts to verify', item: 'Custody start date confirmed', done: extraction.bail.custody_start.status === 'found' || extraction.bail.custody_start.status === 'manual_entry', notes: null },
    { category: 'Facts to verify', item: 'Age of accused confirmed', done: extraction.bail.age_of_accused.status === 'found' || extraction.bail.age_of_accused.status === 'manual_entry', notes: null },
    { category: 'Facts to verify', item: 'Prior convictions checked', done: extraction.bail.prior_convictions.status !== 'not_mentioned', notes: null },
    // Application preparation
    { category: 'Application preparation', item: 'Legal sections reviewed and confirmed', done: true, notes: null },
    { category: 'Application preparation', item: 'Bail route identified (consult lawyer)', done: assessments.length > 0, notes: null },
    { category: 'Application preparation', item: 'Lawyer has reviewed the assessment', done: false, notes: 'Required before filing' },
    { category: 'Application preparation', item: 'Bail application drafted', done: false, notes: null },
    // Possible conditions
    { category: 'Possible conditions', item: 'Surety/bonds arranged', done: false, notes: null },
    { category: 'Possible conditions', item: 'Travel restrictions considered', done: false, notes: null },
    { category: 'Possible conditions', item: 'Regular reporting conditions considered', done: false, notes: null },
  ]

  // ---- Legal aid info ----
  const legalAid: LegalAidInfo[] = [
    {
      name: 'National Legal Services Authority (NALSA)',
      description: 'Free legal aid to eligible persons. Contact the nearest Legal Services Authority.',
      url: 'https://nalsa.gov.in',
    },
    {
      name: 'State Legal Services Authority',
      description: 'Each state has its own Legal Services Authority. Search for your state\'s authority.',
      url: null,
    },
    {
      name: 'District Legal Services Authority (DLSA)',
      description: 'Located at the district court complex. Provides free legal aid and lok adalats.',
      url: null,
    },
  ]

  // ---- Disclaimer ----
  const disclaimer = `This report is generated by LIBERATE — AI Powered Smart Legal Assistant. It is UNVERIFIED until a qualified lawyer reviews it. The report does not grant bail and does not predict any court decision. Only the court can decide on bail. All rules used are in draft status and require legal review. Assessment date: ${asOfDate}.`

  return {
    as_of_date: asOfDate,
    case_summary: caseSummary,
    preliminary_status: preliminaryStatus,
    preliminary_route: preliminaryRoute,
    sections,
    assessments: reportAssessments,
    missing_facts: missingFacts,
    next_steps: nextSteps,
    judicial_factors: judicialFactors,
    checklist,
    legal_aid: legalAid,
    disclaimer,
    is_verified: false,
    legal_framework: framework,
    framework_notes: frameworkNotes,
  }
}
