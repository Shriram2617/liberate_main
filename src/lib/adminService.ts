// Admin service
//
// Admin rule management and lawyer verification. All authorization is
// server-side via the is_admin() SQL function and RLS policies; this module
// only surfaces friendly errors when the signed-in user is not an admin.

export type RuleReviewStatus = 'draft' | 'in_review' | 'reviewed' | 'published'
export type BailRoute =
  | 'bailable_s478'
  | 'non_bailable_s480'
  | 'default_bail_s187'
  | 'max_detention_s479'
  | 'anticipatory_s482'
  | 'sessions_hc_s483'

export interface BailRuleRow {
  id: string
  route: BailRoute
  act: string
  section: string
  version: number
  conditions: Record<string, unknown>
  required_inputs: string[]
  logic: Record<string, unknown>
  exceptions: string[]
  legal_source_id: string | null
  effective_from: string
  effective_to: string | null
  explanation_template: string
  review_status: RuleReviewStatus
  reviewer: string | null
  review_date: string | null
  created_at: string
  updated_at: string
}

export interface LegalSourceRow {
  id: string
  act: string
  section: string
  passage: string
  url: string
  version: string
  effective_date: string | null
  verification_date: string | null
  verified_by: string | null
  created_at: string
}

export interface AdminLawyerRow {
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

export interface AuditLogRow {
  id: string
  user_id: string | null
  case_id: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  details: Record<string, unknown>
  created_at: string
}

export interface NewBailRule {
  route: BailRoute
  act: string
  section: string
  version: number
  conditions: Record<string, unknown>
  required_inputs: string[]
  logic: Record<string, unknown>
  exceptions: string[]
  legal_source_id: string | null
  effective_from: string
  effective_to: string | null
  explanation_template: string
}

// ---- Admin check ----

export async function isAdmin(): Promise<boolean> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase.rpc('is_admin')
  if (error) return false
  return data === true
}

// ---- Bail rules ----

export async function getBailRules(): Promise<BailRuleRow[]> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('bail_rules')
    .select('*')
    .order('route', { ascending: true })
    .order('version', { ascending: false })

  if (error) throw new Error(`Failed to load rules: ${error.message}`)
  return (data || []) as BailRuleRow[]
}

export async function createBailRule(rule: NewBailRule): Promise<BailRuleRow> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('bail_rules')
    .insert({ ...rule, review_status: 'draft' })
    .select('*')
    .single()

  if (error) throw new Error(`Failed to create rule: ${error.message}`)
  await writeAudit('create_rule', 'bail_rules', (data as BailRuleRow).id, { route: rule.route, version: rule.version })
  return data as BailRuleRow
}

export async function updateBailRule(
  id: string,
  updates: Partial<NewBailRule> & { review_status?: RuleReviewStatus; reviewer?: string; review_date?: string },
): Promise<BailRuleRow> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('bail_rules')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single()

  if (error) throw new Error(`Failed to update rule: ${error.message}`)
  await writeAudit('update_rule', 'bail_rules', id, updates as Record<string, unknown>)
  return data as BailRuleRow
}

// Publishing is the final state transition: draft -> reviewed -> published.
export async function publishBailRule(id: string, reviewer: string): Promise<BailRuleRow> {
  return updateBailRule(id, {
    review_status: 'published',
    reviewer,
    review_date: new Date().toISOString().slice(0, 10),
  })
}

// ---- Legal sources ----

export async function getLegalSources(): Promise<LegalSourceRow[]> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('legal_sources')
    .select('*')
    .order('act', { ascending: true })
    .order('section', { ascending: true })

  if (error) throw new Error(`Failed to load sources: ${error.message}`)
  return (data || []) as LegalSourceRow[]
}

export async function createLegalSource(
  source: Omit<LegalSourceRow, 'id' | 'created_at'>,
): Promise<LegalSourceRow> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('legal_sources')
    .insert(source)
    .select('*')
    .single()

  if (error) throw new Error(`Failed to create source: ${error.message}`)
  await writeAudit('create_source', 'legal_sources', (data as LegalSourceRow).id, { act: source.act, section: source.section })
  return data as LegalSourceRow
}

// ---- Lawyer verification ----

export async function getAllLawyers(): Promise<AdminLawyerRow[]> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('lawyers')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw new Error(`Failed to load lawyers: ${error.message}`)
  return (data || []) as AdminLawyerRow[]
}

export async function setLawyerVerification(lawyerId: string, isVerified: boolean): Promise<void> {
  const { supabase } = await import('./supabaseClient')
  const { error } = await supabase
    .from('lawyers')
    .update({
      is_verified: isVerified,
      verified_at: isVerified ? new Date().toISOString() : null,
      verified_by: isVerified ? (await getAdminUserId()) : null,
    })
    .eq('id', lawyerId)

  if (error) throw new Error(`Failed to update lawyer: ${error.message}`)
  await writeAudit(isVerified ? 'verify_lawyer' : 'revoke_lawyer', 'lawyers', lawyerId, {})
}

async function getAdminUserId(): Promise<string | null> {
  const { supabase } = await import('./supabaseClient')
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

// ---- Audit log ----

export async function getAuditLogs(limit = 100): Promise<AuditLogRow[]> {
  const { supabase } = await import('./supabaseClient')
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw new Error(`Failed to load audit logs: ${error.message}`)
  return (data || []) as AuditLogRow[]
}

async function writeAudit(
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>,
): Promise<void> {
  try {
    const { supabase } = await import('./supabaseClient')
    await supabase.from('audit_logs').insert({
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
    })
  } catch {
    // Audit failures must not block the admin action; the DB trigger-level
    // audit (if any) still applies.
  }
}
