# Done note: moderation safety group 7

**By:** Codex, Builder (GPT-6) **Date:** 2026-11-22 **Handoff:** `handoffs/2026-11-22-builder-moderation-safety-group7.md`

## Result

Partly done, blocked on the named edit scope: implementation and scoped tests are written, but the full suite exposes two additional integration-test fixtures that need the new moderation RPC contract; no migration has been executed or independently reviewed.

## What was done

- Added protected completion/hash/source/config metadata on the existing RLS-protected `turns` table; canonical SHA-256 input hashing excludes copied row IDs/timestamps and includes entity, author, content, proposals and `take_as_fact`. The source FK is constrained to the same story and cascades from the parent turn. Existing published rows are not backfilled or changed by the migration. (`supabase/migrations/20261123000010_moderation_completion.sql`)
- Added service-only, fixed-search-path moderation claim/complete/fail and generation-claim RPCs with actor membership checks, exclusive five-minute claims, stale-completion fencing, failed/pending recovery, atomic block reopening and pass/flag/hash generation prerequisites. Submission INSERT/UPDATE takes the parent row lock and requires an open same-story turn; clients cannot forge status or completion metadata. No new table or widened RLS policy.
- Replaced the body of `continue_fight_turn` without changing its signature: copy unchanged submissions and `take_as_fact`, verify published same-story parent proof and canonical content, inherit outcome/config/source atomically, otherwise leave child failed/moderation_pending. Parent publication remains intact.
- Wired lock, failed retry and generation to the new RPCs; incomplete legacy locked turns are refused and recovered to failed before a subsequent retry moderates. Pending continuations do not start moderation inline on the parent publication path. (`apps/web/src/lib/engine/turns.ts`)
- Added locked-to-failed/open and failed-to-open transitions, with the authoritative SQL guard requiring a committed block for reopening. (`apps/web/src/lib/engine/turn-state.ts`, `turn-state.test.ts`)
- Replaced parse-error-derived degraded reasons with a fixed diagnostic; transport failures still propagate from the moderator, and the engine exposes a fixed retry message while storing only moderation_pending. No extra moderator inputs or merged calls. (`apps/web/src/lib/moderation/moderate.ts`, `moderate.test.ts`)
- Added engine regressions, including complete submission-row equality on failures, zero Gatekeeper/narrator effects without proof, stale completion, proof mismatch, private-rule/canon sentinel exclusion, inherited continuations and parent publication independence. (`apps/web/src/lib/engine/turns.test.ts`)
- Wrote SQL tests for real role grants/RLS, nonmember actor denial, client proof/status forgery, frozen writes, transport recovery, exclusive claims, stale/expired completions, completed failed retries, committed blocks, hash mismatch, copied-content lineage, `take_as_fact`, cross-story source refusal and missing parent proof. (`supabase/tests/moderation_completion.sql`)
- Updated `apps/web/src/lib/supabase/database.types.ts` **by hand**, including new columns/relationship/RPCs and the continuation result. Docker-dependent generation was not run.
- Added a worker claim in `handoffs/STATUS.md`; returned it with this blocker. Tasks 7.1–7.3 remain unchecked because acceptance is incomplete. Existing unrelated edits were preserved.

### Root cause

`lockTurn` previously updated the turn to locked before moderation. A non-parse moderator error escaped while leaving that status in place; `generateTurn` accepted locked or failed turns and claimed generating with only a status CAS, without requiring a moderation outcome or submission identity. A later call could therefore spend on Gatekeeper/narrator without moderation. Outcome persistence also ignored its error and could return the unverified lock. Continuations created locked turns without copying proof. Separately, parse-exhaustion moderation reasons included raw provider/parse diagnostics in member-readable text.

### Scenario-to-test mapping

All engine names below are in `apps/web/src/lib/engine/turns.test.ts`, under `recorded moderation safety`.

