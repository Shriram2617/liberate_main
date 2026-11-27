// ---- Database table types (match Supabase schema) ----

export type CaseStatus = 'draft' | 'extraction_pending' | 'extraction_review' | 'section_mapping' | 'assessment_pending' | 'lawyer_review' | 'completed' | 'archived'

export type DocumentType = 'fir' | 'remand_order' | 'charge_sheet' | 'bail_order' | 'other'
export type DocumentStatus = 'uploaded' | 'ocr_processing' | 'ocr_complete' | 'ocr_failed' | 'manual_entry'

export type FieldStatus = 'found' | 'not_mentioned' | 'needs_verification' | 'manual_entry'
export type Confidence = 'high' | 'medium' | 'low'

export type LegalFramework = 'IPC' | 'BNS' | 'CrPC' | 'BNSS' | 'EvidenceAct' | 'BSA' | 'SpecialAct'

export type SectionBailability = 'bailable' | 'non_bailable' | 'unknown'
export type SectionCognizability = 'cognizable' | 'non_cognizable' | 'unknown'

export type RuleReviewStatus = 'draft' | 'in_review' | 'reviewed' | 'published'
export type AssessmentOutcome = 'potentially_eligible' | 'requires_legal_review' | 'not_currently_eligible' | 'insufficient_information'

export type BailRoute = 'bailable_s478' | 'non_bailable_s480' | 'default_bail_s187' | 'max_detention_s479' | 'anticipatory_s482' | 'sessions_hc_s483'

// ---- Extracted field structure ----

export interface ExtractedField<T = string> {
  value: T | null
  status: FieldStatus
  confidence: Confidence
  source_passage: string | null
  source_page: number | null
  supplied_by: 'extraction' | 'user' | 'lawyer'
  extracted_value: T | null
  corrected_value: T | null
}

// ---- Case extraction schema ----

export interface CaseExtraction {
  case: {
    fir_number: ExtractedField<string>
    police_station: ExtractedField<string>
    district: ExtractedField<string>
    state: ExtractedField<string>
    registration_date: ExtractedField<string>
    other_identifiers: ExtractedField<string>
  }
  parties: {
    accused: ExtractedField<string>
    complainant: ExtractedField<string>
    victim: ExtractedField<string>
    others: ExtractedField<string>
  }
  legal: {
    acts: ExtractedField<string[]>
    sections: ExtractedField<string[]>
    offence_descriptions: ExtractedField<string[]>
  }
  facts: {
    incident_date: ExtractedField<string>
    incident_place: ExtractedField<string>
    allegations: ExtractedField<string>
    important_facts: ExtractedField<string>
    evidence: ExtractedField<string>
    witnesses: ExtractedField<string>
  }
  bail: {
    arrest_date: ExtractedField<string>
    first_remand_date: ExtractedField<string>
    custody_start: ExtractedField<string>
    custody_breaks: ExtractedField<string>
    charge_sheet_date: ExtractedField<string>
    prior_convictions: ExtractedField<string>
    other_pending_cases: ExtractedField<string>
    previous_bail_orders: ExtractedField<string>
    conditions: ExtractedField<string>
    age_of_accused: ExtractedField<string>
  }
}

// ---- Section mapping ----

export interface SectionMapping {
  id: string
  act: LegalFramework
  section_number: string
  sub_sections: string[]
  read_with: string[]
  official_description: string
  punishment: string
  bailable: SectionBailability
  cognizable: SectionCognizability
  triable_court: string
  bail_provision: string
  source_id: string | null
  source_url: string | null
  effective_date: string | null
  ipc_bns_equivalent: string | null
  flags: string[]
}

// ---- Legal source ----

export interface LegalSource {
  id: string
  act: LegalFramework
  section: string
  passage: string
  url: string
  version: string
  effective_date: string
  verification_date: string
  verified_by: string | null
}

// ---- Bail rule ----

export interface BailRule {
  id: string
  route: BailRoute
  act: LegalFramework
  section: string
  version: number
  conditions: Record<string, any>
  required_inputs: string[]
  logic: Record<string, any>
  exceptions: string[]
  legal_source_id: string | null
  effective_from: string
  effective_to: string | null
  explanation_template: string
  review_status: RuleReviewStatus
  reviewer: string | null
  review_date: string | null
}

// ---- Assessment result ----

export interface AssessmentResult {
  route: BailRoute
  rule_id: string
  rule_version: number
  outcome: AssessmentOutcome
  inputs_snapshot: Record<string, any>
  conditions_passed: string[]
  conditions_failed: string[]
  conditions_unknown: string[]
  exceptions_applied: string[]
  missing_information: string[]
  calculation: Record<string, any> | null
  reasoning: string
  sources: string[]
  as_of_date: string
  is_outdated: boolean
}

// ---- Empty extraction factory ----

function emptyField<T>(defaults?: Partial<ExtractedField<T>>): ExtractedField<T> {
  return {
    value: null,
    status: 'not_mentioned',
    confidence: 'low',
    source_passage: null,
    source_page: null,
    supplied_by: 'extraction',
    extracted_value: null,
    corrected_value: null,
    ...defaults,
  }
}

export function emptyExtraction(): CaseExtraction {
  return {
    case: {
      fir_number: emptyField(),
      police_station: emptyField(),
      district: emptyField(),
      state: emptyField(),
      registration_date: emptyField(),
      other_identifiers: emptyField(),
    },
    parties: {
      accused: emptyField(),
      complainant: emptyField(),
      victim: emptyField(),
      others: emptyField(),
    },
    legal: {
      acts: emptyField<string[]>({ value: [], extracted_value: [] }),
      sections: emptyField<string[]>({ value: [], extracted_value: [] }),
      offence_descriptions: emptyField<string[]>({ value: [], extracted_value: [] }),
    },
    facts: {
      incident_date: emptyField(),
      incident_place: emptyField(),
      allegations: emptyField(),
      important_facts: emptyField(),
      evidence: emptyField(),
      witnesses: emptyField(),
    },
    bail: {
      arrest_date: emptyField(),
      first_remand_date: emptyField(),
      custody_start: emptyField(),
      custody_breaks: emptyField(),
      charge_sheet_date: emptyField(),
      prior_convictions: emptyField(),
      other_pending_cases: emptyField(),
      previous_bail_orders: emptyField(),
      conditions: emptyField(),
      age_of_accused: emptyField(),
    },
  }
}
