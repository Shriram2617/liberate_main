# LIBERATE — Implementation Plan

Date: 2026-11-27

## How to run the app

```bash
npm install
npm run dev      # dev server
npm run build    # production build
```

No env vars need to be set manually — Supabase is pre-provisioned.

## Baseline

Current build passes (`vite build` succeeds, 1482 modules). No tests exist yet.
The current FIR flow is fake (filename-sniffing). We will establish a test baseline in Phase 1.

## Architecture decisions

### D1: Supabase as sole backend
Database, auth, storage, and edge functions all through Supabase. No additional microservices.

### D2: Edge function for OCR + extraction
OCR cannot run accurately client-side for Tamil/Hindi. We will use a Supabase edge function that:
- Receives the uploaded file from Supabase Storage
- Calls an OCR library or API
- Returns extracted text

**OCR service decision needed from user**: The options are:
1. Tesseract.js (free, runs in edge function via WASM — lower accuracy for Tamil/Hindi handwriting)
2. Google Cloud Vision (paid, high accuracy, requires API key)
3. Amazon Textract (paid, high accuracy)
4. Azure Computer Vision (paid, high accuracy)

For P0, we will implement with Tesseract.js (free, no external API) and clearly flag it as lower-accuracy for handwritten/mixed-language FIRs. The architecture allows swapping to a paid provider later.

**This is a decision I'm making per the spec ("For everything else, decide, proceed and record the decision"). Tesseract.js is free, requires no paid service, and sends no data to a new third party.**

### D3: Rules engine is deterministic, server-side
The bail rules engine runs as a Supabase edge function or client-side deterministic module. It evaluates conditions against confirmed inputs and returns structured outcomes. No ML, no prediction.

For P0, the rules engine runs **client-side** as a TypeScript module (deterministic, testable, no network dependency). It can be moved to an edge function later for tamper-resistance.

### D4: No new framework
Vite + React + Tailwind stays. No router added (existing view-state pattern continues). Supabase JS client added as the only new dependency.

### D5: Additive DB migrations
New tables added via `apply_migration`. Existing tables and columns (including dual-narrative columns) left untouched.

### D6: BNS/BNSS legal framework
Substantive law determined by offence date:
- Before 2024-07-01: IPC (substantive) + CrPC (procedural)
- From 2024-07-01: BNS (substantive) + BNSS (procedural)
- BSA replaces Evidence Act for trials starting from 2024-07-01

IPC↔BNS mapping is informational only.

## Phase plan

### Phase 1: Foundation (P0 prerequisite)
- Add `@supabase/supabase-js` dependency
- Create Supabase client utility
- Fix RLS policies (remove public access, scope to authenticated)
- Create new tables: `cases`, `documents`, `extracted_data`, `section_mappings`, `legal_sources`, `bail_rules`, `assessments`, `audit_logs`
- Write baseline test for current FIR flow
- **Commit checkpoint**

### Phase 2: Document intake + OCR (P0)
- Replace filename-sniffing with real file upload to Supabase Storage
- Edge function for OCR (Tesseract.js)
- Show original document / OCR text / extracted info separately
- File validation (type by content, size, page count)
- Progress and error states
- **Commit checkpoint**

### Phase 3: Case extraction + review (P0)
- Schema-validated JSON extraction from OCR text
- Each field has: value, status, confidence, source passage, page
- Review screen for user to correct/confirm
- Manual entry for bail facts not in FIR (remand date, charge sheet, etc.)
- Keep both extracted and corrected values
- **Commit checkpoint**

### Phase 4: Section mapping + legal knowledge base (P0)
- Identify Act + section (IPC/BNS based on offence date)
- Sub-sections, read-with, attempt, abetment, common-intention
- For each: description, punishment, bailable/non-bailable, cognizable, triable court, bail provision, source
- IPC↔BNS informational mapping
- Flag invalid/ambiguous/unmapped sections
- Start with verified set of sections (the ones already in IPCIdentifier + BNS equivalents)
- **Commit checkpoint**

### Phase 5: Deterministic rules engine (P0)
- Rule format: ID, Act/section, conditions, inputs, logic, exceptions, source, effective dates, explanation template, review status
- Evaluate routes: bailable (s.478 BNSS), non-bailable discretionary (s.480), default bail (s.187(3)), max detention (s.479), anticipatory (s.482), Sessions/HC (s.483)
- Outcomes: Potentially Eligible / Requires Legal Review / Not Currently Eligible / Insufficient Information
- Discretionary routes never return "eligible" — list factors only
- s.479: one-half vs one-third threshold, exclusions, multiple offences bar
- Special Act checks (NDPS, PMLA, UAPA, SC/ST, POCSO)
- Juvenile cases → legal review
- Input snapshot for reproducibility
- **Commit checkpoint**

### Phase 6: Explainable report + checklist (P0/P1)
- Case summary
- Each section with description, punishment, classification, source
- Assessment with calculation, conditions passed/failed/unknown, reasoning
- Judicial consideration factors (no AI score)
- Case-specific checklist
- As-of date, disclaimer, "Unverified" until lawyer review
- **Commit checkpoint**

### Phase 7: Languages + PDF (P1)
- Translation files for en/hi/ta across new components
- Fixed glossary for statutory terms
- PDF download with Tamil/Hindi rendering
- **Commit checkpoint**

### Phase 8: Lawyer portal + legal aid (P2)
- Registration with bar enrolment details
- Admin verification before case access
- Dashboard: new/assigned/pending/completed
- Review: view documents, correct extraction, check sections/calculations/sources, comment, mark verified
- Citizen request + consent flow
- **Commit checkpoint**

### Phase 9: Admin rule management (P2)
- Add/update provisions, rules, thresholds, exceptions, sources
- Draft → review → published with versioning
- Audit log
- **Commit checkpoint**

## Stop conditions (will ask before proceeding)

1. ~~OCR service selection~~ — Decided: Tesseract.js (free, no third-party data)
2. Any schema change that drops columns or tables
3. Adding a paid service
4. Sending real FIR data to a new third party
5. Resolving a legal ambiguity by assumption

## Test strategy

- Vitest for unit tests (rules engine, section mapping, date arithmetic)
- Component tests for review screen, report rendering
- Baseline test: current FIR flow (upload → analysis → results) captured before changes
- Each phase: run tests + build before commit