| Room-safety scenario | Test/evidence |
| --- | --- |
| Pass or flag | `Pass or flag: %s completion authorizes generation` (pass, flag, parse-exhaustion flag) |
| Block reopens | `Block reopens: committed block stops every downstream effect` |
| Transport failure | `Transport failure: lock error then generateTurn never calls Gatekeeper or narrator`; moderator units separately cover transport/auth/timeout/budget propagation |
| No private reason | `No private reason: GM-only rule and canon sentinels never enter moderator inputs or public diagnostics`; the private fixture contains `Secret check.` and `Secret canon.`; moderator parse-error test supplies `GM_SECRET_SENTINEL` in a provider error |
| Existing stuck lock | `Existing stuck lock: refuses missing proof, recovers to failed, then moderates on retry` |
| Failed retry has no outcome | `Failed retry has no outcome: remains retryable while moderation cannot be claimed` |
| Concurrent recovery | `Concurrent recovery: stale moderator completion cannot authorize narration or clear a newer claim`; SQL fixture covers canceled/expired claim tokens and newer claims |
| Unchanged continuation | `Unchanged continuation: inherits same-story outcome without another moderator call` |
| Missing parent proof | `Missing parent proof: %s proof leaves child pending and parent published` (missing, mismatch) |

Additional tests cover completion-persistence failure and completed-outcome hash mismatch. Existing `preserves submissions when generation throws` now asserts equality of every original row, rather than only row count/content. The transport regression would fail the original implementation at the expected failed/moderation_pending state; it was run after implementation, not against a reverted original tree. No baseline mutation/reversion was performed in this shared dirty tree.

## Checks

| Check (from the handoff) | Result | Output or evidence |
| --- | --- | --- |
| Focused engine/state/moderator tests | PASS, exit 0 | `npm test -- --configLoader native --pool threads src/lib/engine/turns.test.ts src/lib/engine/turn-state.test.ts src/lib/moderation/moderate.test.ts`: `Test Files 3 passed (3)`; `Tests 82 passed (82)`; duration 414ms |
| Full required web tests | **FAIL**, exit 1 | `npm test -- --configLoader native --pool threads`: `Test Files 2 failed \| 122 passed (124)`; `Tests 3 failed \| 1379 passed (1382)`; duration 4.34s. Details below. |
| `npm run typecheck` | PASS, exit 0 | `tsc --noEmit`; no diagnostics. Passed before and after the new tests. |
| OpenSpec validation | PASS, exit 0 | `npx --no-install openspec validate model-tiers-and-pass-consolidation`: `Change 'model-tiers-and-pass-consolidation' is valid` |
| New SQL tests / RLS coverage / database advisors | SKIPPED | No Docker; all Supabase commands prohibited by handoff. SQL has not been runtime-validated. |
| Database type generation | SKIPPED | Updated by hand as requested; generator requires Docker. |
| App/docs builds | SKIPPED | Manager owns the build; app build explicitly prohibited here. |
| Models, network, commits, production writes | SKIPPED | Prohibited. No calls, migration application, deletes or promotion performed. |
| Independent review | PENDING | Builder did not review or approve its own code. |

## Failed or skipped

The full suite failures are caused by integration fakes outside task 7.2's named file list:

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

These tests call the real lock path through the deadline sweep. Their service-client fakes do not implement begin/complete/fail moderation RPCs (the exit-criterion fake at line 236 handles only open_turn, then returns null). The new lock fails closed, so the sweep reports zero locks. Neither file was changed. Handoff instruction: **“If the spec requires a change outside the scope above, stop and write the question in the done note. Do not widen scope on your own.”** Task 7.2 explicitly names only turn-state/turns source and their colocated tests. Stopped after observing this required fixture expansion; full acceptance is not claimed.

Read-only exploration also encountered a PowerShell brace-expansion parse error (`Missing argument in parameter list`), Windows wildcard paths rejected by rg (`The filename, directory name, or volume label syntax is incorrect`), and one nonexistent chapter-migration filename. Corrected targeted reads supplied the source context; no implementation check was inferred from those lookup failures.

SQL tests, runtime database constraints, concurrent PostgreSQL transactions, build and independent review remain unverified. No spec amendment was made. The Manager's 2:18 PM STATUS entry explicitly authorized this dispatch ahead of the importer-only GM re-review; the historical prerequisite was not silently cleared by this Builder.

## Questions for the owner

- No new owner design decision. **Manager scope question:** authorize editing `apps/web/src/lib/engine/deadlines.test.ts` and `apps/web/src/lib/engine/exit-criterion.test.ts` solely to update their service-role fakes for the moderation RPCs, then resume the full test/typecheck checks. Do not weaken the production moderation prerequisite to accommodate old mocks.

## Review

**Reviewer:** Pending a different agent assigned by the Manager.

