# Done note: Gatekeeper rulings group 8a review

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-gatekeeper-rulings-group8a.md`

## Result
Done: correctness review completed; **CHANGES NEEDED** for one reproducible retry/concurrency finding. No application, migration, spec or configuration source was edited.

## What was done
- Read the project/shared rules, both Builder notes, binding Manager decisions/amendment, D3a and gatekeeper delta/task text.
- Compared Gatekeeper and turn wiring with HEAD; inspected the migration, SQL fixture, hand-edited types, gateway, suppression, proposal readers, exports, Realtime and deletion/continuation paths.
- Ran every requested application check.
- Created an offline reproducer under `handoffs/logs/` using the existing turn-test database/provider fixture and the real generation/Gatekeeper modules. Only the copied provider fixture adds a deferred response and an ordinary transport rejection. No application source changes, database access or model calls.
- Retained review artifacts: `handoffs/logs/gatekeeper-group8a-review-race.test.ts`, `handoffs/logs/gatekeeper-group8a-review-vitest.config.mts`, `handoffs/logs/gatekeeper-group8a-review-race-output.txt`. The configuration is for this log-local reproducer only.

## Checks
Commands ran from `apps/web`.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused suite | pass | `npx --no-install vitest run src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/engine/consistency-report.test.ts --configLoader native --pool threads`; exit 0; `Test Files 3 passed (3)`; `Tests 108 passed (108)`; duration 479ms |
| Full suite | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 124 passed (124)`; `Tests 1428 passed (1428)`; duration 3.85s |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`; no diagnostics |
| Ordinary-failure overlap reproducer | **fail** | `npx --no-install vitest run --config ../../handoffs/logs/gatekeeper-group8a-review-vitest.config.mts --configLoader native --pool threads`; exit 1; `Test Files 1 failed (1)`; `Tests 1 failed / 2 passed (3)`. Failure: `AssertionError: expected 4 to be 3`, reproducer line 672. Two passing tests are inherited fixture checks. Full final output is in the log above. |
| Migration / SQL fixture | inspected, execution skipped | No database commands authorized. Manager reports local migration, corrected SQL fixture, lifecycle/RLS tests and advisors passed; that is supplied evidence, not an independent rerun. |
| Builds / OpenSpec command | skipped | Builds prohibited; OpenSpec execution not requested in this Reviewer scope. Read the artifacts instead. |

## Failed or skipped
The added concurrency regression fails; the requested existing suites and typecheck pass. The reproducer's first two startup attempts failed with `ERR_MODULE_NOT_FOUND: Cannot find module '.../apps/web/node_modules/vitest/config'`; its log-local config was corrected to export a plain object, after which it loaded and reproduced R1 twice. Some initial PowerShell searches passed wildcard paths directly to rg and returned `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; subsequent searches used directory roots and glob filters. These were inspection errors, not application failures.

Database execution, advisors, builds, network, live/hosted operations, real billing and provider responses were deliberately skipped. No deletes, paid calls, promotion, commit or gate clearance. STATUS was read but not edited because the handoff permits only this done note and logs.

## Questions for the owner
None. Manager can dispatch R1 within the existing implementation scope. Hosted promotion remains subject to the existing owner approval requirement.

## Review
**Reviewer:** Codex Reviewer, separate dispatched session from the Builder.

### R1 — P2, fix-now: ordinary action failures release the turn while sibling adjudications are still spending

**Locations:** `apps/web/src/lib/engine/turns.ts:1165`, `:933`; `apps/web/src/lib/engine/gatekeeper.ts:157`.

`evaluateTurnProposals` awaits fail-fast `Promise.all`. If action A rejects while action B is awaiting its provider, generateTurn immediately marks the turn failed. B keeps running. A normal immediate retry can claim that failed turn and observe no saved B ruling, so it sends B to the Gatekeeper again. This needs no stale timer, recovery operation, process crash or simultaneous user request.

Reproducer observations:

