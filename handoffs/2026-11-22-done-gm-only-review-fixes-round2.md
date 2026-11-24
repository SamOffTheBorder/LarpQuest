# Done note: GM-only rule visibility review fixes round 2

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gm-only-review-fixes-round2.md`

## Result
Done: scoped implementation and app checks are complete; SQL execution and independent review remain Manager steps, with no promotion performed.

## What was done

### Root causes and fixes
- **R1.1:** The service loader saved ownership/pin information from earlier statements, then fetched private content separately. A transfer or version change between those reads could leave a stale authorization. Migration `20261122000004_private_universe_inheritance.sql` adds single-statement security-definer private read functions with fixed `search_path = public, pg_temp`. Story reads join the current story pin, inheritance stamp, current universe owner and private payload in one SELECT/snapshot. Expected universe/version arguments also reject an outdated engine pin. Schema-edit reads join the verified universe owner and payload in one statement. The TypeScript loaders perform one RPC call per load with no JavaScript ownership comparison; read errors propagate and denied reads return null.
- **R1.2:** Current owner equality alone let an attacker transfer their story to an existing member who owned the universe, become GM and gain source access. `stories.inherits_private_universe boolean not null default false` now records creation provenance. `create_story` sets it only when `p_owner_id` owns `p_universe_id`, preserving the existing signature and restricted execution. Both the RLS helper's story branch and protected story reads require the stamp AND current owner equality. An outsider-created story transferred to the source owner remains false; a stamped story transferred away loses inheritance and recovers it on return. `transfer_story_ownership` is untouched.
- **Column protection:** Chose an invoker INSERT/UPDATE trigger because the existing owner UPDATE policy and table-level client grants permit whole-row updates; revoking a column privilege would not override a table grant. The trigger checks the actual SQL execution role, permitting stamp changes only for `service_role` or the owner of `create_story`, and rejecting other changes. Any `universe_id` change forces false in that same statement, including privileged changes. A version-only upgrade preserves the stamp. The limited migration backfill sets true only for existing stories currently owned by their universe owner, with the required comment that GM-only content has not shipped.
- **Rules viewer:** Replaced the service preflight plus session read with one authenticated `load_private_universe_for_viewer` RPC. Its single SELECT requires this story's inheritance, current pin and current owner/GM viewer membership. A different entitled story cannot authorize the Rules page. This member-call exception is explicit in the spec; engine and schema-owner read RPCs are service-only. No new table or table RLS policy was added.
- **History behavior:** Design/spec/docs explain both transfer directions, creation provenance, repinning and the unchanged `chapter_private_flags` policy: current story owner and GMs retain historical detail access after transfers. No historical private content is backfilled.

### Files changed in this round
- `supabase/migrations/20261122000004_private_universe_inheritance.sql` (new).
- `supabase/tests/gm_only_rule_visibility.sql` (real transfer RPC attacks, away/back recovery, public-source creation stamp, client insert/update tampering, exact pins, repinning reset, owner/viewer/service boundaries, grants and historical private flag access).
- `apps/web/src/lib/engine/private-universe.ts` and `private-universe.test.ts` (single-call engine/schema/viewer loads and seven unit regressions).
- `apps/web/src/lib/engine/turns.test.ts` and `universes.test.ts` (adapt existing database fakes to protected RPC builders).
- `apps/web/src/lib/supabase/database.types.ts` (story stamp, composite story-returning RPCs and three read RPCs, by hand).
- `openspec/changes/gm-only-rule-visibility/design.md`, `specs/gm-only-rule-visibility/spec.md`, `tasks.md`.
- `docs/docs/architecture/validation-gatekeeping.md`.
- `handoffs/STATUS.md` (claim returned, retained for Manager close), this done note, `handoffs/history/done-notes-log.md` and the check logs below.

Worked on existing non-production branch `docs/interview-showcase`; preserved other jobs' pre-existing changes. No applied migration or excluded implementation was edited.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Scoped engine/import tests from round 1 | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 260 passed (260)`; `handoffs/logs/2026-11-22-gm-round2-scoped-final.log`. |
| Full suite as observed | PASS, exit 0 | `Test Files 123 passed (123)`; `Tests 1287 passed (1287)`; `handoffs/logs/2026-11-22-gm-round2-full.log`. No excluded bake-off test repair attempted. |
| `npm run typecheck` | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`, no diagnostics; `handoffs/logs/2026-11-22-gm-round2-typecheck.log`. |
| `npx --no-install openspec validate gm-only-rule-visibility` | PASS, exit 0 | `Change 'gm-only-rule-visibility' is valid`; `handoffs/logs/2026-11-22-gm-round2-spec.log`. |
| Single-call loader regressions | PASS within scoped run | Engine, schema owner and session viewer mocks assert exact RPC name/arguments/call count and expose no table-query API. Changed ownership/pin denial comes from the protected fetch result. Denied/absent rows are null; all three read errors propagate; malformed payloads fail schema parsing. |
| SQL acceptance cases, migration application and RLS coverage | SKIPPED, authored for Manager | No database commands permitted by this handoff. SQL fixture uses the real authenticated `transfer_story_ownership`, not direct ownership UPDATE, for the attack and both legitimate transfer directions. |
| Independent review | PENDING | Builder has not approved or reviewed its own code. |
| Builds, hosted/live writes, paid calls, network, commits | SKIPPED | Prohibited or outside scope. No deletes or database reset. |

Commands actually run from `apps/web` (all final checks exit 0):

```powershell
npx --no-install vitest run --configLoader native --pool threads src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts src/lib/engine/rule-visibility.test.ts src/lib/import/
npm test -- --configLoader native --pool threads
npm run typecheck
```

OpenSpec validation ran from the repository root.

## Failed or skipped

The first scoped run failed, exit 1: `Test Files 1 failed | 21 passed (22)`; `Tests 1 failed | 259 passed (260)`. Real error: `TypeError: (intermediate value)(intermediate value)(intermediate value).maybeSingle is not a function` at `private-universe.ts:14`, called by the private-version schema-edit test in `universes.test.ts:444`. Root cause was the old async RPC fake returning a plain promise rather than the new Supabase query builder. Updated that fake to support the owner-protected RPC; the final scoped and full runs pass. Initial evidence retained in `handoffs/logs/2026-11-22-gm-round2-scoped.log`.

Some exploratory reads failed because PowerShell does not accept shell brace path expansion, a guessed spec path did not exist, and a literal wildcard argument to `rg` was invalid. Retried with explicit/existing paths. A test-file replacement patch was rejected before application and was then written successfully; no file was deleted. These are not passing application checks.

SQL was deliberately not executed: no Docker or Supabase commands are permitted here. In particular, the backfill, trigger, function grants and real transfer/RLS regressions still need runtime validation by the Manager. No build, provider call, real import, independent review, commit or promotion was performed.

Manager commands, **not executed here**, from repository root against the local stack only:

```powershell
npx --no-install supabase migration up --local
Get-Content -Raw supabase/tests/gm_only_rule_visibility.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/rls_coverage.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Apply only the new migration; keep applied 000002/000003 intact and never reset. Expected regression-test notice: `gm_only_rule_visibility.sql: all assertions passed`; this is an expected result, not observed output. Hosted promotion still requires owner approval.