- No self-review or approval issued. Review the SQL runtime behavior, RLS/client forgery guards, service-worker authorization, claim fencing, canonical hash and continuation provenance after the Manager executes the database checks.

## Next

Manager expands the two fixture paths and resumes this Builder. Then apply the migration LOCALLY and run the new SQL and existing lifecycle regressions with psql (commands from project root, PowerShell):

```powershell
Get-Content -Raw -LiteralPath 'supabase/migrations/20261123000010_moderation_completion.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/moderation_completion.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/rls_coverage.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/gm_only_rule_visibility.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/delete_chapter.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/delete_orphan_turn.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/archive_restore_chapter.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Manager runs the appropriate advisors in its permitted environment, one app build at acceptance, and dispatches independent review. Do not start group 8 or promote to hosted before acceptance and required owner approval.


## Round 2 ? authorized integration fixtures and real client-role SQL behavior

**By:** Codex, Builder (GPT-6) **Date:** 2026-11-22. Authority: Manager's Round 2 message expands the two test-fixture paths, requires denial-aware SQL client checks, and prohibits production/grant/policy changes for this round.

### Result

Round 2 Builder work done; full offline acceptance passes. Tasks **7.2 and 7.3 are checked**. **7.1 remains unchecked** pending the Manager's end-to-end rerun of the corrected PostgreSQL fixture; migration application is Manager-reported PASS, but the previous SQL run stopped before exercising the service RPC/recovery/lineage assertions. Independent review remains pending. The original scope blocker is resolved; no new owner question.

### Exact fixture changes

- `apps/web/src/lib/engine/deadlines.test.ts`: expanded the existing `createServiceRoleClient` fake from `{ from }` to `{ from, rpc }`. Its RPC handler now supports `begin_turn_moderation`, `complete_turn_moderation` and `fail_turn_moderation`. It checks actor membership, expected open/failed state and exclusive claim; captures a canonical fixture fingerprint of entity/author/content/proposals/take_as_fact and story rating/model config (teen/null defaults where old deadline-only fixtures omit them); rejects stale/mismatched completion; persists pass/flag/block, clears claims, reopens a block or records failed/moderation_pending. Unknown RPCs return null. No fixture submissions, policies, production functions or existing assertions were changed.
- `apps/web/src/lib/engine/exit-criterion.test.ts`: added the same three moderation RPC branches to its existing service-role RPC fake. Its existing `open_turn` branch, session-client invite RPC, story/member/submission fixtures and every assertion remain unchanged. The deadline sequence still asserts one lock, both original and placeholder submissions, correct absent player attribution, and a recorded pass. These bounded fakes model the operations reached by these coordination tests; real PostgreSQL hash, lease and RLS behavior remains covered by the SQL fixture and engine safety tests.
- No generation-claim branch was needed in either fake: these two suites exercise scheduling/coordination through lock, not narration. No production source or applied migration was changed in Round 2. No bake-off files were touched.

### SQL test correction and root cause

Manager reports that `supabase migration up` applied `20261123000010` cleanly. The original SQL test stopped with:

```text
ERROR: permission denied for function is_story_member
CONTEXT: SQL expression exists (select 1 from turns where story_id = story)
inline_code_block line 40
```

Root cause of this **test assumption**: it expected an authenticated member to read turns and a nonmember to get a filtered empty result. The pre-existing `20260813000001_harden_helper_functions.sql` revokes helper EXECUTE from authenticated, while the existing policies invoke those helpers. Direct authenticated reads can therefore raise insufficient_privilege even for a member. This predates group 7; its grants and policies were not changed.

`supabase/tests/moderation_completion.sql` now loops over both the member and nonmember identities under the actual authenticated role. For each identity it checks turn reads, moderation-field forgery, generation-status forgery and forged turn INSERT; it catches only insufficient_privilege, and asserts zero rows whenever an operation returns normally instead of being denied. The member-read-allowed assertion is removed as directed. The same loop also checks submission SELECT/UPDATE/INSERT using denial-or-zero-row handling, so no policy helper success is assumed on submissions. After RESET ROLE, the fixture asserts all original submission rows remain identical. All subsequent service/RPC, stale/expired claim, block, retained-row, canonical hash, continuation, source FK and function grant/security-definer/search_path assertions remain present. These are the only switched-role table accesses in the file; other fixture operations execute after RESET ROLE.

**Trigger/policy dependency disclosure:** this migration adds or replaces **no RLS policy** and changes neither helper grant. It does add the invoker `submissions_freeze` trigger using `guard_frozen_submission`: its SELECT FOR UPDATE on turns runs with the caller's privileges and is subject to the existing turns policy/helper permissions for direct client submission writes. Consequently, direct authenticated writes cannot be assumed to reach its open/frozen checks in this schema. The test now explicitly accommodates and asserts that denial. Service-role writes and security-definer RPC calls use the privileged path. The other new trigger, `turns_moderation_protection`, checks SQL execution role and metadata without relying on client execution of the membership helpers. The service RPCs authorize explicit actors by querying story_members in their security-definer context. Client denial in this SQL test establishes lack of access; it does not independently prove that the metadata trigger was reached behind the pre-existing policy denial.

### Actual checks

| Check | Result | Real output |
| --- | --- | --- |
| `npm test -- --configLoader native --pool threads` from apps/web | PASS, exit 0 | `Test Files 124 passed (124)`; `Tests 1382 passed (1382)`; start 14:28:15; duration 4.31s |
| `npm run typecheck` from apps/web | PASS, exit 0 | `tsc --noEmit`; no diagnostics |
| `npx --no-install openspec validate model-tiers-and-pass-consolidation` | PASS, exit 0 | `Change 'model-tiers-and-pass-consolidation' is valid` |
| Existing migration applied locally | Manager-reported PASS | Applied cleanly by Manager; not executed by Builder |
| Original moderation SQL fixture | Manager-reported FAIL | Helper-permission error above; fixture corrected in this round |
| Corrected moderation SQL fixture / other database checks | SKIPPED by Builder; Manager rerun pending | No Docker/Supabase/database command run here |
| Build, network, model calls, commits, promotion | SKIPPED as instructed | None performed |

No test assertion was weakened in either TypeScript fixture. No offline check failed in Round 2. SQL runtime behavior is still unverified past the Manager's reported first failure, so this note does not claim complete database acceptance or independent approval.

### Manager next step

The migration is already applied locally: **do not reapply the migration file**. Rerun the revised SQL fixture, then the existing RLS/lifecycle regressions and advisors, and assign independent review. From project root, the revised fixture command is:

```powershell
Get-Content -Raw -LiteralPath 'supabase/tests/moderation_completion.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

