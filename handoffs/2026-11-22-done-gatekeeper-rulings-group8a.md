# Done note: Gatekeeper rulings group 8a

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gatekeeper-rulings-group8a.md`

## Result
Done within the Builder scope: saved per-action rulings and generation retries are implemented, with 1,428 tests passing, typecheck and OpenSpec validation clean; migration application, SQL execution and independent review remain with the Manager.

## What was done
- Continued the retained draft on the existing sandbox branch `docs/interview-showcase`; preserved unrelated uncommitted work.
- Completed the stable pre-fence SHA-256 identity required by Manager amendment 1. `gatekeeperPromptParts` supplies both the exact system text and all prompt sections to hashing/rendering. Its compact entity serialization includes the existing missing-entity placeholder. Flags for private context and suppression are hashed; model settings and random fence IDs are excluded. Each physical call still fences afresh.
- Completed lookup-before-call, model/fallback/suppressed snapshots, atomic public-projection repair and adoption of a concurrent durable winner in `apps/web/src/lib/engine/gatekeeper.ts`. Successful results, saved results, fallbacks and the RPC winner pass the existing Zod schema. Usage forwarding captures the actual billed model without duplicating gateway records.
- Retained scoped turn/submission identity wiring in `apps/web/src/lib/engine/turns.ts` and the hand-edited table/RPC/proposal types in `apps/web/src/lib/supabase/database.types.ts`. No moderation implementation path was changed by this task.
- Retained the UNAPPLIED migration `supabase/migrations/20261123000013_gatekeeper_rulings.sql`: revision/hash uniqueness, same-story and same-turn provenance, cascade ownership, column-specific SET NULL public links, owner/GM read policy, no client writes, and service-only atomic save/repair RPC with fixed search_path.
- Added `supabase/tests/gatekeeper_rulings.sql`, a rollback-only fixture for real grants/RLS, idempotence, repair, revision retention, foreign story/turn refusal, private projection, legacy null links, rollback, actual orphan cleanup, archive/purge, entity/account deletion and direct submission removal. SQL has NOT been executed or syntax-validated by PostgreSQL in this sandbox.
- Completed `apps/web/src/lib/engine/gatekeeper.test.ts` and generation-path regressions in `apps/web/src/lib/engine/turns.test.ts`. Generation tests execute the real Gatekeeper module with mocked gateway/database boundaries. Fixed the fixture's submission-update response and used a controlled character for authorized take-as-fact (a null entity intentionally disables it). Its mock now models the existing unique bypass audit and duplicate-key retry response.
- Retained the direct caller/RPC fixture adaptation in `apps/web/src/lib/engine/phase-6-exit-criterion.test.ts` from the draft; its override/report assertions remain.
- Added the saved-rulings section to `docs/docs/architecture/validation-gatekeeping.md`, including privacy, deletion semantics and accepted stale-recovery race tolerance.
- Updated only the authorized migration filename and 8.3 checkbox in `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`. 8.1 remains unchecked for Manager SQL verification; 8.2/8.4 remain unchecked. Historical task wording about leases/dice and the historical `gatekeeper_attempts.sql` test path was not expanded beyond the authorized edits; the handoff amendments and actual test path above govern this slice.
- Updated claim progress in `handoffs/STATUS.md` and appended the required entry to `handoffs/history/done-notes-log.md`; independent review/claim closure remain with the Manager.

### Root causes and blocker history
The original bug was unconditional per-action model evaluation and proposal insertion without turn/submission identity. Retried narration could therefore re-rule the same intent and append duplicate audits. Durable input-keyed revisions and the atomic save/repair boundary address that cause.

The first Builder run stopped correctly because the original binding decision hashed exact rendered prompts, whose untrusted fence IDs are freshly random. It reported 3 focused files: 1 failed / 2 passed, 7 failed / 87 passed tests. The seven failures were unchanged/settings reuse, exact prompt equality, edited-submission isolation, saved FALLBACK reuse, suppressed reuse, projection repair and durable-winner reuse, all in `gatekeeper.test.ts`. That run also reported a `FileNotFoundError` from a turn-test editing script run in the wrong directory, before writing, and skipped generation tests, SQL fixture, docs and full checks. Manager amendment 1 replaced rendered-prompt identity with stable pre-fence inputs; note 2 authorized continuation from the draft. The former blocker is resolved, with fresh fences preserved and the normalized-prompt/hash coupling regression passing.

During this continuation, the first focused run had 2 failures / 101 passes: `re-rules only an edited failed-turn submission` failed with `TypeError: ...single is not a function` in the fake update response; `take_as_fact retains only its existing canon exception audit on retry` expected no ruling but used a null entity, which intentionally disables bypass. After fixture corrections, the focused suite passed. One intermediate typecheck failed at `turns.test.ts(1549,70)` because the test update omitted required `entityId`; adding `entityId: null` corrected it. No production behavior was weakened to pass these tests.

## Checks
All commands below used local tools, mock providers and no network/model requests.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused engine suite | pass | From `apps/web`: `npm test -- --configLoader native --pool threads src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/engine/phase-6-exit-criterion.test.ts`; exit 0; `Test Files 3 passed (3)`; `Tests 104 passed (104)`; duration 533ms |
| Failed-generation reuse/narrator identity | pass | `retries failed generation with identical narrator ruling lines, no second Gatekeeper call or public row`; asserts two initial action calls, unchanged proposals and full narrator lines on retry |
| Only edited submission re-ruled | pass | `re-rules only an edited failed-turn submission`; real `updateSubmission`, three total calls for two original actions plus one edit; revisions `[1, 1, 2]` |
| Saved parse fallback reuse | pass | `reuses a saved FALLBACK through the actual generation retry`; unit `reuses a saved parse-failure FALLBACK and records the actual attempted model` |
| Suppressed ruling once/no spend | pass | `persists suppressed actions once without a model call`; unit `saves a suppressed action once with no call and a new revision when exception coverage changes` |
| take_as_fact unchanged | pass | `take_as_fact retains only its existing canon exception audit on retry`; one idempotent bypass audit, no ruling/proposal/model call, narrator receives fact line |
| Transport failure retryability | pass | `a transport failure saves nothing, preserves submissions and leaves a retryable failed turn`; unit `saves nothing for a transport failure and can retry` |
| Missing projection repair | pass | `repairs a missing projection on generation retry without a call`; unit `repairs a lost projection without asking the model` |
| Private public projection/full narration | pass | `keeps private rulings in narrator lines and fixed text in public proposals`; unit `persists fixed private text and null details while reusing the full internal ruling` |
| First-generation role/prompts/schema/call count | pass | `keeps first-generation role, prompts, schema and one usage record per physical call`; prompts compared with fence IDs normalized |
| Stable hash and fresh fences | pass | `renders exactly the hashed pre-fence parts, preserving all fields and fresh physical fence ids`; exact hashed serialized parts equal rendered normalized prompt; two physical calls have disjoint fence IDs |
| Settings/context invalidation | pass | `reuses an unchanged action after a model settings change without another call or proposal`, plus rule, entity, private flag and progression-model invalidation cases |
| Actual model/usage forwarding | pass | First-call usage assertion and `records usage on both success and failure` verify no wrapper duplication; existing gateway attempt-accounting tests also pass in the full suite. Gatekeeper parse exhaustion is mocked; no physical provider billing was exercised |
| Rare race winner/storage failure | pass | `adopts the durable winner when a stale-recovery generator wins the race`; `fails closed on storage errors` |
| Full web suite | pass | From `apps/web`: `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 124 passed (124)`; `Tests 1428 passed (1428)`; duration 3.72s |
| Typecheck | pass | From `apps/web`: `npm run typecheck`; exit 0; `tsc --noEmit`, no diagnostics |
| OpenSpec validation | pass | `npx --no-install openspec validate model-tiers-and-pass-consolidation`; exit 0; `Change 'model-tiers-and-pass-consolidation' is valid` |
| OpenSpec checkpoint | pass | Status and apply instructions read: repo-local scope, state `ready`, planning artifacts complete. Task 8.3 completed in this session; 8.1 awaits SQL; remaining phases are outside this handoff |
| SQL acceptance checks | skipped | Fixture written; Manager-only execution per handoff. No database commands run and no claim of SQL acceptance |
| App/docs builds | skipped | `npm run build` prohibited by the handoff |
| Live/network/paid checks | skipped | Not authorized or needed; no database application, hosted promotion, model calls, network, commits or filesystem deletes performed |

No failing test files remain in the final full-suite run. No baseline/mutation run was performed; the focused behavioral assertions and actual SQL fixture are the acceptance evidence, with SQL still pending.

## Failed or skipped
The intermediate focused/typecheck failures and their exact errors are recorded above; final checks pass. Database application, SQL execution, RLS coverage/advisors, app/docs builds, real model billing and independent code review were not run in this Builder job. New SQL and database types need the Manager's local database validation before acceptance. Existing applied migrations were not edited. No owner gate was cleared.

## Questions for the owner
- None from this implementation. The pre-fence identity question was answered by Manager amendment 1. Hosted database promotion remains behind the owner's approval as specified in the handoff.

## Review
**Reviewer:** Pending; Manager must dispatch a different author for independent review.
- This done note records implementation and verification, not code approval.

## Next
Manager applies the new migration LOCALLY, runs the SQL fixture and standard local RLS/advisor checks, then dispatches independent review. Check 8.1 only after SQL passes; retain the claim until Manager close. These are the exact requested local commands, from the project root:

```powershell
npx supabase migration up
Get-Content -Raw supabase/tests/gatekeeper_rulings.sql | docker exec -i supabase_db_storyforge psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

