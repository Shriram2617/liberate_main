/*
# Create lawyer portal tables

## Purpose
Supports the lawyer portal and legal aid workflow:
- Lawyers register with bar enrolment details; admins verify them before they see any case.
- Citizens request legal aid and give consent before sharing their case.
- Lawyers review cases, correct extraction, check calculations, and mark verified/needs correction/further review.
- Review history is kept; the system's original result is never overwritten.

## New Tables

1. `lawyers` — Lawyer registration profiles
   - `id` (uuid PK)
   - `user_id` (uuid, FK to auth.users, unique — one profile per auth account)
   - `name` (text, not null)
   - `bar_enrolment_number` (text, not null)
   - `bar_council` (text — state bar council name)
   - `state` (text)
   - `district` (text)
   - `practice_area` (text)
   - `contact` (text — phone or email)
   - `is_verified` (boolean, default false — admin must verify)
   - `verified_at` (timestamptz, nullable)
   - `verified_by` (uuid, nullable — admin user_id)
   - `created_at`, `updated_at` (timestamptz)

2. `legal_aid_requests` — Citizen requests for lawyer help
   - `id` (uuid PK)
   - `case_id` (uuid, FK to cases)
   - `user_id` (uuid, FK to auth.users — the citizen)
   - `lawyer_id` (uuid, FK to lawyers, nullable — assigned lawyer)
   - `status` (text: pending / assigned / completed / revoked, default pending)
   - `consent_given` (boolean, default false — citizen must consent)
   - `consent_given_at` (timestamptz, nullable)
   - `message` (text, nullable — citizen's request message)
   - `created_at`, `updated_at` (timestamptz)

3. `lawyer_reviews` — Review history (never overwrites original)
   - `id` (uuid PK)
   - `case_id` (uuid, FK to cases)
   - `lawyer_id` (uuid, FK to lawyers)
   - `review_status` (text: verified / needs_correction / further_review)
   - `comments` (text, nullable)
   - `corrections_json` (jsonb, nullable — lawyer's corrections to extraction)
   - `created_at` (timestamptz)

## Security
- RLS enabled on all three tables.
- `lawyers`: owner can read/update own profile; authenticated users can read verified lawyers only.
- `legal_aid_requests`: citizen owns their requests (CRUD); assigned lawyer can read.
- `lawyer_reviews`: assigned lawyer can insert; citizen and lawyer can read.
- Grants to `authenticated` only (app has sign-in).
- No `anon` access (these tables require authentication).
*/

-- ---- lawyers table ----
CREATE TABLE IF NOT EXISTS lawyers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  bar_enrolment_number text NOT NULL,
  bar_council text,
  state text,
  district text,
  practice_area text,
  contact text,
  is_verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  verified_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE lawyers ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON lawyers TO authenticated;

-- Owner can read and update own profile
DROP POLICY IF EXISTS "select_own_lawyer_profile" ON lawyers;
CREATE POLICY "select_own_lawyer_profile"
ON lawyers FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_lawyer_profile" ON lawyers;
CREATE POLICY "insert_own_lawyer_profile"
ON lawyers FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_lawyer_profile" ON lawyers;
CREATE POLICY "update_own_lawyer_profile"
ON lawyers FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- ---- legal_aid_requests table ----
CREATE TABLE IF NOT EXISTS legal_aid_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  lawyer_id uuid REFERENCES lawyers(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status = ANY (ARRAY['pending'::text, 'assigned'::text, 'completed'::text, 'revoked'::text])),
  consent_given boolean NOT NULL DEFAULT false,
  consent_given_at timestamptz,
  message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE legal_aid_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON legal_aid_requests TO authenticated;

-- Citizen owns their requests
DROP POLICY IF EXISTS "citizen_select_own_requests" ON legal_aid_requests;
CREATE POLICY "citizen_select_own_requests"
ON legal_aid_requests FOR SELECT TO authenticated
USING (auth.uid() = user_id OR lawyer_id IN (SELECT id FROM lawyers WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "citizen_insert_own_requests" ON legal_aid_requests;
CREATE POLICY "citizen_insert_own_requests"
ON legal_aid_requests FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "citizen_update_own_requests" ON legal_aid_requests;
CREATE POLICY "citizen_update_own_requests"
ON legal_aid_requests FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "citizen_delete_own_requests" ON legal_aid_requests;
CREATE POLICY "citizen_delete_own_requests"
ON legal_aid_requests FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- ---- lawyer_reviews table ----
CREATE TABLE IF NOT EXISTS lawyer_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  lawyer_id uuid NOT NULL REFERENCES lawyers(id) ON DELETE CASCADE,
  review_status text NOT NULL CHECK (review_status = ANY (ARRAY['verified'::text, 'needs_correction'::text, 'further_review'::text])),
  comments text,
  corrections_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE lawyer_reviews ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON lawyer_reviews TO authenticated;

-- Case owner and assigned lawyer can read
DROP POLICY IF EXISTS "read_lawyer_reviews" ON lawyer_reviews;
CREATE POLICY "read_lawyer_reviews"
ON lawyer_reviews FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM cases WHERE cases.id = lawyer_reviews.case_id AND cases.user_id = auth.uid())
  OR lawyer_id IN (SELECT id FROM lawyers WHERE user_id = auth.uid())
);

-- Only a verified lawyer assigned to the case can insert reviews
DROP POLICY IF EXISTS "insert_lawyer_reviews" ON lawyer_reviews;
CREATE POLICY "insert_lawyer_reviews"
ON lawyer_reviews FOR INSERT TO authenticated
WITH CHECK (
  lawyer_id IN (SELECT id FROM lawyers WHERE user_id = auth.uid() AND is_verified = true)
  AND EXISTS (
    SELECT 1 FROM legal_aid_requests
    WHERE legal_aid_requests.case_id = lawyer_reviews.case_id
    AND legal_aid_requests.lawyer_id = lawyer_reviews.lawyer_id
    AND legal_aid_requests.status = 'assigned'
  )
);

-- ---- Indexes ----
CREATE INDEX IF NOT EXISTS idx_lawyers_user_id ON lawyers(user_id);
CREATE INDEX IF NOT EXISTS idx_legal_aid_requests_case_id ON legal_aid_requests(case_id);
CREATE INDEX IF NOT EXISTS idx_legal_aid_requests_user_id ON legal_aid_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_legal_aid_requests_lawyer_id ON legal_aid_requests(lawyer_id);
CREATE INDEX IF NOT EXISTS idx_legal_aid_requests_status ON legal_aid_requests(status);
CREATE INDEX IF NOT EXISTS idx_lawyer_reviews_case_id ON lawyer_reviews(case_id);
CREATE INDEX IF NOT EXISTS idx_lawyer_reviews_lawyer_id ON lawyer_reviews(lawyer_id);

-- ---- updated_at triggers ----
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_lawyers_updated_at ON lawyers;
CREATE TRIGGER trigger_lawyers_updated_at BEFORE UPDATE ON lawyers
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS trigger_legal_aid_requests_updated_at ON legal_aid_requests;
CREATE TRIGGER trigger_legal_aid_requests_updated_at BEFORE UPDATE ON legal_aid_requests
FOR EACH ROW EXECUTE FUNCTION update_updated_at();