If the SQL run passes, record its real output and finish task 7.1. Existing unrelated gates and hosted-promotion requirements remain in force.


## Round 3 ? independent findings R1?R5

**By:** Codex, Builder (GPT-6) **Date:** 2026-11-22. Authority: Manager's Round 3 decisions after `handoffs/2026-11-22-done-moderation-safety-group7-review.md` (all five findings and ten answers read first).

### Result

Done with the authorized follow-up implementation; all requested offline checks pass. **New migration and extended SQL regressions await Manager execution, followed by independent re-review.** No finding is self-approved or represented as independently closed. Applied migration `20261123000010_moderation_completion.sql` was not edited. Task 7.1 remains unchecked pending the new SQL run; existing 7.2/7.3 checks represent implementation, not review approval. No owner question remains after the Manager's explicit lineage decision.

### Findings, root causes and changes

| Finding | Root cause | Implemented change and evidence |
| --- | --- | --- |
| R1 | Recovery existed inside a generation RPC, but lock/retry HTTP entry points and the recover action rejected locked turns before reaching it. | New service-only, owner/GM-authorized `recover_turn_moderation` locks the turn row and changes a locked turn without a live moderation lease to failed/moderation_pending. An active lease returns no result and is not changed. `recoverStaleGeneration` delegates its locked case to that RPC and exposes a clear still-in-progress error for a refused claim; its generating/validating timeout path remains intact. The real generate POST handler checks the loaded status in both lock/retry modes, invokes this recovery function for locked turns, then calls retryTurn to moderate and proceed. The recover action uses that same function and stops at failed without spending. |
| R2 | The freeze trigger accepted open turns only, while existing application code/UI allowed failed edits and additions. | Replacement invoker `guard_frozen_submission` accepts ordinary open writes, or failed writes without a live moderation claim. Generation ownership is represented by generating/validating status, both excluded. Under the same turn-row lock and statement, an ordinary failed write clears outcome, reason, hash, source, config and old moderation claim, and records moderation_pending. If moderation wins first, the write is refused; if the edit wins first, the next claim hashes the edited set. No generation outcome edits submissions. |
| R3 | FK anonymization/detachment updates ran through the same unconditional freeze guard as player edits. | The guard recognizes UPDATEs changing only user_id/entity_id from non-null to null, with all other incoming columns equal. These maintenance updates are allowed in every status. Nonpublished turns lose obsolete proof/claims and require moderation on retry; their status is preserved. A published parent turn and its proof are not updated. The normal touch trigger can still update the submission timestamp. Adding a content change to a nulling update is not a maintenance exemption. |
| R4 | The originally instructed lineage FK treated proof provenance as ownership and cascaded parent deletion into child turns/submissions. | New migration replaces only that FK with `ON DELETE SET NULL (moderation_source_turn_id)`. The same-story composite reference remains, and story_id is never nulled. A child keeps its own outcome/hash/config, submissions and chapter-to-turn link after either parent chapter purge/orphan cleanup or direct orphan turn deletion. Existing continues_chapter_id links to the removed parent chapter become null under their existing FK behavior. |
| R5 | Hand-edited open_turn Returns still listed the pre-migration composite fields. | `open_turn.Returns` now references `Database["public"]["Tables"]["turns"]["Row"]`, matching the complete composite. Added the new recovery RPC declaration by hand as well. |