## Questions for the owner

None for this scope. The binding Manager decisions were sufficient; existing hosted promotion and unrelated decisions remain unchanged.

## Review

**Reviewer:** Pending independent reviewer, a different author/model.
- Manager should obtain Re-review 2 for R1.1/R1.2 after executing local migration/SQL/RLS checks. No self-approval given.

## Next

Manager applies migration 000004 locally, runs the SQL/RLS checks above, dispatches independent re-review, and closes the retained claim if accepted. Task 6.5 and final database/review acceptance remain open; no gate was cleared.

## Round 3: R2.1 import first-pin integration

**By:** Codex, Builder (GPT-6) **Date:** 2026-11-22 **Brief:** Manager's Round 3 instruction in this session; finding R2.1 in Re-review 2 of `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`.

**Result:** Done: scoped implementation and all observed app checks pass. Migration/SQL execution and independent re-review remain Manager steps. R1.1/R1.2 approval is the reviewer's prior finding, not a new Builder approval.

### Root cause and implementation

R2.1 arose because campaign import creates or accepts an empty story before creating its universe. create_story therefore stamps false; the old importer pin UPDATE then changes universe_id, causing migration 000004's trigger to force false again. Private content was stored but omitted by story readers.

The Manager explicitly extended creation to a protected first pin. New migration `supabase/migrations/20261122000005_first_universe_pin.sql` adds `pin_first_universe_for_story(p_story_id, p_owner_id, p_universe_id, p_version)`, service-role-only, security definer, fixed `search_path = public, pg_temp`. A single guarded UPDATE writes the pin and true stamp together only when the story currently has no universe and no chapters, its owner matches the supplied owner, that owner owns the universe, and the requested version exists. No qualifying row raises `first_universe_pin_refused` with SQLSTATE `23514` (check_violation), changing nothing. The RPC returns the pinned story composite.

