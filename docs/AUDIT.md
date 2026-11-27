# LIBERATE — Codebase Audit

Date: 2026-11-27

## 1. Stack

- Vite 5 + React 18 + TypeScript (strict) + Tailwind 3
- lucide-react for icons
- No router (single `App.tsx` with `currentView` state)
- No backend integration in code — all data lives in `localStorage`
- Supabase project is provisioned (4 tables exist with RLS) but **no frontend code uses it**
- No test framework, no CI, no git

## 2. Component inventory

| File | Purpose | State |
|------|---------|-------|
| `App.tsx` | View router (home / prisoner / lawyer / judge / lawyer-dashboard) | Works. No backend. |
| `Header.tsx` | Nav bar + language selector (en/hi/ta) | Works. |
| `Hero.tsx` | Landing hero with 3-step process | Works. |
| `Portals.tsx` | Three portal cards | Works. |
| `IPCIdentifier.tsx` | Searchable IPC section database (hardcoded, ~60 sections) | Works but IPC-only, no BNS/BNSS, no sources. |
| `BailProcess.tsx` | Static 6-step process infographic | Works (static content). |
| `Chatbot.tsx` | Rule-based FAQ chat (keyword matching) | Works (canned responses). |
| `Footer.tsx` | Footer | Works. |
| `PrisonerPortal.tsx` | FIR upload → fake "analysis" → bail score → lawyer submit | **Core file. Uses filename-sniffing to pick sections. No OCR. localStorage only.** |
| `LawyerPortal.tsx` | Lawyer list + login modal (hardcoded creds) + application viewer | Works but hardcoded credentials, no real auth. |
| `LawyerDashboard.tsx` | Post-login lawyer view of submitted applications | Works. localStorage. |
| `JudgePortal.tsx` | Static judge directory | Works (static). |
| `Login.tsx` | Standalone login (unused — LawyerPortal has its own) | Dead code — not imported anywhere except itself. |
| `BailTimeline.tsx` | Horizontal + vertical timeline from localStorage | Works. |

## 3. Database (Supabase)

### Existing tables (all RLS-enabled, all empty)

| Table | Purpose | Issues |
|-------|---------|--------|
| `bail_applications` | Stores case + bail score | `bail_score`/`risk_score` columns assume a prediction model. Public INSERT/SELECT policies (anyone can write/read). `accused_narrative_id` column — dual narrative. |
| `case_narratives` | Stores FIR + accused narratives | `narrative_type` check allows `'accused'` — dual narrative. |
| `analysis_results` | Stores FIR/accused/comparative analysis | `accused_analysis`/`comparative_analysis` columns — dual narrative. |
| `evidence_submissions` | Stores user-uploaded evidence | Has integrity/support scores that imply AI judgment. |

### Migrations applied
1. `20260119083447_create_dual_narrative_system.sql` — creates `case_narratives`, `evidence_submissions`, `analysis_results`
2. `20260226042735_create_bail_applications_table.sql` — creates `bail_applications`

### Security findings (from advisor)
- All 4 tables have `anon` SELECT/INSERT/UPDATE/DELETE grants → exposed to unauthenticated users
- `bail_applications` has `public` INSERT/SELECT/UPDATE policies (anyone can read/write all rows)
- No ownership check on `bail_applications` for `anon` role
- All tables discoverable via GraphQL schema to anon + authenticated

### Dual Narrative code (per spec: leave untouched, report it)
The following **exist in the database** and must not be deleted:
- `case_narratives.narrative_type` check constraint includes `'accused'`
- `bail_applications.accused_narrative_id` FK column
- `analysis_results.accused_analysis` + `comparative_analysis` JSONB columns
- `evidence_submissions` table (accused-side evidence)

**The frontend dual-narrative feature was already reverted** (PrisonerPortal no longer has the "explain your side" step). The DB columns remain and will be left untouched per the non-negotiable rule.

## 4. FIR flow (current baseline)

1. User uploads a file (any type accepted by input)
2. `analyzeFIR()` inspects `file.name.toLowerCase()` to pick one of 4 hardcoded FIR profiles (Kilpauk / Tirunelveli / Adyar / Mettur)
3. Sections, FIR number, police station, bail score, risk score are all hardcoded per profile
4. No OCR, no text extraction, no content analysis
5. Results show bail/risk score bars, section cards, recommendation
6. If bailable + score ≥ 75: show bail form (static text) + lawyer dropdown + submit
7. Submit writes to `localStorage('bailSubmissions')` — not to Supabase

**This is fake analysis. It must be replaced with a real pipeline.**

## 5. What works (keep)

- Visual identity, Tailwind theme, red/gray color system
- Language switching (en/hi/ta) across all components
- Navigation structure (home → portals)
- IPC section database in `IPCIdentifier` (good starting point, needs BNS + sources)
- Bail timeline component
- Lawyer portal structure (needs real auth + Supabase)
- Chatbot (canned but functional)

## 6. What needs fixing

| Area | Problem | Priority |
|------|---------|----------|
| FIR analysis | Filename-sniffing, no OCR, hardcoded scores | P0 |
| Section mapping | IPC only, no BNS/BNSS, no date-based framework selection | P0 |
| Bail logic | Random/fixed "bail score" — no rules engine | P0 |
| Data persistence | localStorage only — no Supabase integration | P0 |
| Auth | Hardcoded credentials, no real auth | P0 |
| Security | Public RLS policies on all tables | P0 |
| Report | Static text, no explainable report, no PDF | P1 |
| OCR | None | P0 |
| Legal sources | None stored | P1 |
| Checklist | None | P1 |
| Lawyer verification | None | P2 |
| Admin rule management | None | P2 |

## 7. Risks

- **Legal accuracy**: Any rules engine must be verified against official text. We will encode only what can be sourced, and mark everything else "Requires Legal Review."
- **OCR for Tamil/Hindi**: Requires an OCR service. No free, accurate multi-language OCR runs client-side. This needs a decision (see PLAN.md).
- **BNS/BNSS transition**: Offence date determines substantive law (IPC before 2024-07-01, BNS after). Must be handled explicitly.
- **Existing DB schema**: Has dual-narrative columns we cannot remove (per spec). New tables will be additive.
- **No tests exist**: We need to establish a test baseline before changing the FIR flow.

## 8. External services needed

| Service | Purpose | Env vars | Cost |
|---------|---------|----------|------|
| Supabase | Database, auth, storage, edge functions | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (already provisioned) | Free tier |
| OCR service | Tamil/Hindi/English OCR for scanned FIRs | TBD — needs user decision | See PLAN.md |

No other paid services are required for P0.
