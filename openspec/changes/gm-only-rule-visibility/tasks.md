## 1. Specification
- [x] 1.1 Write design, reader inventory and scenarios; validate before implementation.

## 2. Database boundary
- [x] 2.1 Add 20261122000002_gm_only_rule_visibility.sql: private version/flag tables, RLS and service-only atomic write wrappers.
- [x] 2.2 Add transactional SQL tests for role denial/access, version isolation and clone omission; leave execution to Manager.

## 3. Engine and import
- [x] 3.1 Add pure routing, role projections and flag splitting with tests; preserve legacy parsing and enforcement.
- [x] 3.2 Route private version writes and schema edits; load private generation context; sanitize proposal persistence.
- [x] 3.3 Route imported exception sources privately and filter member archives, with real-source tests.

## 4. Display and verification
- [x] 4.1 Wire server Rules and Consistency projections and badges; update architecture docs.
- [x] 4.2 Run OpenSpec validation, native/thread tests, typecheck and source-name scan; no build/database commands.
- [x] 4.3 Save evidence and done note with reader table, limitations and independent review pending.

## Model complexity and checkpoint
High security risk; dispatched Builder implementation complete, independent Codex B review remains next. Verification: native/thread tests and typecheck pass; SQL tests authored but deliberately unexecuted. Manager must apply the migration locally and run RLS tests/advisors before promotion. No build performed. Continue from these artifacts without regenerating them.

## 5. Review fixes round 1
- [x] 5.1 Restrict private inheritance to universe-owned stories; authorize all story creation paths; add migration and adversarial SQL/unit cases (F1).
- [x] 5.2 Omit archive documents referencing every known private source (F4).
- [x] 5.3 Require structural aggregate evidence, keep/report ambiguous entries, and preserve visibility/source metadata in dry runs (F5/F6, campaign-import-polish group 5).
- [x] 5.4 Preserve public/private canon separately and classify all combined-canon flags privately, including standard checks; preserve exported prompt construction (F3).
- [x] 5.5 Run scoped regressions, full tests, typecheck, real-source dry run and phrase checks, OpenSpec validation; hand back real failures and SQL commands.
- [x] 5.6 Manager applies new migration locally, runs SQL/RLS checks, and obtains independent review and green full-suite acceptance. Hosted promotion still requires owner approval. Done 2026-11-22: applied locally only, SQL and RLS checks pass, re-review 4 APPROVE (see `handoffs/history/done-notes-log.md`, "Manager close: gm-only-rule-visibility"). Hosted database untouched.

## 6. Review fixes round 2 (F1 remainder)
- [x] 6.1 Add migration 000004: protected creation stamp, limited pre-shipping backfill, reset on source change, atomic service/owner/viewer reads, stamped RLS helper; preserve transfer RPC.
- [x] 6.2 Extend SQL regressions for real unilateral/away/back transfers, creation provenance, tampering and repinning; unit-test single-call loaders, denied/absent equivalence and read errors.
- [x] 6.3 Document creation, transfer and unchanged chapter-private-flag semantics in design/spec/docs.
- [x] 6.4 Run scoped/full tests, typecheck and OpenSpec validation; save done note with actual results and Manager SQL commands.
- [x] 6.5 Manager applies migration 000004 locally, runs SQL/RLS checks, obtains independent re-review; hosted promotion requires owner approval. Done 2026-11-22: applied locally only, SQL and RLS checks pass, re-review 4 APPROVE (see `handoffs/history/done-notes-log.md`, "Manager close: gm-only-rule-visibility"). Hosted database untouched.

## 7. Review fixes round 3 (R2.1 import lifecycle)
- [x] 7.1 Specify and implement service-only atomic first-pin creation extension in migration 000005, replacing trigger function without editing 000004.
- [x] 7.2 Route both fresh/existing-empty imports through first-pin RPC; add importer/SQL regressions and update types/design/docs.
- [x] 7.3 Run scoped/full tests, typecheck and OpenSpec validation; append Round 3 evidence to existing done note.
- [x] 7.4 Manager applies migration 000005 locally, runs SQL/RLS checks and obtains independent re-review; no hosted promotion without owner approval. Done 2026-11-22: applied locally only, SQL and RLS checks pass, re-review 4 APPROVE (see `handoffs/history/done-notes-log.md`, "Manager close: gm-only-rule-visibility"). Hosted database untouched.

## 8. Review fixes round 4 (R3.1 lifetime first-pin eligibility)
- [x] 8.1 Add migration 000006: timestamp/backfill, immutable trigger provenance and never-previously-pinned predicates in RPC/trigger; preserve all prior flag rules and grants.
- [x] 8.2 Add SQL lifetime/timestamp tamper regressions, update only stories table row types, and correct design/spec/docs.
- [x] 8.3 Run scoped/full tests, typecheck and OpenSpec validation; append Round 4 evidence to existing done note.
- [x] 8.4 Manager applies migration 000006 locally, runs SQL/RLS checks and obtains independent re-review; hosted promotion requires owner approval. Done 2026-11-22: applied locally only, SQL and RLS checks pass, re-review 4 APPROVE (see `handoffs/history/done-notes-log.md`, "Manager close: gm-only-rule-visibility"). Hosted database untouched.