```text
After first rejection: {"status":"failed","calls":2,"saved":0,"siblingStillPending":true}
After immediate retry: {"status":"published","calls":4,"saved":2}
AssertionError: expected 4 to be 3
```

There are two initial calls, A/B. A fails. Retrying A is necessary; retrying still-running B is the additional spend. Once the original B finishes, the atomic writer correctly keeps two total rulings and two projections, so storage uniqueness is working. It does not prevent the extra provider call. The overlap window can last the remaining provider timeout rather than a narrow persistence race.

**Root cause:** failure of the aggregate promise is treated as completion of all concurrent adjudications. The existing turn claim protects status transitions, but the failed status is exposed before all admitted child operations settle. Promise.all predates this slice; its interaction with the newly promised saved-ruling reuse/no-separate-lease guarantee is the uncovered issue. Thus the handoff's assertion that overlapping adjudication spend requires rare stale recovery is false on this ordinary error path.

**Required correction:** allow admitted action operations to settle before releasing generation as retryable, preserving the original non-parse error and independent successful saves. For example, collect all settlements, then propagate failure. Add a generation-level regression with one rejected action and one deferred successful action, verifying that retry cannot duplicate the latter. No separate adjudication lease is needed for this correction. Manager must route the implementation; this Reviewer did not edit it.

### Answers to the ten review questions

1. **Reuse:** a completed saved ruling with unchanged inputs causes zero new Gatekeeper calls, no new proposal, and identical narrator verdict/reason/limits. This holds for failed-turn retry and a recovered stale turn when its input hash matches a committed row. Narrator regeneration uses the already computed array outside the loop (`turns.ts:744`). Uncommitted in-flight calls are not reusable: accepted stale recovery can duplicate spend, and R1 identifies another ordinary overlap path. Fallback and suppression are saved; take-as-fact retains its separate bypass audit.

2. **Hash:** SHA-256 of JSON.stringify([parts, privateContext ?? false, suppressed]). Parts contain the exact base system prompt and ordered sections: proposal, progression model, JSON rules-plus-canon, entity spread with compact data or the missing-entity placeholder. IDs partition lookup by story/turn/submission. Changed proposal, rendered entity data/status, rules/canon, progression or privacy changes identity. Exception changes affect identity only when suppression changes; unrelated exceptions and note-only edits do not change the question. A GM proposal override inserts an applicable gatekeeper.proposal exception, switching suppression; removing the last applicable exception switches it back. Returning to a previous hash reuses that historical answer, as the binding hash identity requires. Models/settings, timestamps and fence IDs are excluded intentionally. No additional missing ruling input was found. Reordering serialized inputs can change prompt/hash together; this is exact prompt identity, not semantic normalization.

   Both rendered calls and hash consume gatekeeperPromptParts. The coupling test verifies serialized parts, normalized prompt and actual call arguments. New per-action evaluations get fresh fences. **Literal physical-attempt caveat:** gateway structured-output retries reuse args.userPrompt and append validation feedback (`gateway.ts:501,590`), retaining its fence IDs. That is existing gateway behavior, unchanged here; the new mock test proves freshness between separate callStructured invocations, not between HTTP attempts inside one invocation. Manager should interpret the handoff/docs' “every physical call” wording accordingly rather than infer that stronger property was tested.

3. **First generation:** manual HEAD comparison confirms the same Gatekeeper system wording, section rendering, role, schema and per-action call count. Suppression/fallback text and narrator formatting remain. Non-parse errors propagate without a ruling for that failed action; successful siblings can still persist. The usage wrapper forwards each gateway record once and captures actual attempted model for fallback; gateway retains physical-attempt logging including billed failures and parse retries. No genre/universe/media branch was added. Canon/private-context prompt changes visible against HEAD belong to the earlier GM-only job, confirmed in the prior review note, not this slice. This slice adds turnId to evaluateTurnProposals/caller and turn/submission identity to evaluateProposal; moderation recovery/claims, split validator/publication audiences and take-as-fact attribution handling are other jobs.

