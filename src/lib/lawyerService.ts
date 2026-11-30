// Lawyer service
//
// Handles lawyer registration, verification status, legal aid requests,
// and lawyer reviews. All data is stored in Supabase with RLS.

export interface LawyerProfile {
  id: string
  user_id: string
  name: string
  bar_enrolment_number: string
  bar_council: string | null
  state: string | null
  district: string | null
  practice_area: string | null
  contact: string | null
  is_verified: boolean
  verified_at: string | null
  created_at: string
}

export interface LegalAidRequest {
  id: string
  case_id: string
  user_id: string
  lawyer_id: string | null
  status: 'pending' | 'assigned' | 'completed' | 'revoked'
  consent_given: boolean
  consent_given_at: string | null
  message: string | null
  created_at: string
}

export interface LawyerReview {
  id: string
  case_id: string
  lawyer_id: string
  review_status: 'verified' | 'needs_correction' | 'further_review'
  comments: string | null
  corrections_json: Record<string, any> | null
  created_at: string
}

// ---- Registration ----

export async function registerLawyer(
  name: string,
  barEnrolmentNumber: string,
  barCouncil: string,
  state: string,
  district: string,
  practiceArea: string,
  contact: string,
): Promise<LawyerProfile> {
  const { supabase } = await import('./supabaseClient')
  const { data: authData } = await supabase.auth.getUser()
  if (!authData.user) throw new Error('Must be signed in to register as a lawyer')

  const { data, error } = await supabase
    .from('lawyers')
    .insert({
      user_id: authData.user.id,
      name,
      bar_enrolment_number: barEnrolmentNumber,
      bar_council: barCouncil,
      state,
      district,
      practice_area: practiceArea,
      contact,
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(`Registration failed: ${error.message}`)
  }

  return data as LawyerProfile
}

export async function getLawyerProfile(): Promise<LawyerProfile | null> {
  const { supabase } = await import('./supabaseClient')
  const { data: authData } = await supabase.auth.getUser()
  if (!authData.user) return null

  const { data, error } = await supabase
    .from('lawyers')
    .select('*')
    .eq('user_id', authData.user.id)
    .maybeSingle()

  if (error || !data) return null
  return data as LawyerProfile
}

// ---- Legal Aid Requests ----

export async function createLegalAidRequest(
  caseId: string,
  message: string,
): Promise<LegalAidRequest> {
  const { supabase } = await import('./supabaseClient')

  const { data, error } = await supabase
    .from('legal_aid_requests')
    .insert({
      case_id: caseId,
      consent_given: true,
      consent_given_at: new Date().toISOString(),
      status: 'pending',
      message,
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(`Failed to create legal aid request: ${error.message}`)
  }

  return data as LegalAidRequest
}

export async function getLegalAidRequestsForUser(): Promise<LegalAidRequest[]> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('legal_aid_requests')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) return []
  return (data || []) as LegalAidRequest[]
}

export async function getLegalAidRequestsForLawyer(): Promise<LegalAidRequest[]> {
  const { supabase } = await import('./supabaseClient')
  const profile = await getLawyerProfile()
  if (!profile) return []

  const { data, error } = await supabase
    .from('legal_aid_requests')
    .select('*')
    .or(`lawyer_id.eq.${profile.id},status.eq.pending`)
    .order('created_at', { ascending: false })

  if (error) return []
  return (data || []) as LegalAidRequest[]
}

export async function assignLawyerToRequest(
  requestId: string,
  lawyerId: string,
): Promise<void> {
  const { supabase } = await import('./supabaseClient')
  const { error } = await supabase
    .from('legal_aid_requests')
    .update({ lawyer_id: lawyerId, status: 'assigned' })
    .eq('id', requestId)

  if (error) {
    throw new Error(`Failed to assign lawyer: ${error.message}`)
  }
}

export async function revokeLegalAidRequest(requestId: string): Promise<void> {
  const { supabase } = await import('./supabaseClient')
  const { error } = await supabase
    .from('legal_aid_requests')
    .update({ status: 'revoked' })
    .eq('id', requestId)

  if (error) {
    throw new Error(`Failed to revoke request: ${error.message}`)
  }
}

// ---- Lawyer Reviews ----

export async function submitLawyerReview(
  caseId: string,
  reviewStatus: 'verified' | 'needs_correction' | 'further_review',
  comments: string,
  corrections: Record<string, any> | null,
): Promise<void> {
  const { supabase } = await import('./supabaseClient')
  const profile = await getLawyerProfile()
  if (!profile) throw new Error('No lawyer profile found')

  const { error } = await supabase
    .from('lawyer_reviews')
    .insert({
      case_id: caseId,
      lawyer_id: profile.id,
      review_status: reviewStatus,
      comments,
      corrections_json: corrections,
    })

  if (error) {
    throw new Error(`Failed to submit review: ${error.message}`)
  }

  // Mark the request as completed
  await supabase
    .from('legal_aid_requests')
    .update({ status: 'completed' })
    .eq('case_id', caseId)
    .eq('lawyer_id', profile.id)
    .eq('status', 'assigned')
}

export async function getLawyerReviews(caseId: string): Promise<LawyerReview[]> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('lawyer_reviews')
    .select('*')
    .eq('case_id', caseId)
    .order('created_at', { ascending: false })

  if (error || !data) return []
  return data as LawyerReview[]
}

// ---- Case data for lawyers ----

export async function getCaseForLawyer(caseId: string): Promise<{
  case: any
  extraction: any
  mappings: any[]
  assessments: any[]
  reviews: LawyerReview[]
} | null> {
  const { supabase } = await import('./supabaseClient')

  const [caseData, extData, mapData, assessData, reviewData] = await Promise.all([
    supabase.from('cases').select('*').eq('id', caseId).maybeSingle(),
    supabase.from('extracted_data').select('*').eq('case_id', caseId).maybeSingle(),
    supabase.from('section_mappings').select('*').eq('case_id', caseId).order('created_at', { ascending: true }),
    supabase.from('assessments').select('*').eq('case_id', caseId).order('created_at', { ascending: true }),
    supabase.from('lawyer_reviews').select('*').eq('case_id', caseId).order('created_at', { ascending: false }),
  ])

  if (caseData.error || !caseData.data) return null

  return {
    case: caseData.data,
    extraction: extData.data,
    mappings: mapData.data || [],
    assessments: assessData.data || [],
    reviews: (reviewData.data || []) as LawyerReview[],
  }
}