Inspect pending migrations before the first command so it does not apply another job's unfinished migration. No hosted command is authorized here.

The existing turn claim is the only generation claim. The original implementation also allowed ordinary action failures to expose a failed turn while siblings were still running (review R1); the Round 2 fix below drains all admitted actions and bypass audits before making generation retryable. After that fix, overlapping Gatekeeper spend requires a second generator, such as one admitted by stale recovery. Each physical attempt keeps its usage record, exactly one internal row wins per turn/submission/hash, and both generators adopt that saved verdict. This accepted tolerance is not an exactly-once external billing guarantee.

For tasks 8.2/8.4, reuse the stable prompt-parts/hash and atomic save/repair boundary. The table allows `batch` and `per_action_fallback`, but current calls always store `per_action`; the later handoff must wire mode/config capture, exact batch action coverage, lookup-before-batch and twice-invalid fallback for only unfinished actions, retaining usage and privacy. No batch schema/switch, dice field/plan or separate lease was added here. The broader OpenSpec change is not complete and should not be archived.

## Round 2

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gatekeeper-rulings-group8a-round2.md`

**Result:** R1 fix implemented; focused suite, full suite and typecheck pass. The unmodified reviewer reproducer times out because its deferred-call release is sequenced after the rejection that the corrected implementation must delay. Independent re-review remains pending; this is not Builder approval.

### Root cause and change
`evaluateTurnProposals` used fail-fast `Promise.all`. One rejected action escaped to `generateTurn`'s failure handler while siblings were still calling the provider or persisting results. A normal immediate retry could therefore call an unfinished sibling again, without stale recovery.

Changed only `evaluateTurnProposals` in `apps/web/src/lib/engine/turns.ts` to await `Promise.allSettled` over the same concurrently admitted operations, including `take_as_fact` audits. It then maps settlements in submission order, returning successful lines or throwing the first rejected settlement's original reason. No error wrapping, error-type change, lease, timeout, serialization or extra call was introduced. Successful siblings finish saving before the caller can mark the turn failed. Corrected the race description in `docs/docs/architecture/validation-gatekeeping.md` and the prior tolerance paragraph in this note.

Added three generation regressions in `apps/web/src/lib/engine/turns.test.ts` with deferred provider/audit mocks, cleanup in `finally`, and rejection handlers attached immediately:

- `waits for a deferred sibling ruling before failing, then retries only the failed action`: both action calls start concurrently; generation stays unsettled and status remains generating until the sibling is released. Its ruling saves before failure is exposed. Immediate retry makes only one additional call (three total), publishes, and retains two rulings/projections.
- `throws the original first-submission error after both failures settle, regardless of rejection order`: the second submission rejects first with RangeError, while the first later rejects with TypeError. The final error is the exact original first error object and TypeError type.
- `waits for an admitted take_as_fact audit before exposing a sibling failure`: a deferred bypass audit must complete before a transport failure makes the turn retryable; the audit is retained.

### Real checks and output
All commands below ran from `apps/web`; file edits ran from the project root. No reviewer log artifact was edited.

| Check | Result | Real output |
|---|---|---|
| Regression run BEFORE production fix | expected fail | `npm test -- --configLoader native --pool threads src/lib/engine/turns.test.ts -t 'waits for\|throws the original first-submission'`; exit 1; `Test Files 1 failed (1)`; `Tests 3 failed \| 80 skipped (83)`; duration 603ms. First regression: `expected true to be false` (generation already settled). Other two: `expected 'failed' to be 'generating'`. Thus all three corrected regressions fail on the previous implementation |
| Focused suite AFTER fix | pass | `npm test -- --configLoader native --pool threads src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/engine/consistency-report.test.ts src/lib/engine/phase-6-exit-criterion.test.ts`; exit 0; `Test Files 4 passed (4)`; `Tests 112 passed (112)`; duration 749ms |
| Full suite AFTER fix | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 124 passed (124)`; `Tests 1431 passed (1431)`; duration 3.58s |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`; no diagnostics |
| Unmodified reviewer reproducer | fail (test sequencing deadlock) | `npx --no-install vitest run --config ../../handoffs/logs/gatekeeper-group8a-review-vitest.config.mts --configLoader native --pool threads`; exit 1; `Test Files 1 failed (1)`; `Tests 1 failed \| 2 passed (3)`; duration 5.40s; `Error: Test timed out in 5000ms.` at `handoffs/logs/gatekeeper-group8a-review-race.test.ts:652` |

The initial pre-fix test run also had three failures / 80 passes, but the new audit fixture initially omitted its explicit proposal, so it did not enter the bypass path and failed waiting for an audit insert (`expected false to be true`). Added the explicit proposal, then reran the three regressions before changing production code; the clean red run above establishes all three actual settlement failures.

The reviewer reproducer awaits `expect(generateTurn(...)).rejects` at line 663 before reaching `release()` at line 668. With the fix, generation correctly waits for that sibling's unresolved promise, so neither the rejection nor the release can occur. The timeout is therefore an incompatibility in the unchanged test's sequencing, not another observed duplicate-spend failure. Per the handoff exception, this is reported plainly rather than editing the reviewer's files or weakening the wait. The new generation regression releases the sibling while the first generation remains pending, verifies persistence, then retries and asserts exactly three calls. Manager/reviewer can update their reproducer's scheduling in their own lane for re-review.

### Scope, skipped steps and next
Changed only `turns.ts` (the scoped function), `turns.test.ts`, the documentation paragraph and this done note. No migration, SQL fixture, Gatekeeper module, gateway, moderation path, reviewer artifact, task checkbox or claim/log file was changed in Round 2. No model/network/database calls, builds, commits, deletes or promotion. SQL and OpenSpec checks were not rerun because this fix changes neither SQL nor OpenSpec artifacts and the Round 2 handoff does not request them.

No owner question is needed. Manager should dispatch independent R1 re-review with the reproducer sequencing limitation above. The broader batch rollout remains outside this fix round.
