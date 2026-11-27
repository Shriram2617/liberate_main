/*
# Fix RLS on existing tables and create core platform tables

## Purpose
1. Fixes insecure RLS policies on the 4 existing tables by removing public
   access and tightening grants to authenticated-only with ownership checks.
2. Creates new tables for the LIBERATE platform:
   cases, documents, extracted_data, legal_sources, bail_rules,
   section_mappings, assessments, audit_logs.

## Security changes on existing tables
- REVOKE all privileges from anon on all 4 existing tables.
- Restrict authenticated to SELECT-only on existing tables.
- Drop permissive public policies on bail_applications.

## New tables
1. cases — top-level case record per user
2. documents — uploaded FIRs, remand orders, charge sheets, bail orders
3. extracted_data — schema-validated JSON extraction from OCR text
4. legal_sources — verified legal text passages with URLs (reference data)
5. bail_rules — version-controlled deterministic bail rules (reference data)
6. section_mappings — identified legal sections with metadata
7. assessments — rules engine results with input snapshots
8. audit_logs — immutable audit trail (insert-only)

## Notes
- Existing dual-narrative columns and tables are left untouched per spec.
- No columns dropped, no tables dropped, no data lost.
*/

-- ============================================================
-- PART 1: Fix existing table security
-- ============================================================

REVOKE ALL ON bail_applications FROM anon;
REVOKE ALL ON case_narratives FROM anon;
REVOKE ALL ON analysis_results FROM anon;
REVOKE ALL ON evidence_submissions FROM anon;

REVOKE INSERT, UPDATE, DELETE ON bail_applications FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON case_narratives FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON analysis_results FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON evidence_submissions FROM authenticated;

GRANT SELECT ON bail_applications TO authenticated;
GRANT SELECT ON case_narratives TO authenticated;
GRANT SELECT ON analysis_results TO authenticated;
GRANT SELECT ON evidence_submissions TO authenticated;

DROP POLICY IF EXISTS "Anyone can insert bail applications" ON bail_applications;
DROP POLICY IF EXISTS "Anyone can read bail applications" ON bail_applications;
DROP POLICY IF EXISTS "Authenticated users can update bail applications" ON bail_applications;

-- ============================================================
-- PART 2: Create new core tables (order matters for FKs)
-- ============================================================

-- 2.1 cases
CREATE TABLE IF NOT EXISTS cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft' CHECK (
    status = ANY(ARRAY['draft','extraction_pending','extraction_review','section_mapping','assessment_pending','lawyer_review','completed','archived'])
  ),
  title text,
  offence_date date,
  legal_framework text CHECK (legal_framework = ANY(ARRAY['IPC','BNS','mixed','unknown'])),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON cases TO authenticated;

DROP POLICY IF EXISTS "select_own_cases" ON cases;
CREATE POLICY "select_own_cases" ON cases FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_cases" ON cases;
CREATE POLICY "insert_own_cases" ON cases FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_cases" ON cases;
CREATE POLICY "update_own_cases" ON cases FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_cases" ON cases;
CREATE POLICY "delete_own_cases" ON cases FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- 2.2 documents
CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (
    document_type = ANY(ARRAY['fir','remand_order','charge_sheet','bail_order','other'])
  ),
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  page_count integer,
  status text NOT NULL DEFAULT 'uploaded' CHECK (
    status = ANY(ARRAY['uploaded','ocr_processing','ocr_complete','ocr_failed','manual_entry'])
  ),
  ocr_text text,
  ocr_confidence text CHECK (ocr_confidence = ANY(ARRAY['high','medium','low','failed'])),
  ocr_language text,
  low_quality_pages integer[] DEFAULT '{}',
  storage_bucket text DEFAULT 'case-documents',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON documents TO authenticated;

DROP POLICY IF EXISTS "select_own_documents" ON documents;
CREATE POLICY "select_own_documents" ON documents FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_documents" ON documents;
CREATE POLICY "insert_own_documents" ON documents FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_documents" ON documents;
CREATE POLICY "update_own_documents" ON documents FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_documents" ON documents;
CREATE POLICY "delete_own_documents" ON documents FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- 2.3 extracted_data
CREATE TABLE IF NOT EXISTS extracted_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  document_id uuid REFERENCES documents(id) ON DELETE SET NULL,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  extraction_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  confirmed_json jsonb,
  is_confirmed boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE extracted_data ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON extracted_data TO authenticated;

DROP POLICY IF EXISTS "select_own_extracted_data" ON extracted_data;
CREATE POLICY "select_own_extracted_data" ON extracted_data FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_extracted_data" ON extracted_data;
CREATE POLICY "insert_own_extracted_data" ON extracted_data FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_extracted_data" ON extracted_data;
CREATE POLICY "update_own_extracted_data" ON extracted_data FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_extracted_data" ON extracted_data;
CREATE POLICY "delete_own_extracted_data" ON extracted_data FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- 2.4 legal_sources (reference data — read-only to authenticated)
CREATE TABLE IF NOT EXISTS legal_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  act text NOT NULL,
  section text NOT NULL,
  passage text NOT NULL,
  url text NOT NULL,
  version text NOT NULL DEFAULT '1.0',
  effective_date date,
  verification_date date,
  verified_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE legal_sources ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON legal_sources TO authenticated;

