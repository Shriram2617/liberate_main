/*
# Admin rule management: admins table + admin-gated policies

1. New Tables
- `admins`
  - `user_id` (uuid, primary key, references auth.users, defaults to the signed-in user)
  - `created_at` (timestamptz)
  Purpose: allowlist of platform administrators. Rows are added by the project owner
  directly in the Supabase dashboard (SQL editor) - there is deliberately NO insert
  policy, so users cannot make themselves admins.

2. New Functions
- `is_admin()` - SECURITY DEFINER function returning true if the current user's id
  exists in `admins`. Used by RLS policies below. Execute revoked from PUBLIC/anon,
  granted to authenticated only. Search path pinned.

3. Changed tables (policies only, no schema changes)
- `bail_rules`:
  - authenticated users can SELECT rules whose review_status is 'published' (public registry)
  - admins get full SELECT/INSERT/UPDATE
  - published rules are IMMUTABLE: the admin UPDATE policy uses
    `review_status <> 'published'` on the existing row, so a published version can
    never be edited. Publishing is the last allowed change (the row being updated
    is still draft/in_review at that moment).
  - no DELETE policy for anyone: rule history is kept (versioning requirement).
- `legal_sources`:
  - authenticated users can SELECT all (needed so any case can cite a source)
  - admins get INSERT/UPDATE/DELETE (curate the knowledge base)
- `lawyers`:
  - admins get SELECT (see all registrations) and UPDATE (verify / revoke verification)
  - existing owner-only policies unchanged
- `audit_logs`:
  - admins get SELECT (inspect the audit trail)
  - existing owner-only policies unchanged

4. Security
- RLS remains enabled on all tables; every new policy scoped to authenticated.
- `is_admin()` is the single authorization primitive; no client-visible role flags.
- Grants: SELECT/INSERT/UPDATE on bail_rules and legal_sources to authenticated
  (RLS restricts rows); SELECT on lawyers/audit_logs already granted earlier via
  their own policies' tables - explicit grants re-asserted here.

5. Notes
- Admin bootstrap: run `INSERT INTO admins (user_id) VALUES ('<uuid>');` in the
  Supabase dashboard for each administrator. This is manual by design.
- The client rules engine keeps its own code-defined rules; `bail_rules` is the
  governed registry the admin portal manages. Wiring the engine to read from this
  registry is recorded as future work, not silently assumed.
*/

CREATE TABLE IF NOT EXISTS admins (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admins ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON admins TO authenticated;

DROP POLICY IF EXISTS "admins can read own admin row" ON admins;
CREATE POLICY "admins can read own admin row"
ON admins FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- is_admin(): SECURITY DEFINER so it can read admins regardless of RLS.
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM admins WHERE admins.user_id = auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;

-- ---- bail_rules ----
GRANT SELECT, INSERT, UPDATE ON bail_rules TO authenticated;

DROP POLICY IF EXISTS "published rules readable by authenticated" ON bail_rules;
CREATE POLICY "published rules readable by authenticated"
ON bail_rules FOR SELECT
TO authenticated
USING (review_status = 'published');

DROP POLICY IF EXISTS "admins full select bail_rules" ON bail_rules;
CREATE POLICY "admins full select bail_rules"
ON bail_rules FOR SELECT
TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS "admins insert bail_rules" ON bail_rules;
CREATE POLICY "admins insert bail_rules"
ON bail_rules FOR INSERT
TO authenticated
WITH CHECK (is_admin());

-- Published rows are immutable: the row being changed must not already be published.
DROP POLICY IF EXISTS "admins update unpublished bail_rules" ON bail_rules;
CREATE POLICY "admins update unpublished bail_rules"
ON bail_rules FOR UPDATE
TO authenticated
USING (is_admin() AND review_status <> 'published')
WITH CHECK (is_admin());

-- ---- legal_sources ----
GRANT SELECT, INSERT, UPDATE, DELETE ON legal_sources TO authenticated;

DROP POLICY IF EXISTS "legal_sources readable by authenticated" ON legal_sources;
CREATE POLICY "legal_sources readable by authenticated"
ON legal_sources FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "admins insert legal_sources" ON legal_sources;
CREATE POLICY "admins insert legal_sources"
ON legal_sources FOR INSERT
TO authenticated
WITH CHECK (is_admin());

DROP POLICY IF EXISTS "admins update legal_sources" ON legal_sources;
CREATE POLICY "admins update legal_sources"
ON legal_sources FOR UPDATE
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

DROP POLICY IF EXISTS "admins delete legal_sources" ON legal_sources;
CREATE POLICY "admins delete legal_sources"
ON legal_sources FOR DELETE
TO authenticated
USING (is_admin());

-- ---- lawyers (verification by admin) ----
GRANT SELECT, UPDATE ON lawyers TO authenticated;

DROP POLICY IF EXISTS "admins select all lawyers" ON lawyers;
CREATE POLICY "admins select all lawyers"
ON lawyers FOR SELECT
TO authenticated
USING (is_admin());

DROP POLICY IF EXISTS "admins verify lawyers" ON lawyers;
CREATE POLICY "admins verify lawyers"
ON lawyers FOR UPDATE
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

-- ---- audit_logs (admin can inspect trail) ----
DROP POLICY IF EXISTS "admins select all audit_logs" ON audit_logs;
CREATE POLICY "admins select all audit_logs"
ON audit_logs FOR SELECT
TO authenticated
USING (is_admin());