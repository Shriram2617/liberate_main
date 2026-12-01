# Project memory

## Product intent & audience

- Web app that processes FIR (First Information Report) documents — likely for legal professionals, legal-aid orgs, or law enforcement in South Asian jurisdictions where FIRs are standard.
- Users can upload documents (PDF/image); the app extracts text via OCR for further processing or analysis.
- Scope appears to extend beyond OCR (implied downstream use of extracted FIR text), but specifics not yet surfaced.

## Brand personality & voice

- Not yet inferred from current context.

## Visual design & UX direction

- Framework: Vite + React.
- No specific visual direction inferred yet; app must at minimum render and function correctly in dev preview (current focus).

## Decisions, constraints & rationale

- tesseract.js (OCR, CommonJS) must be pre-bundled by Vite dev server — excluding it from `optimizeDeps` breaks its default export in the browser and causes the entire dev preview to fail with a script error before render.
- PDF worker remains excluded from Vite pre-bundling (intentional; do not change).
- Production build was unaffected by the dev-only OCR loading bug.
- Test suite: 153 tests must continue passing after changes.
- After Vite config changes, dev server re-bundles dependencies once; first reload may take a few seconds (not a failure).

## Open questions & assumptions

- Full product purpose beyond FIR text extraction is unconfirmed.
- Target users and primary workflows need clarification.
- Whether extracted text is analyzed, summarized, categorized, or stored — unknown.
- Deployment target and environment constraints not yet established.