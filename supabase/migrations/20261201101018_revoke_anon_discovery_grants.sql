/*
# Revoke anon discovery grants on app tables

1. Changes
- Revoke SELECT (and any other lingering privileges) on all application tables
  from the `anon` role. The app requires sign-in for every feature; anon-key
  visitors must not be able to even discover these tables in the GraphQL schema.
- No RLS or policy changes: row-level security already restricts every table.
  These are privilege-revocation statements only, and are fully reversible by
  re-granting.

2. Tables affected
admins, analysis_results, assessments, audit_logs, bail_applications, bail_rules,
case_narratives, cases, documents, evidence_submissions, extracted_data,
lawyer_reviews, lawyers, legal_aid_requests, legal_sources, section_mappings

3. Notes
- `authenticated` grants are untouched: signed-in flows continue to work.
- The `is_admin()` SECURITY DEFINER function is intentionally executable by
  authenticated users - it returns a single boolean used for the admin portal
  access check and reveals no data.
*/

REVOKE SELECT ON TABLE admins FROM anon;
REVOKE SELECT ON TABLE analysis_results FROM anon;
REVOKE SELECT ON TABLE assessments FROM anon;
REVOKE SELECT ON TABLE audit_logs FROM anon;
REVOKE SELECT ON TABLE bail_applications FROM anon;
REVOKE SELECT ON TABLE bail_rules FROM anon;
REVOKE SELECT ON TABLE case_narratives FROM anon;
REVOKE SELECT ON TABLE cases FROM anon;
REVOKE SELECT ON TABLE documents FROM anon;
REVOKE SELECT ON TABLE evidence_submissions FROM anon;
REVOKE SELECT ON TABLE extracted_data FROM anon;
REVOKE SELECT ON TABLE lawyer_reviews FROM anon;
REVOKE SELECT ON TABLE lawyers FROM anon;
REVOKE SELECT ON TABLE legal_aid_requests FROM anon;
REVOKE SELECT ON TABLE legal_sources FROM anon;
REVOKE SELECT ON TABLE section_mappings FROM anon;