The same migration replaces the trigger function. On a null-to-non-null source change it permits the true stamp for the dynamically resolved SQL owner of the first-pin function, using the same SQL-role boundary as create_story. Every other source change still forces false, including ordinary service-role updates. Client stamp protection, single-statement private readers, RLS predicates and transfer_story_ownership remain unchanged. Applied migration 000004 was not edited.

`campaign-importer.ts` now calls the RPC instead of its pin UPDATE, including the verified import owner ID, before entity/chapter creation. Both the CLI-created fresh target and the supported existing-empty target use this helper; `scripts/run-import.ts` needed no change. RPC errors propagate with their message; there is no plain UPDATE fallback.

A retry after a successful first pin is now a refused second pin, even when a later counter/chapter write failed. Updated the two existing retry tests to assert this binding behavior while retaining the original failure/counter assertions. A new empty target is required for another import. Created universe rows remain intact on failure; no deletion or rollback framework was added.

### Files changed in Round 3

- `supabase/migrations/20261122000005_first_universe_pin.sql` (new RPC and trigger replacement; no new tables).
- `supabase/tests/gm_only_rule_visibility.sql` (empty story before owned universe, successful first pin/private reads, second-pin refusal, chapter-present refusal, universe-owner mismatch, story-owner mismatch, missing-version refusal, actual authenticated execution denial, unchanged-state assertions and grants; earlier real transfer cases retained).
- `apps/web/src/lib/import/campaign-importer.ts` (pin helper and its call only).
- `apps/web/src/lib/import/campaign-importer.test.ts` (fresh and existing-empty lifecycles, exact RPC arguments, true stamp, pin-error propagation/no fallback/no entity or chapter writes, and second-pin retry refusal).
- `apps/web/src/lib/supabase/database.types.ts` (first-pin RPC signature/composite result by hand).
- `openspec/changes/gm-only-rule-visibility/design.md`, `specs/gm-only-rule-visibility/spec.md`, `tasks.md` (narrow creation extension, refusal cases and lifecycle).
- `docs/docs/architecture/validation-gatekeeping.md` (import first pin and failure/retry behavior).
- `handoffs/STATUS.md`, this done note, append-only done-note log and Round 3 check logs.

Gateway/image files and other jobs' changes were not edited. No applied migrations, transfer function, scripts, package files, environment files or campaign data were changed in this round.

### Checks and real output

| Check | Result | Observed output / evidence |
|---|---|---|
| Scoped engine/import tests | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 263 passed (263)`; `handoffs/logs/2026-11-22-gm-round3-scoped.log`. |
| Full suite as observed | PASS, exit 0 | `Test Files 124 passed (124)`; `Tests 1350 passed (1350)`; `handoffs/logs/2026-11-22-gm-round3-full.log`. Concurrent jobs may change subsequent totals. |
| Typecheck | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`, no diagnostics; `handoffs/logs/2026-11-22-gm-round3-typecheck.log`. |
| OpenSpec validation | PASS, exit 0 | `Change 'gm-only-rule-visibility' is valid`; `handoffs/logs/2026-11-22-gm-round3-spec.log`. Also validated the revised spec before implementation. |
| SQL lifecycle/refusal/earlier transfer cases | SKIPPED execution; authored | Database commands prohibited by the brief. Existing real-transfer regressions remain in the same transactional fixture. |
| Independent review | PENDING | Manager should dispatch R2.1 re-review; Builder gives no self-approval. |