**Files changed in Round 3:**

- `supabase/migrations/20261123000011_moderation_followups.sql` (new; all SQL schema/function changes for this round).
- `supabase/tests/moderation_completion.sql` (extended; original service/grant/RLS/recovery/lineage assertions retained; new recovery RPC added to the existing grant/search_path/security-definer checks).
- `apps/web/src/lib/engine/turns.ts` (locked branch of recovery; clearer moderation-in-progress claim error only).
- `apps/web/src/app/stories/[storyId]/turns/[turnId]/generate/route.ts` (reachable recovery from both modes before retry).
- `apps/web/src/lib/engine/turns.test.ts` (actual route/action integration cases using the real engine with database/provider/auth boundaries faked; recovery RPC fixture; existing assertions retained).
- `apps/web/src/lib/supabase/database.types.ts` (full open_turn result and new service RPC).
- This done note, `handoffs/STATUS.md` and append-only done-note history.

No changes to moderator call/prompt/schema, Gatekeeper calls, bake-off, image, importer, private-universe or tier files. No new RLS policy or helper permission change. The replacement submission guard remains invoker and retains the pre-existing direct-client helper restrictions explained in Round 2; service writes and security-definer RPCs remain the application path.

### New regression coverage

**Real application handlers, in turns.test.ts ? application moderation recovery entry points:**

- `recover action makes a %s locked turn pending; route retry moderates and publishes`: legacy and expired claim variants invoke the real recoverStaleGenerationAction, assert failed/moderation_pending and zero model calls, then invoke real POST retry and assert moderator-first success and unchanged submission rows.
- `%s route recovers %s locked inputs through recovery RPC before retrying`: all four lock/retry ? legacy/expired combinations invoke actual POST. Assert the recovery RPC precedes the moderation claim, moderation is first model work, publication succeeds, and original rows are unchanged.
- `%s route preserves a live moderation claim and reports still in progress`: both HTTP modes preserve the entire original turn and submissions, with zero model/Gatekeeper work.
- `recover action preserves a live moderation claim and reports still in progress`: real recover action reports an error without canceling the claim.
- `retry route preserves a live moderation claim on an already failed turn`: failed retry cannot cancel or spend alongside its active moderator.
- `recover action still recovers stale %s and protects a healthy request`: generating and validating variants verify healthy timeout refusal and stale recovery through the real action.

**Extended PostgreSQL fixture (written, not executed here):**