4. **Atomic write:** security definer with fixed public,pg_temp search_path; EXECUTE revoked from public/anon/authenticated and granted to service_role. It locks the matching story/turn FOR UPDATE, checks submission story/turn under KEY SHARE, then saves/reuses the hash and repairs projection in the same transaction. Missing/wrong turn/submission is refused. Same-hash writers serialize and return the first committed immutable verdict; different hashes serialize into distinct increasing revisions. ON CONFLICT prevents duplicate projection and retains gm_override on existing rows. Repair uses saved proposal/entity/privacy/verdict, not the losing caller's inputs. Application parses saved/result/winner through Zod; SQL also constrains its core verdict fields. No independent multiconnection database race was executed.

5. **Privacy:** application references to the internal table are confined to server-only Gatekeeper, types and tests; pages, story/account exports and Realtime do not select it. Consistency reads proposals after membership checking; Rules does not introduce an internal-table reader. Projection uses the identical fixed private-context sentence and SQL nulls for limits/alternative/cost, retaining full verdict only for internal narration. Policy uses can_read_private_story, whose authenticated EXECUTE is explicitly granted by migration 20261122000002; it safely checks owner/GM memberships without invoking the older revoked helpers. Consequently owners/GMs can directly read internal rulings; players and outsiders cannot. This is the approved chapter_private_flags boundary.

6. **Lifecycle:** ruling story/turn/submission ownership cascades; entity deletion only nulls entity_id. Public proposals retain their story_id and null only removed turn/submission links through column-specific composite SET NULL. No RESTRICT added. Account deletion detaches submission author without deleting intent/rulings. Story deletion cascades both internal rows and public audits, matching existing story ownership. Archive/rollback retain turn/rulings; orphan cleanup and chapter purge delete the owning turn and its rulings while keeping public audits. Continuations use new turn/submission IDs and obtain their own rulings; this migration introduces no parent-child cascade. SQL fixture covers real orphan/archive/purge, rollback, submission/entity/user removal; direct story deletion and fight continuation were traced, not independently executed here.

7. **Legacy proposals:** nullable links remain null and outside the partial unique index. History queries filter only by story, so legacy/new rows remain visible. overrideProposal still addresses proposal ID, sets gm_override and adds a canon exception, with no identity-link requirement. Existing override/report tests pass.

8. **Tolerance:** identical-hash racers commit exactly one ruling/projection; every actual call retains gateway usage; both adopt saved verdict via RPC return. Different hashes intentionally get different revisions. The no-extra-lease implementation supports the accepted stale-recovery tolerance, but R1 disproves the claim that ordinary failure cannot also produce overlap. Existing winner unit test injects a winning row in a fake RPC; it is not a real concurrent SQL test.

9. **Tests and mutation sensitivity:** removing reuse breaks “reuses an unchanged action after a model settings change without another call or proposal” and “retries failed generation with identical narrator ruling lines, no second Gatekeeper call or public row,” plus fallback/suppression reuse checks. Omitting proposal from the hash breaks both “re-rules only the edited submission and keeps both revisions” and generation “re-rules only an edited failed-turn submission.” Removing projection repair breaks “repairs a lost projection without asking the model,” generation “repairs a missing projection on generation retry without a call,” and the SQL missing-projection assertion. Removing private substitution in the real RPC breaks the SQL private projection assertion; application tests simulate that substitution inside their fake RPC, so they would **not** catch a SQL-only privacy mutation. Likewise SQL-only repair removal is caught by SQL, not the in-memory fake writers. Consistency tests alone would not catch missing reuse/hash/repair because they only map already supplied proposal rows. No mutation of source was performed. Existing transport tests reject the sole/all calls immediately; none covers a failed sibling plus an unfinished sibling. The log-local regression exposes that gap.