Commands actually run from `apps/web`:

```powershell
npx --no-install vitest run --configLoader native --pool threads src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts src/lib/engine/rule-visibility.test.ts src/lib/import/
npm run typecheck
npm test -- --configLoader native --pool threads
```

From repository root:

```powershell
npx --no-install openspec validate gm-only-rule-visibility
```

### Failed or skipped in Round 3

No application check failed in this round. One exploratory combined read command exited 1 because `rg` found no supplemental-content mock; the requested source reads succeeded. This was not an application check.

SQL migration application, database/RLS tests, builds, network/model calls, real imports, commits and promotion were not run. The unit fake models first-pin eligibility but does not execute PostgreSQL or its trigger; database behavior still requires the Manager's local run. No deletes, reset or hosted writes were performed.

Manager commands, **not executed here**, from repository root, against the local stack only:

```powershell
npx --no-install supabase migration up --local
Get-Content -Raw supabase/tests/gm_only_rule_visibility.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/rls_coverage.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Apply new migration 000005 on top of locally applied 000004; do not edit/reapply historical files or reset. Expected SQL notice remains `gm_only_rule_visibility.sql: all assertions passed`; not claimed as observed. Hosted promotion still requires owner approval.

### Questions, review and next

No owner questions for this scope. **Reviewer:** pending a different author/model. Manager applies 000005 locally, runs SQL/RLS checks and obtains independent R2.1 re-review before closing the retained claim. Task 7.4 remains open; no gate was cleared.

## Round 4: R3.1 durable never-pinned eligibility

**By:** Codex, Builder (GPT-6) **Date:** 2026-11-22 **Brief:** Manager Round 4 instruction in this session; R3.1 in Re-review 3 of `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`.

**Result:** Done: scoped implementation is complete; scoped tests, typecheck and OpenSpec pass. Full-suite acceptance has three observed failures, while local SQL execution and independent re-review remain Manager steps. R2.1's prior closure is the reviewer's decision, not Builder approval of this follow-up.

### Root cause and implementation

R3.1: the first-pin RPC and its trigger exception inferred lifetime provenance from the mutable current null pin. A chapterless story could be pinned, cleared and first-pinned again. There was no durable record to distinguish it from a never-pinned story.

New migration `supabase/migrations/20261122000006_universe_first_pinned_at.sql` adds `stories.universe_first_pinned_at timestamptz default null` and backfills `now()` for every existing row with a non-null universe_id. Before altering runtime logic, the backfill runs under the earlier trigger, which does not protect this new column. The replacement trigger then owns the timestamp: inserts with a universe and first null-to-non-null pin updates record `now()`. Explicit non-null timestamp input on insertion is rejected. Any attempted timestamp change on UPDATE is rejected with insufficient_privilege, including service-role/function-owner SQL; there is no privileged exemption. Clearing the pin, changing its source or transferring ownership preserves the recorded timestamp.

All previous inheritance-flag rules remain. The special true-stamp exception additionally requires `old.universe_first_pinned_at is null`. The replaced first-pin RPC retains its signature, service-only grants, fixed search_path and one guarded UPDATE, additionally requiring `s.universe_first_pinned_at is null`. A cleared previously pinned story now raises `first_universe_pin_refused` / SQLSTATE 23514 without changing its row. No importer or reader changes are needed.

The migration backfill follows the exact Manager scope: currently pinned existing rows receive now(). Pin history already cleared before 000006 cannot be reconstructed by that backfill; no historical reconstruction was inferred or added.

### Files changed in Round 4

- `supabase/migrations/20261122000006_universe_first_pinned_at.sql` (new column/backfill and replacement trigger/RPC).
- `supabase/tests/gm_only_rule_visibility.sql` (timestamp assertions on legitimate import; both RPC-first-pinned and originally pinned stories cleared by server updates; typed second-pin refusal with full-row unchanged comparisons; owner/server timestamp clearing attempts, server replacement attempt, client timestamp prefill/insert denial, and a direct definer-owner SQL check that the first-pin stamp exception cannot be reused). Earlier import and real-transfer cases remain intact.
- `apps/web/src/lib/supabase/database.types.ts`: re-read immediately before editing, then changed only the `stories` table Row/Insert/Update types with the nullable timestamp. No function/type blocks owned by the concurrent moderation job were edited.
- `openspec/changes/gm-only-rule-visibility/design.md`, `specs/gm-only-rule-visibility/spec.md`, `tasks.md` (never previously pinned wording and durable provenance scenarios).
- `docs/docs/architecture/validation-gatekeeping.md` (never previously pinned condition, trigger-owned immutable timestamp and backfill scope).
- `handoffs/STATUS.md`, this done note, append-only done-note log and Round 4 check logs.

Applied migrations 000004 and 000005 were not edited. Importer, turns.ts, turn-state.ts, moderate.ts, gateway and image files were untouched in this round. Other jobs' concurrent work was preserved.

### Checks and real output

| Check | Result | Observed output / evidence |
|---|---|---|
| Scoped engine/import tests | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 277 passed (277)`; `handoffs/logs/2026-11-22-gm-round4-scoped.log`. Totals reflect the concurrent working tree. |
| Typecheck | PASS, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`, no diagnostics; `handoffs/logs/2026-11-22-gm-round4-typecheck.log`. |
| OpenSpec validation | PASS, exit 0 | `Change 'gm-only-rule-visibility' is valid`; `handoffs/logs/2026-11-22-gm-round4-spec.log`. Revised spec also validated before implementation. |
| Full suite as observed | FAIL, exit 1 | `Test Files 2 failed / 122 passed (124)`; `Tests 3 failed / 1379 passed (1382)`; `handoffs/logs/2026-11-22-gm-round4-full.log`. Failure details below. |
| SQL lifetime/import/transfer regressions and RLS | SKIPPED execution; authored | No database/Supabase commands permitted here. App units do not execute the SQL trigger or RPC. |
| Independent re-review | PENDING | No Builder self-review or approval. |

Commands actually run from `apps/web`:

```powershell
npx --no-install vitest run --configLoader native --pool threads src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts src/lib/engine/rule-visibility.test.ts src/lib/import/
npm run typecheck
npm test -- --configLoader native --pool threads
```

From repository root:

```powershell
npx --no-install openspec validate gm-only-rule-visibility
```

### Failed or skipped in Round 4

Full-suite failures, real output:

```text
FAIL src/lib/engine/deadlines.test.ts > sweepDeadlines > skip policy locks with existing submissions only
AssertionError: expected +0 to be 1 // Object.is equality
src/lib/engine/deadlines.test.ts:254:28