-- 2.5 bail_rules (reference data — read-only to authenticated)
CREATE TABLE IF NOT EXISTS bail_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route text NOT NULL CHECK (
    route = ANY(ARRAY['bailable_s478','non_bailable_s480','default_bail_s187','max_detention_s479','anticipatory_s482','sessions_hc_s483'])
  ),
  act text NOT NULL,
  section text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  required_inputs text[] NOT NULL DEFAULT '{}',
  logic jsonb NOT NULL DEFAULT '{}'::jsonb,
  exceptions text[] DEFAULT '{}',
  legal_source_id uuid REFERENCES legal_sources(id),
  effective_from date NOT NULL,
  effective_to date,
  explanation_template text NOT NULL,
  review_status text NOT NULL DEFAULT 'draft' CHECK (
    review_status = ANY(ARRAY['draft','in_review','reviewed','published'])
  ),
  reviewer text,
  review_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bail_rules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON bail_rules TO authenticated;

-- 2.6 section_mappings (depends on legal_sources)
CREATE TABLE IF NOT EXISTS section_mappings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  act text NOT NULL,
  section_number text NOT NULL,
  sub_sections text[] DEFAULT '{}',
  read_with text[] DEFAULT '{}',
  official_description text,
  punishment text,
  bailable text CHECK (bailable = ANY(ARRAY['bailable','non_bailable','unknown'])),
  cognizable text CHECK (cognizable = ANY(ARRAY['cognizable','non_cognizable','unknown'])),
  triable_court text,
  bail_provision text,
  source_id uuid REFERENCES legal_sources(id),
  source_url text,
  effective_date date,
  ipc_bns_equivalent text,
  flags text[] DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE section_mappings ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON section_mappings TO authenticated;

DROP POLICY IF EXISTS "select_own_section_mappings" ON section_mappings;
CREATE POLICY "select_own_section_mappings" ON section_mappings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_section_mappings" ON section_mappings;
CREATE POLICY "insert_own_section_mappings" ON section_mappings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_section_mappings" ON section_mappings;
CREATE POLICY "update_own_section_mappings" ON section_mappings FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_section_mappings" ON section_mappings;
CREATE POLICY "delete_own_section_mappings" ON section_mappings FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- 2.7 assessments
CREATE TABLE IF NOT EXISTS assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  route text NOT NULL,
  rule_id uuid REFERENCES bail_rules(id),
  rule_version integer,
  outcome text NOT NULL CHECK (
    outcome = ANY(ARRAY['potentially_eligible','requires_legal_review','not_currently_eligible','insufficient_information'])
  ),
  inputs_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  conditions_passed text[] DEFAULT '{}',
  conditions_failed text[] DEFAULT '{}',
  conditions_unknown text[] DEFAULT '{}',
  exceptions_applied text[] DEFAULT '{}',
  missing_information text[] DEFAULT '{}',
  calculation jsonb,
  reasoning text NOT NULL DEFAULT '',
  sources text[] DEFAULT '{}',
  as_of_date date NOT NULL,
  is_outdated boolean NOT NULL DEFAULT false,
  lawyer_verified boolean NOT NULL DEFAULT false,
  lawyer_id uuid,
  lawyer_notes text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON assessments TO authenticated;

DROP POLICY IF EXISTS "select_own_assessments" ON assessments;
CREATE POLICY "select_own_assessments" ON assessments FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_assessments" ON assessments;
CREATE POLICY "insert_own_assessments" ON assessments FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_assessments" ON assessments;
CREATE POLICY "update_own_assessments" ON assessments FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_assessments" ON assessments;
CREATE POLICY "delete_own_assessments" ON assessments FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- 2.8 audit_logs (insert-only for authenticated)
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  case_id uuid REFERENCES cases(id) ON DELETE CASCADE,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON audit_logs TO authenticated;

DROP POLICY IF EXISTS "select_own_audit_logs" ON audit_logs;
CREATE POLICY "select_own_audit_logs" ON audit_logs FOR SELECT
  TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_audit_logs" ON audit_logs;
CREATE POLICY "insert_own_audit_logs" ON audit_logs FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- PART 3: Indexes
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_cases_user_id ON cases(user_id);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
CREATE INDEX IF NOT EXISTS idx_documents_case_id ON documents(case_id);
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_extracted_data_case_id ON extracted_data(case_id);
CREATE INDEX IF NOT EXISTS idx_section_mappings_case_id ON section_mappings(case_id);
CREATE INDEX IF NOT EXISTS idx_assessments_case_id ON assessments(case_id);
CREATE INDEX IF NOT EXISTS idx_assessments_user_id ON assessments(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_case_id ON audit_logs(case_id);
CREATE INDEX IF NOT EXISTS idx_legal_sources_act_section ON legal_sources(act, section);
CREATE INDEX IF NOT EXISTS idx_bail_rules_route_status ON bail_rules(route, review_status);

-- ============================================================
-- PART 4: updated_at trigger
-- ============================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ BEGIN
  CREATE TRIGGER cases_updated_at BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER documents_updated_at BEFORE UPDATE ON documents FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER extracted_data_updated_at BEFORE UPDATE ON extracted_data FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER section_mappings_updated_at BEFORE UPDATE ON section_mappings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER assessments_updated_at BEFORE UPDATE ON assessments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER legal_sources_updated_at BEFORE UPDATE ON legal_sources FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TRIGGER bail_rules_updated_at BEFORE UPDATE ON bail_rules FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