10. **Types/docs/tasks:** new table fields, nullable/default flags, FK relationship metadata, proposal link columns and RPC arguments/row return agree with the migration. Saved-rulings docs describe this implementation and accepted race semantics, subject to R1 and the physical-attempt terminology caveat above. Historical D3a/task 8.1 still mention a lease/config/fencing and gatekeeper_attempts.sql; task 8.3 mentions dice/every mode. Binding Manager decisions explicitly defer those pieces and authorize only task filename/checkbox edits, so those stale planning phrases are recorded rather than treated as unauthorized missing implementation. Batch/fallback values are reserved; current writes use per_action. 8.1 remains unchecked pending Manager acceptance, 8.3 is checked, 8.2/8.4 remain future work.

The Manager's SQL line-73 edit correctly parenthesizes the CASE value within the IF comparison without changing expected counts. Its PostgreSQL success is Manager-supplied evidence.

## Next
Manager dispatches R1 to the Builder, then requests independent re-review. Keep 8.1 unaccepted until that finding is closed. Update the stale-recovery-only description after the normal failure path is corrected; retain the documented rare stale-recovery tolerance.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-22  
**Brief:** Manager follow-up in this review session and `handoffs/2026-11-22-builder-gatekeeper-rulings-group8a-round2.md`; Builder's Round 2 return in `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md`.

### Result and findings
**R1 CLOSED.** No new fix-now or owner-decision findings. This section supersedes the initial CHANGES NEEDED verdict; the initial findings and failing evidence remain above as history.

`apps/web/src/lib/engine/turns.ts:1168` now waits for all settlements of the same concurrently mapped operations. Only after all actions have finished does it return the ordered narrator lines or throw a rejected settlement. Successful siblings therefore complete the atomic ruling/projection save before the caller at `turns.ts:933` can expose failed status to ordinary retry.

Read the Manager's binding decision, Builder's Round 2 report, scoped function, three new generation tests and deferred mocks, corrected docs, and existing gateway timeout/stale-recovery code. All writes in this review remain under handoffs.

### Behavioral questions
- **Error identity and order:** the settlement map walks submission order and throws the original rejection reason directly (`turns.ts:1209`), preserving its object, prototype/type and cause without wrapping. With multiple failures, the selected error deliberately changes from the first chronological rejection to the first failed submission in input order, as the Manager explicitly requires. It is reported only after all siblings settle. The TypeError/RangeError test uses reversed rejection order and asserts exact object identity and type.
- **take_as_fact:** the bypass and its awaited audit remain inside each admitted operation, so an outstanding bypass audit is drained too. Audit identity, duplicate-key handling, eligibility and narrator text are unchanged. A sibling failure cannot expose retry while that audit remains unfinished. Successful audit/ruling writes are retained even though the aggregate generation fails.
- **Successful first generation:** the map still admits all actions concurrently and preserves submission order. The role, prompts, schema, ruling count, model-call count, bypass suppression and narrator lines are unchanged. There is no serialization, lease, additional request or new timeout. Promise.all already waited for every fulfillment on a successful run; allSettled changes the failure path.
- **Hung provider/latency:** after one action fails, generation intentionally stays generating until the slowest other admitted operation settles. A stalled physical provider request retains its existing AbortSignal.timeout bound (`gateway.ts:330,340`); its rejection is a settlement, after which the aggregate may fail. This delays error delivery relative to fail-fast. The bound is per physical attempt, not an aggregate whole-turn deadline: a parse retry can add another attempt, and the same operation also awaits database/usage/audit writes. allSettled introduces no timeout for those writes.
- **Stale recovery:** the existing owner/GM recovery path still accepts generating/validating turns after updated_at exceeds AI_REQUEST_TIMEOUT_MS + 30,000 (`turns.ts:308,341`), and refuses a healthy request within that window. Thus a lost worker or operation that never settles still has the existing recovery route. Recovery does not cancel the original worker; admitting a second generator while it remains alive retains the previously accepted duplicate-spend tolerance and saved-winner behavior. A multistep generation can exceed the per-request stale threshold; this fix adds no new whole-turn fencing or cancellation guarantee.

