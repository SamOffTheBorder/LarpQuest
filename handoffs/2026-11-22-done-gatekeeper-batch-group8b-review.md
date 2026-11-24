# Done note: Gatekeeper batch group 8b review

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-gatekeeper-batch-group8b.md`

## Result
Done: independent review completed; **CHANGES NEEDED** for one identity-contract owner decision. All required application checks pass.

## What was done
- Read shared/project instructions, Builder brief and return, part 1 return and final approved re-review, D3a, Gatekeeper delta spec, tasks 8.2/8.4, scoped implementation/tests and documentation.
- Compared implementation, existing tests and docs with `handoffs/logs/group8b-before/`, rather than treating unrelated uncommitted changes as this job's work.
- Traced exact coverage, ID mapping, persistence, gateway retries/budget/usage, settings authorization, bypasses and failure settlement. Read the existing SQL writer for privacy evidence; did not execute SQL.
- Added an offline identity reproducer and config under `handoffs/logs/group8b-review-sibling*`. It copies the Builder's fake database/gateway fixture, redirects relative Gatekeeper imports, and appends one review case; no application/test source was modified.
- Wrote this note and appended review status/history under `handoffs/` only.

## Review
**Reviewer:** Codex, independent Reviewer session; reviewed the Builder's output, not code authored in this session.

### R1 — P2, owner-decision: batch-visible sibling inputs escape saved-ruling identity

`apps/web/src/lib/engine/gatekeeper.ts:154` hashes only an action's own stable parts and the private/suppression flags. `gatekeeper.ts:212` combines all actions' proposal/entity parts into one prompt, then `gatekeeper.ts:262` sends it in one request. Other actions, their entities, ordering and the batch-only instruction are absent from that action's hash. The prompt does not explicitly require independent adjudication or prohibit relying on sibling proposals.

For example, A proposes entering through a door B proposes opening. A's ruling can be made in the presence of B's proposal. After a failed generation, B can be edited to seal the door while A's own inputs stay unchanged; A is reused without a call, and only B is adjudicated again. A later partial retry can likewise evaluate a different subset. Cross-mode reuse also deliberately retains rulings made with different prompt shapes. Exact ID coverage prevents mechanical misattribution but cannot establish semantic independence.

The review reproducer verifies B's original proposal is in the first batch prompt, changes only B, then observes two total calls and just **one** saved A revision under its original hash. Its stronger expectation that A receive a second revision fails: `expected [ { story_id: 'story-1', …(11) } ] to have a length of 2 but got 1` at `handoffs/logs/group8b-review-sibling.test.ts:577`. This establishes input omission/reuse, not that a real model produced a wrong verdict; no provider was called.

This is a conflict within binding decision 5: keeping identical per-action hashes and cross-mode reuse is implemented, but the additional promise that the hash covers everything determining a batch ruling is stronger than this design provides. Do not silently add sibling hashes: that would change the Manager's required reuse behavior.

**Recommendation:** obtain explicit acceptance that rulings are independent per-action decisions and are committed even when siblings later change. If accepted, make that limitation explicit in the batch instructions/docs and add a regression that deliberately retains A after B changes; stop describing the hash as covering all possible batch influences. If sibling-dependent adjudication is intended, the Manager needs a revised snapshot/invalidation and cross-mode reuse contract before a Builder changes identity. No implementation fix was made by this Reviewer.

No other fix-now findings.

## Answers to the handoff questions

1. **Switch off:** absent and explicit `per_action` stay on the original `evaluateTurnProposals` branch. The before-image diff leaves that branch intact. `evaluateProposal` is factored into preparation/finish/persistence but retains prompt parts, hash expression, role/schema, usage wrapper, fallback and RPC arguments, with mode `per_action`. Before-image comparisons show existing Gatekeeper and turn test assertions unchanged; fixture additions route batch responses and default config remains null. Existing first-generation prompt/usage/hash tests pass. Batch schema bounds do not affect this branch.

2. **Coverage:** `gatekeeper-batch-schema.ts` combines a server-ID enum, exact array length, strict root/entry objects and uniqueness refinement. Missing, duplicate, foreign (including another batch/turn), extra and unknown entries fail the gateway's schema parse before any save. A partially valid response cannot partly save. `gatekeeper.ts:281` additionally parses all mapped verdicts through the per-action schema before starting writes. A later storage failure can leave other valid entries saved, intentionally reusable.

3. **Attribution:** each ID/proposal/compact entity group is emitted together, with shared universe/progression context once. A Map keyed by submission ID restores prepared/submission order, so shuffled output cannot redirect a ruling by array position. Each untrusted section uses the existing nonce fencing helper. The shared progression model remains trusted as in part 1. New batch invocations render fresh fences; the unchanged gateway's structured retry reuses the original prompt's fences and adds a freshly fenced rejected response. There is no new guarantee of refreshed original fences on its second physical attempt. Semantic confusion by a model is not ruled out by structural mapping; see R1.

4. **Identity:** hashes match per-action mode exactly and tests exercise reuse in both directions. Siblings and batch instructions escape that identity. R1 needs an explicit contract decision; the current coupling test verifies own stable parts, not semantic independence from the rest of a batch.

5. **Failures and count:** only `StructuredOutputError` selects per-action fallback for that chunk, with mode `per_action_fallback`. Per-action parse exhaustion still produces the visible FALLBACK verdict. Transport/auth/timeout/budget errors propagate without per-action fallback; no ruling is saved for that failed batch. Preparation, saved-projection repairs, batch saves and fallback operations are drained before failure reaches generation; take-as-fact audits settle before model admission. Successful siblings remain reusable. Worst case for one generation attempt with all actions unfinished is **10 physical Gatekeeper requests for 4 actions** (2 batch + 4 x 2 fallback), and **22 for 9 actions** (4 batch + 9 x 2 fallback). Successful first attempts take 1 and 2 respectively. Counts exclude moderation/other roles and unbounded whole-turn retries/stale-worker overlap. Each retry can repeat up to two invalid attempts per still-unfinished chunk, not merely two across a nine-action turn. The ninth singleton uses the batch schema because the original pending count exceeds one; this is consistent with the binding rule to partition two-or-more pending actions into chunks of at most eight. It adds no successful-call count, but that singleton has batch bounds and can incur two extra batch attempts before fallback compared with a per-action remainder.

6. **Usage/budget:** the batch passes the existing recorder/guard directly to unchanged `callStructured`, role `gatekeeper` and captured config. The gateway checks budget before each physical attempt and logs success, billed invalid output and submitted failures; no invented per-action rows. A shared batch uses the first action's recorder/guard, which has the same story/user as all actions constructed by the turn caller. Existing gateway tests cover the real accounting loop; generation fakes simulate it and are not independent proof of billing.

7. **Privacy/provider:** the unchanged atomic writer receives `p_private_context`; its SQL lines 88–91 enforce the fixed sentence and null limits/alternative/cost for member-readable proposals. Batch narration receives full internal rulings in original order; the privacy generation test verifies the fake projection. No new prompt-storage/member read path appears here. Compared with the sum of separate prompts, the provider gets the same eligible proposal/entity and shared rules content, plus submission IDs/batch instructions, combined in one request and with shared content deduplicated. Combining them allows cross-action influence (R1); it introduces no additional GM-rule source. Real SQL/privacy enforcement was not re-executed in this review.

8. **Settings:** `updateStoryModelConfig` rechecks owner/GM membership (`stories.ts:235`). Players cannot set the switch. Strict schema rejects unknown values/keys; the UI defaults off. Profiles retain `passes`; tier clearing retains it when the switch field is absent or posted unchanged. Posting off clears the key. A legacy config round-trips without insertion. The generation branch reads the loaded context config once; the settings-change-between-chunks regression passes.

9. **Test sensitivity (source inspection, not executed mutations):** removing all coverage checks breaks schema tests `rejects missing/duplicate/foreign/extra` and the malformed generation test, whose empty array would no longer cause fallback. Removing just uniqueness is caught by `rejects duplicate`; the generation invalid-empty case would not catch that narrower mutation. Allowing fallback for transport breaks adapter `propagates batch transport without fallback or saves` and generation `transport fails retryably without fallback or saves, then batches again on retry`. A different batch hash breaks `batches only two unsaved actions of four, and shares reuse across modes`, generation `reuses saved %s rulings after switching modes`, and the explicit hash equality in `renders all batch content from the individually hashed parts with fresh fences`. Turning the absent-mode default on breaks existing multi-action generation/per-action expectations (for example the deferred-sibling tests expecting two independent calls); explicit-per_action cross-mode tests alone would not catch an absent-only default mutation. Existing tests do **not** catch R1: the batch system prompt assertion derives its expected value from the same batch helper, and all batch hash assertions intentionally cover only the individual parts. The review reproducer exposes that gap.

10. **Docs/tasks:** runtime docs accurately describe opt-in mode, chunking, same hashes, fallback and projections, subject to R1's overly broad identity implication. Historical D3a/spec/task text still mentions a lease, dice tuples, durable fallback and a differently named SQL fixture. Binding part 1/part 2 handoff amendments explicitly supersede those requirements; these are not omissions to implement in this job. The Builder was authorized to change only the two task checkboxes. Manager should reconcile historical wording in a separately scoped spec pass. No added genre, universe or media-type branch, or hardcoded model ID, found in this delta.

## Checks
Commands ran from `apps/web` unless noted. Model and database boundaries were mocked.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Required five focused files | pass | `npx --no-install vitest run src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads`; exit 0; `Test Files 5 passed (5)`; `Tests 214 passed (214)`; 829ms |
| Full suite | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 125 passed (125)`; `Tests 1487 passed (1487)`; 4.08s; `handoffs/logs/group8b-review-full.txt` |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`, no diagnostics; `handoffs/logs/group8b-review-typecheck.txt` |
| Review sibling-identity reproducer | fail (stronger identity requirement) | `npx --no-install vitest run --config ../../handoffs/logs/group8b-review-sibling.config.mts --configLoader native --pool threads -t 'review:'`; exit 1; `Test Files 1 failed (1)`; `Tests 1 failed / 34 skipped (35)`; 259ms; expected two A revisions, got one. `handoffs/logs/group8b-review-sibling-output.txt` |
| Before-image comparisons | complete | `git diff --no-index` returned 1 when files differed, as expected; reviewed scoped additions and unchanged legacy assertions |

## Failed or skipped
- The review reproducer fails on the stronger sibling-sensitive identity expectation described in R1; application suites have no failing files. Its 34 inherited cases were deliberately filtered out, having already run in the required focused/full checks.
- One batched source-read command initially failed before execution because PowerShell does not accept Bash brace path expansion: `Missing argument in parameter list.` Retried with explicit paths successfully. No file mutation resulted.
- Graphify has no existing `graphify-out/graph.json`. Index creation/install was skipped to honor the handoff's writes-only-under-handoffs and no-network boundaries; used direct source tracing.
- No application/docs build, Supabase/database/advisor command, model/provider/network call, paid generation, commit, deletion, promotion or source/spec/config edit. No mutation-testing run or real-model demonstration of sibling influence. OpenSpec validation was not rerun: not in this Reviewer's required commands; Builder reports it passed.

## Questions for the owner
- R1: May a saved action ruling made with sibling proposals in its batch remain committed when those siblings later change, disappear from the unfinished subset, or are evaluated separately? Recommendation: explicitly accept independent per-action commitment semantics, with clear prompt/docs and a regression, if cross-mode reuse remains the priority. Otherwise the Manager must revise the identity contract.

## Next
Manager should return a concrete contract decision for R1 and scope any prompt/docs/test or identity work to a Builder. Retain the existing build claim pending acceptance; this review does not clear any owner gate or authorize default activation.

**CHANGES NEEDED — R1 (P2, owner-decision): sibling context is visible to the batch but excluded from saved-ruling identity.**

## Re-review 1

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-22  
**Brief:** Manager follow-up in this review session; binding decision in `handoffs/2026-11-22-builder-gatekeeper-batch-group8b-round2.md`; Builder's Round 2 return in `handoffs/2026-11-22-done-gatekeeper-batch-group8b.md`.

### Result and findings

**R1 CLOSED. No new findings or owner questions.** The Manager explicitly chose independent per-action adjudication and retention when siblings change. This resolves the earlier contract question. The batch instruction, regression and documentation implement that decision. This section supersedes the initial CHANGES NEEDED verdict; earlier findings and evidence remain as history.

- **Batch-only instruction:** `apps/web/src/lib/engine/gatekeeper.ts:217` appends the full independence instruction only in `gatekeeperBatchPromptParts`. It requires each action to be ruled on as if alone, against rules/canon/its own entity; forbids another proposal from changing its verdict/limits/reasoning or being referenced in its reasoning; assigns combination to the narrator. The shared system prompt and per-action rendering are unchanged. Independently compared the shared prompt/prompt-parts source and hash expression against the part 1 before-image: both identical. No sibling content or batch-only instruction was added to the hash.
- **Literal test:** `gatekeeper.test.ts:478`, `requires independent batch rulings without changing the per-action request bytes`, uses a complete literal expected instruction, not the prompt-producing helper. It checks that the actual batch request contains that text and a subsequent per-action request does not. It also checks the per-action system against a frozen SHA-256 and its normalized user prompt against literal expected bytes. Comparing this file to the retained first-review fixture shows only this added test; existing assertions were not weakened.
- **Four-action contract regression:** `apps/web/src/lib/engine/turns.test.ts:1830`, `keeps three independent batch rulings when one sibling action is edited after a failed turn`, generates four batch rulings, fails at the narrator, edits one submission through the engine, then retries. It asserts exactly one additional Gatekeeper call, the per-action request for the edited proposal, a new hash/revision only for that action, exact original rows with one revision for the other three, unchanged narrator lines for those three, and five total ruling/projection rows. This states and tests the approved persistence contract; it does not claim to prove real-model semantic independence.
- **Accurate comments/docs:** `gatekeeper.ts:209` now distinguishes own-input identity from neighbouring-text influence. `docs/docs/architecture/validation-gatekeeping.md:224` explicitly excludes siblings and the batch-only instruction from the hash, explains unchanged-ruling retention after sibling changes/removal/separate evaluation, and acknowledges possible model influence despite the instruction as a reason batching remains opt-in. The Builder's Round 2 note makes the same distinction. The obsolete broad identity interpretation in this review's initial section is superseded by this decision.
- **Other changes:** within the scoped files, the Round 2 runtime delta is instruction text and its explanatory comment. The other changes are the two new tests, architecture documentation and Builder return/evidence. No changes found to hashing, per-action prompt behavior, schemas, fallback, settings or generation implementation. The original broader batch implementation remains as reviewed previously. This dirty workspace has unrelated work; this conclusion concerns the scoped delta, not authorship of every workspace change.

### Real checks

All commands ran from `apps/web`, with model/database boundaries mocked. Outputs are retained under `handoffs/logs/`.

| Check | Result | Real output / evidence |
|---|---|---|
| Focused five files | pass | `npx --no-install vitest run src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads`; exit 0; `Test Files 5 passed (5)`; `Tests 216 passed (216)`; 2.38s; `group8b-rereview1-focused.txt` |
| Full suite | pass | `npm test -- --configLoader native --pool threads`; exit 0; `Test Files 125 passed (125)`; `Tests 1489 passed (1489)`; 4.77s; `group8b-rereview1-full.txt` |
| Typecheck | pass | `npm run typecheck`; exit 0; `tsc --noEmit`, no diagnostics; `group8b-rereview1-typecheck.txt` |
| Original sibling reproducer, unchanged | expected fail by design | `npx --no-install vitest run --config ../../handoffs/logs/group8b-review-sibling.config.mts --configLoader native --pool threads -t 'review:'`; exit 1; `Test Files 1 failed (1)`; `Tests 1 failed / 34 skipped (35)`; 262ms. At copied test line 577: expected two unchanged-action revisions, got one. Output: `group8b-rereview1-sibling-output.txt` |

### Failed or skipped; next

The old sibling reproducer intentionally still asserts the opposite, superseded contract and therefore fails. **It is not a defect or acceptance failure.** It was left intact; the new four-action regression asserts the approved contract. No application test or typecheck failed. The 34 inherited reproducer cases were filtered out; their current source equivalents ran in the focused/full suites.

No builds, database/Supabase commands, network/provider calls, paid generation, commits, deletes, promotion or source/spec/config writes in this re-review. Writes stayed under `handoffs/`. No real-model independence claim and no default activation or owner gate clearance. Manager can record acceptance and release the build claim.

APPROVE