- R1/R2 block: nonmember recovery refused; legacy locked recovery; live recovery leaves token intact; expired recovery fences late completion. Failed content edit and failed insertion each invalidate an already committed pass. Checks both deterministic row-lock serializations: edit first ? new hash, claim first ? UPDATE/INSERT rejected with current token preserved; generation-owned edits rejected; expired-claim edit fences late completion. This tests serialization outcomes in one transaction, **not two simultaneous PostgreSQL sessions**.
- R3 block: real `DELETE FROM auth.users` and `DELETE FROM entities`, with submissions on published, failed, locked, generating and validating turns. Assert submission intent/row IDs/proposals survive, attribution becomes null, published turn/proof/chapter remain unchanged, pending status is retained with invalidated proof, and the eventual retry moderates the new canonical hash. Frozen null-plus-content edits are rejected. These deletes are confined to rollback fixtures and were explicitly requested; no database command was executed by Builder.
- R4 block: two independently moderated/published parent-child fixtures. One archives/purges the parent chapter using archive_chapter/delete_chapter (and its orphan-turn cleanup); the other removes the parent chapter then deletes its orphan turn directly. Both assert child story/status/outcome/hash/config, exact child submission rows and child chapter turn_id link survive, with source provenance null.

### Real check output

| Check | Result | Actual output |
| --- | --- | --- |
| Focused five files: turns, turn-state, moderator, deadlines, exit-criterion | PASS, exit 0 | `npm test -- --configLoader native --pool threads src/lib/engine/turns.test.ts src/lib/engine/turn-state.test.ts src/lib/moderation/moderate.test.ts src/lib/engine/deadlines.test.ts src/lib/engine/exit-criterion.test.ts`; final run `Test Files 5 passed (5)`; `Tests 103 passed (103)`; start 14:39:19; duration 1.02s |
| Full suite | PASS, exit 0 | `npm test -- --configLoader native --pool threads`; `Test Files 124 passed (124)`; `Tests 1400 passed (1400)`; start 14:39:19; duration 4.09s |
| Typecheck | PASS, exit 0 | `npm run typecheck`; `tsc --noEmit`; no diagnostics |
| OpenSpec | PASS, exit 0 | `npx --no-install openspec validate model-tiers-and-pass-consolidation`; `Change 'model-tiers-and-pass-consolidation' is valid` |
| New migration / extended SQL / lifecycle / advisors | SKIPPED by Builder | Manager execution pending; no Supabase or database commands allowed here |
| Build, network, models, commits, live changes | SKIPPED as instructed | None performed |

An earlier focused run before the final live-failed-claim case also passed (102 tests) and typecheck passed. Full-suite total reflects the shared current tree, including concurrent unrelated work, rather than claiming every added test belongs to this job. One exploratory read used a nonexistent entities migration filename; rg located `20260812000002_entities_and_history.sql` and the correct read supplied its schema. No application check failed in Round 3.

### Manager SQL commands and next step

Apply **only the new 000011 migration** locally (000010 is already applied), then execute the extended fixture and RLS/lifecycle checks. Equivalent psql commands from project root:

```powershell
Get-Content -Raw -LiteralPath 'supabase/migrations/20261123000011_moderation_followups.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/moderation_completion.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/rls_coverage.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/delete_chapter.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/delete_orphan_turn.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/archive_restore_chapter.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Use the Manager's normal migration tooling if migration-history tracking is required, rather than applying the same SQL twice. Run the remaining existing lifecycle/account-deletion checks and advisors in the Manager's permitted environment, record real results and request independent re-review of R1?R5. Do not mark database acceptance or the review complete from these offline checks alone. Hosted promotion and other owner gates remain unchanged.


## Round 4 ? R6, intent-only proof and attribution maintenance

**By:** Codex, Builder (GPT-6) **Date:** 2026-11-22 **Handoff:** `handoffs/2026-11-22-builder-moderation-safety-group7-round4.md`

### Result

Done with the scoped R6 implementation under the binding Manager decisions; all requested offline checks pass. New migration/SQL regressions await Manager execution and independent re-review. R1?R5 were independently closed before this round; their regressions continue to pass. No applied migration was edited. No new owner question or scope exception.

### Root cause and changes

The old proof included user/entity attribution, which the moderator does not receive. Round 3 permitted SET NULL maintenance during active work but cleared its proof while preserving generating/validating status. The worker could then publish with its recorded outcome erased. Round 4 changes the identity of the protected intent instead of interrupting the worker.

- New `supabase/migrations/20261123000012_moderation_hash_scope.sql` translates only hashes matching the old function's current-row result, **before** replacing that function. The new hash is the same SHA-256/UTF-8/canonical JSONB sorted multiset encoding for `[content, proposals, take_as_fact]`. Duplicate payloads remain represented; author/entity IDs, copied row IDs and timestamps do not participate.
- Translation changes **only moderation_input_hash**, including for matching published rows. The migration temporarily disables only `turns_touch_updated_at` to prevent timestamp changes, then reenables it in the same transaction. `turns_moderation_protection` stays enabled: the UPDATE must pass its existing migration-role trust check. ALTER TABLE holds its lock through commit, fencing application turn claims and submission guards while the function/rows change. Unmatched/null proofs are left alone. Runtime execution by the Manager's migration role is still pending, not claimed from static inspection.
- Replaced `guard_frozen_submission` retains the same strict maintenance predicate and provenance/turn-row locking. Attribution-only maintenance returns without a turn UPDATE in **every** status: outcome, hash, config, source, live claim/lease, failure reason and timestamps all survive. Ordinary open writes remain allowed; idle failed writes still invalidate proof atomically; frozen ordinary writes and null-plus-content smuggling remain refused.
- Hash and guard signatures, SQL security modes/search_path and existing grants remain unchanged via CREATE OR REPLACE. No database type change was necessary. Existing applied 000010/000011 files were not edited.
- Updated design D2, room-safety requirements/scenarios and the turn-loop docs to state precisely what the hash covers, explain attribution maintenance and translation, and retain exactly four hashes on scenario headers.

### Decision 4: take_as_fact and missing attribution

`buildProposalSubmissions` already requires a non-null entity, non-null user and current owner/GM membership before honoring take_as_fact. An author gone before context loading therefore already gets normal Gatekeeper handling, with no attempted bypass audit. Missing entities retain the existing unassigned/unclaimed narration handling.

Deletion **after** context loading could leave an authoritative snapshot with the old author/entity ID; `recordTakeAsFactException` would then fail its audit FK and abort generation. The scoped production change makes that helper return whether an audit authorizes bypass: null author returns false, FK violation 23503 returns false, successful/already-recorded audit returns true, and other errors still propagate. `evaluateTurnProposals` bypasses only when that result is true, otherwise it proceeds through its existing Gatekeeper call. There is no new model shape, merged call or Gatekeeper implementation change. The unchanged-author path is tested to insert its audit exactly once and keep the existing bypass.

### Files changed this round

- `supabase/migrations/20261123000012_moderation_hash_scope.sql` (new).
- `supabase/tests/moderation_completion.sql` (maintenance/publication expectations and translation replay).
- `apps/web/src/lib/engine/turns.ts` (decision 4 audit/bypass handling only).
- `apps/web/src/lib/engine/turns.test.ts` (intent-only fixture fingerprint, attribution timing hooks, audit FK behavior and five regression cases).
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` (D2).
- `openspec/changes/model-tiers-and-pass-consolidation/specs/room-safety/spec.md` (proof wording and four scenarios).
- `docs/docs/architecture/turn-loop.md` (proof scope and maintenance behavior).
- This done note, STATUS and append-only history.

No edits to database.types.ts, gatekeeper.ts, applied migrations, deadline/exit integration fakes, moderator calls, bake-off, gateway, image, private-universe, importer, tiers, dice, creator or Cloudflare files. No new package or dependency.

### Regression names and changed assertions

New real-engine tests in `turns.test.ts` under `attribution maintenance preserves moderated intent`:

1. `real engine publishes unchanged intent when attribution detaches %s` ? afterClaim and afterContext variants. Detach author/entity between the generation claim and context loading, or at the first canon-exception read after context assembly. In each, the exact action text appears in moderator and narrator input, its content/proposals/take_as_fact remain equal, publication succeeds, recorded moderation fields equal their pre-generation snapshot, stored proof matches the current intent fingerprint, and no application turn UPDATE contains a moderation field.
2. `a take_as_fact author detached %s gets Gatekeeper adjudication` ? author-only deletion at both timings, leaving the entity attached. Before context: no bypass audit attempted. After context: attempted audit returns a simulated real FK error; Gatekeeper is used and narration's system prompt does not call the action an established fact.
3. `an existing take_as_fact author still bypasses once with its successful audit` ? unchanged success behavior, one audit, zero Gatekeeper calls.