FAIL src/lib/engine/deadlines.test.ts > sweepDeadlines > ai_plays generates a placeholder for unsubmitted claimed entities, then locks
AssertionError: expected +0 to be 1 // Object.is equality
src/lib/engine/deadlines.test.ts:268:28

FAIL src/lib/engine/exit-criterion.test.ts > Phase 5 exit criterion: five people coordinate through the app, not outside it > a turn locks on schedule even though one player never shows up, and the story keeps moving
AssertionError: expected +0 to be 1 // Object.is equality
src/lib/engine/exit-criterion.test.ts:341:28
```

These failures are outside this round's modified implementation. They were not diagnosed or repaired in the excluded turn-state/deadline work, and this note does not claim their root cause. No repeat run was used to conceal them.

SQL migration application and database tests are deliberately skipped. Builds, network/provider calls, real imports, commits, hosted/live writes and promotion were not performed. No deletes or database reset. No command/lookup failure occurred before these recorded application checks in this round.

Manager commands, **not executed here**, from repository root against the local stack only:

```powershell
npx --no-install supabase migration up --local
Get-Content -Raw supabase/tests/gm_only_rule_visibility.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/rls_coverage.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Apply new migration 000006 on top of locally applied 000004/000005; never edit/reapply those historical files or reset. Expected SQL notice: `gm_only_rule_visibility.sql: all assertions passed` (expected, not observed). Hosted promotion requires owner approval.

### Questions, review and next

No owner questions. **Reviewer:** pending a different author/model. Manager runs local migration/SQL/RLS checks and obtains R3.1 re-review, then resolves the three observed full-suite failures through the appropriate lane before final acceptance. Task 8.4 remains open and claim retained for Manager close. No gate was cleared.