### Independent reproducer and regression sensitivity
Adjusted only my own `handoffs/logs/gatekeeper-group8a-review-race.test.ts`: attach an outcome handler immediately, verify both calls started while generation remains pending/generating, release the deferred sibling in finally, await the original error, verify one saved sibling ruling, then retry. The Builder is correct that awaiting rejection before releasing the sibling deadlocks the old test schedule under the fixed implementation.

The adjusted reproducer passes and asserts exactly **three total Gatekeeper calls**, two saved rulings and two public projections. Its three-test total includes two inherited fixture checks.

Independently exercised all three new Builder regressions against a shadow copy of the current engine with fail-fast Promise.all restored, wholly under `handoffs/logs/`. Copied test imports and relative engine imports were redirected to the shadow module; production/test source files were not edited. Successful values were adapted to the settlement mapper so the changed failure-wait semantics were isolated. All three regressions failed at their intended early-settlement/state assertions. A second shadow control using the actual allSettled implementation passed all three with the identical copied test fixture.

The mutation failures were:
- `waits for a deferred sibling ruling before failing, then retries only the failed action`: `expected true to be false` at copied test line 1562.
- `throws the original first-submission error after both failures settle, regardless of rejection order`: `expected 'failed' to be 'generating'` at line 1593.
- `waits for an admitted take_as_fact audit before exposing a sibling failure`: `expected 'failed' to be 'generating'` at line 1620.

### Real checks
All commands ran from apps/web, offline with mocked model/database boundaries.

| Check | Result | Real output |
|---|---|---|
| Focused Gatekeeper, turns, consistency-report and phase-6-exit-criterion files | pass | `npx --no-install vitest run src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/engine/consistency-report.test.ts src/lib/engine/phase-6-exit-criterion.test.ts --configLoader native --pool threads`; exit 0; `Test Files 4 passed (4)`; `Tests 112 passed (112)`; 1.78s |
| Full suite | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 124 passed (124)`; `Tests 1431 passed (1431)`; 4.16s |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`; no diagnostics |
| Adjusted Reviewer reproducer | pass | `npx --no-install vitest run --config ../../handoffs/logs/gatekeeper-group8a-review-vitest.config.mts --configLoader native --pool threads`; exit 0; `Test Files 1 passed (1)`; `Tests 3 passed (3)`; 457ms |
| Fail-fast shadow mutation | expected fail | `npx --no-install vitest run --config ../../handoffs/logs/gatekeeper-group8a-rereview-mutation.config.mts --configLoader native --pool threads -t 'waits for\|throws the original first-submission'`; exit 1; `Test Files 1 failed (1)`; `Tests 3 failed / 80 skipped (83)`; 621ms |
| allSettled shadow control | pass | Same filtered command with `gatekeeper-group8a-rereview-control.config.mts`; exit 0; `Test Files 1 passed (1)`; `Tests 3 passed / 80 skipped (83)`; 594ms |

Reproducer, mutation and control output are retained respectively in:
- `handoffs/logs/gatekeeper-group8a-rereview-reproducer-output.txt`
- `handoffs/logs/gatekeeper-group8a-rereview-mutation-output.txt`
- `handoffs/logs/gatekeeper-group8a-rereview-control-output.txt`

The associated shadow modules, copied tests and configs are also retained under handoffs/logs. Their intentional fail-fast copy is review evidence, not an application change.

### Failed or skipped; next
Only the deliberately restored fail-fast mutation failed in this re-review; its control and all required checks passed. No database/SQL/advisor rerun, builds, network, real providers, paid calls, commits, deletes or hosted promotion. Manager states SQL is unchanged since initial review; the earlier supplied database acceptance evidence still applies. No owner question or gate clearance. Manager can record acceptance and release the claim; later batch tasks remain outside this review.

APPROVE