SQL maintenance loop now includes open and locked-with-live-claim in addition to published, failed, locked-with-pass, generating and validating. It performs **real user and entity deletes**, verifies every turn column after each deletion, preserves exact submission intent/row identity, and finishes through actual completion/generation/publication RPCs. For generating, it performs only the normal application's generating ? validating forward UPDATE before publish_chapter; an already validating worker publishes directly. It never resets either worker to failed or replaces its proof. Live locked moderation completes using the original token. Locked/failed recorded passes claim generation directly without another moderation. All final published rows must retain pass with a stored hash equal to current submissions. Frozen null-plus-content rejection remains.

The following Round 3 maintenance assertions were deliberately superseded, as directed:

- Published-only turn snapshot equality is now **full row equality for every status**, checked separately after account deletion and entity deletion.
- The unpublished expectation of null moderation_status/hash is replaced by unchanged outcome/hash/config/claim/failure_reason (and every other column) after maintenance.
- The locked recovery call and manual generating/validating-to-failed step are removed from maintenance coverage. They are replaced by continuing the existing live claim/generation, or directly claiming an already recorded pass.
- The maintenance retry's new moderation/hash expectation is replaced by no-re-moderation generation for locked/failed passes and final published current-hash equality. Ordinary failed-edit invalidation and R1 recovery tests remain unchanged.

Translation SQL fixture seeds a matching old-definition proof and an unmatched proof, replays the migration's UPDATE projection/predicate using an inline old-definition expression (the installed function is already new by test time), and asserts only the matching hash changes, including unchanged updated_at. It keeps metadata protection enabled and verifies that status before the replay; this exercises the UPDATE under the Manager's test/migration execution role without disabling the safety trigger. It is a **translation statement replay**, not a claim that test fixtures existed before the actual migration was applied. The actual migration and revised fixture have not run here.

### Real checks

| Check | Result | Actual output |
| --- | --- | --- |
| Focused five files | PASS, exit 0 | `npm test -- --configLoader native --pool threads src/lib/engine/turns.test.ts src/lib/engine/turn-state.test.ts src/lib/moderation/moderate.test.ts src/lib/engine/deadlines.test.ts src/lib/engine/exit-criterion.test.ts`; final `Test Files 5 passed (5)`; `Tests 108 passed (108)`; start 14:53:14; duration 1.04s |
| Full suite | PASS, exit 0 | `npm test -- --configLoader native --pool threads`; `Test Files 124 passed (124)`; `Tests 1405 passed (1405)`; start 14:53:14; duration 4.60s |
| Typecheck | PASS, exit 0 | `npm run typecheck`; `tsc --noEmit`; no diagnostics |
| OpenSpec | PASS, exit 0 | `npx --no-install openspec validate model-tiers-and-pass-consolidation`; `Change 'model-tiers-and-pass-consolidation' is valid` |
| Migration, SQL/RLS/lifecycle, migration-role UPDATE | SKIPPED by Builder | No Docker/Supabase/database commands permitted; Manager runtime verification pending |
| Build/docs render, network, models, commits, promotion | SKIPPED as instructed | None performed |

Initial focused run **failed**: `Test Files 1 failed | 4 passed (5)`; `Tests 1 failed | 107 passed (108)` at 14:52:20. The new unchanged-author test looked for the authoritative ruling in narrator userPrompt, but production places Gatekeeper rulings in systemPrompt. Corrected the fixture to retain systemPrompt and assert that actual field for both positive and negative bypass cases; the final run passes. Typecheck passed both before and after the correction. One exploratory rg used a Windows wildcard pathname and was rejected; direct scoped reads supplied the required source. No failure is hidden or attributed to another job.

### Manager SQL commands and next

Use the Manager's normal migration history tooling to apply **only 000012** locally; do not edit or reapply 000010/000011. Equivalent direct psql commands from project root (do not also apply the SQL if migration tooling already applied it):

```powershell
Get-Content -Raw -LiteralPath 'supabase/migrations/20261123000012_moderation_hash_scope.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/moderation_completion.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/rls_coverage.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/delete_chapter.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/delete_orphan_turn.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw -LiteralPath 'supabase/tests/archive_restore_chapter.sql' | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Manager records the migration-role/backfill result, revised SQL notices, existing regression/advisor results and requests independent re-review of R6 while retaining R1?R5 coverage. Task 7.1 and group 7 acceptance remain pending database verification and review. Hosted approval gate remains intact. Nothing was blocked or widened by this Builder.
