# Done note: image privacy group 1 round 2

**By:** Codex Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-image-privacy-group1-round2.md`

## Result
Partly done: F1-F5 source fixes and mocked regressions implemented; 117 focused tests and all 1,318 full-suite tests pass, but required typecheck acceptance fails in two excluded bake-off files. Tasks 1.1/1.2 remain unchecked; independent review and Manager close are pending.

## What was done
Work stayed on the existing non-production branch `docs/interview-showcase`; existing unrelated edits were preserved. No commits or promotion. The round 2 claim is in `handoffs/STATUS.md` and remains retained for independent review.

### Findings, root causes, fixes and regression evidence

| Finding | Root cause and fix | Tests and files |
| --- | --- | --- |
| F1 | Structured transport/HTTP decoding ran outside accounting; HTTP errors fabricated zero charges. `gateway.ts` now catches request/decode failures after actual fetch submission and records the available normalized billing once. HTTP errors keep their existing typed error, including for non-JSON bodies. Admission-hook refusal records no model attempt. Existing request bodies, two-attempt limit, Zod handling, error-appended retry, `beforeAttempt` and `strictRouting` are preserved. | `gateway.test.ts`: `records exactly one failed request for %s` (transport, invalid JSON, billed HTTP error), `does not record a request refused by the evaluation admission hook`. The first three fail before the fix, with zero entries or zero billed values. Existing gateway expectations were not changed. |
| F2 | The video worker sent raw prose, selected a GM-first key and attributed spend to null. It now projects prose through `projectImageContext` with no entities, loads current owner, uses `resolveUserApiKey(ownerId)`, refuses missing owner/owner-resolved key/direct-provider key before generation, and supplies owner usage/budget. It selects only the illustration storage path, never its stored prompt. `generateVideo` now has one accounting path covering submit/decode/result-fetch failures and retains submit billing on later failure. | New `src/inngest/functions/generate-chapter-video.test.ts`: `projects video prose, never reuses the illustration prompt, and charges the current owner`; `refuses a missing %s before a provider call` (owner, owner key, video key). All four fail before the fix. `media-gateway.test.ts`: `records exactly one usage entry for %s` (submit transport, invalid JSON, billed HTTP, billed incomplete, result transport, result HTTP, result bytes); all seven fail before the fix. Added budget refusal/no request/no usage and image transport/invalid-JSON exact-count checks. |
| F3 | Budget was checked once per logical structured call, so its retry ignored newly recorded spend. Admission now runs before each physical structured attempt. | `gateway.test.ts`: `checks the budget again and refuses a retry after billed malformed output exhausts the cap`; fails before the fix, passes with two admission checks, one submitted request, exactly one billed failed entry. The reviewer's unrestricted schema-retry probe now observes two requests/two budgets/two entries. |
| F4 | Disabled prompt generation returned a successful empty array, then overwrote stored prompts. It now returns null internally, completes the claimed queue job with an explicit `skipped: true` outcome, and leaves chapter prompts untouched. | `image-prompts.test.ts`: existing `makes no text or render call when illustration is disabled` now seeds nonempty stored prompts and asserts skipped outcome, no chapter writes and unchanged prompts. Fails before the fix. Phase 8 disabled composition now asserts its original null value remains null. |
| F5 | Regeneration copied stored chapter strings and direct renders read stored image prompts without source proof. Regeneration now invokes fresh projected/Zod-validated text generation from current public prose, writes fresh chapter prompts and enqueues those same fresh strings. A frozen array is registered in an in-memory WeakMap bound to chapter/story; queueing rejects ordinary stored/copied arrays before inserting rows. Only the private inline renderer receives the fresh string from that verified batch. Exported direct render jobs without proof are marked failed with a fixed provenance reason and make no provider call; stored prompt text is never used for rendering. | `chapter-illustration.test.ts`: `regenerates fresh prompts without sending or copying legacy strings`; `refuses an unverified legacy render and records a reason without copying or sending its prompt`; `refuses stored strings at the queue boundary before creating any new row`. `image-prompts.test.ts`: `regenerates through the real projected pipeline instead of sending or copying stored legacy prompts` exercises real prompt generation/queue/render with synthetic GM and legacy-secret sentinels. `image-context.test.ts`: fresh immutable batches bind to chapter/story and copied arrays fail proof. Original direct-render test fails on baseline; replacing only regeneration with the pre-fix HEAD function makes both fresh-regeneration tests and the real-pipeline integration fail. |

Video billing still uses the deployment's existing direct-provider credential, because the existing owner key resolver supplies an OpenRouter key. That resolver is now called for the owner, and both budget and usage use the real owner id; no GM-first or null-payer path remains in the worker. No new provider/key system was invented. Result retrieval is an asset download within the submitted generation attempt, not a second model generation; it does not create an extra usage row or charge admission.

### Files changed in this round
- `apps/web/src/lib/ai/gateway.ts`, `gateway.test.ts`
- `apps/web/src/lib/ai/media-gateway.ts`, `media-gateway.test.ts`
- `apps/web/src/lib/engine/image-context.ts`, `image-context.test.ts`
- `apps/web/src/lib/engine/image-prompts.ts`, `image-prompts.test.ts`
- `apps/web/src/lib/engine/chapter-illustration.ts`, `chapter-illustration.test.ts`
- `apps/web/src/lib/engine/phase-8-exit-criterion.test.ts`
- `apps/web/src/inngest/functions/generate-chapter-video.ts`, new `generate-chapter-video.test.ts`
- `openspec/changes/image-generation-expansion/tasks.md`: short scope/acceptance note only; 1.1/1.2 remain unchecked; groups 2-5 untouched.
- Tracking/evidence: `handoffs/STATUS.md`, this done note, appended history log, round2 logs below. Existing reviewer probe script was executed unchanged.

### Every changed existing test expectation/fixture
- `gateway.test.ts`: no existing expectation changed. New tests added only.
- `media-gateway.test.ts`: no existing expectation changed. New tests added only.
- `image-prompts.test.ts`: disabled test now seeds existing prompts, expects `skipped: true`, zero chapter writes and preserved prompts; this replaces an incomplete no-provider-only assertion. Added a membership mock for the new real regeneration integration; authorization remains exercised by chapter-illustration tests.
- `phase-8-exit-criterion.test.ts`: disabled prompt value changes from `[]` to `null`, preserving its original fixture instead of clearing it. Enabled/publication-isolation assertions are unchanged.
- `chapter-illustration.test.ts`: queue success/failure/key tests supply certified fresh batches to represent the projected generator. Direct success/upload and current-owner success checks now run via fresh inline dispatch; direct unverified jobs intentionally cannot succeed. The owner/key/budget and public-text assertions remain. Regeneration's old reuse expectation becomes fresh-public output and chapter prompt replacement; a missing stored array now successfully regenerates rather than throwing. Its DB double persists chapter prompt updates for that assertion. Owner/GM permission denial remains unchanged. A mocked fresh generator isolates these unit tests; the image-prompts integration runs the real generator.
- `image-context.test.ts`: no existing expectation changed; added proof-binding test.

## Checks
All app commands ran from `apps/web`. Log names below are under `handoffs/logs/` with prefix `2026-11-22-image-privacy-round2-`.

| Check | Result | Output or evidence |
| --- | --- | --- |
| Baseline F1/F3/F4 regressions | expected FAIL, vitest exit 1 | `baseline.log`: `Test Files 2 failed (2)`; `Tests 5 failed / 48 passed (53)`. Four structured accounting/admission failures plus disabled preservation. Hook refusal already passed. |
| Baseline F2/F5 direct render | expected FAIL, vitest exit 1 | `baseline-media.log`: `Test Files 2 failed (2)`; `Tests 8 failed / 25 passed (33)`: seven video accounting cases and one unverified legacy render. |
| Baseline video projection/payer | expected FAIL, vitest exit 1 | `baseline-video.log`: `Test Files 1 failed (1)`; `Tests 4 failed (4)`. |
| Baseline legacy regeneration | expected FAIL, vitest exit 1 | `baseline-regeneration.log`: `Test Files 2 failed (2)`; `Tests 3 failed / 32 skipped (35)`. Temporarily substituted only pre-fix HEAD regeneration function and restored current source in finally. Other current source was retained. |
| Required focused suite plus video worker/engine tests | PASS, exit 0 | `focused-final.log`: `Test Files 8 passed (8)`; `Tests 117 passed (117)`. Includes all six handoff files and both video files. |
| Full suite | PASS, exit 0 | `full-final.log`: `Test Files 124 passed (124)`; `Tests 1318 passed (1318)`. No failing test file in this run. Earlier `full.log` passed 124 files/1313 tests before the final five tests. |
| Typecheck | FAIL, exit 2 | `typecheck-final.log`: `scripts/model-bakeoff.test.ts(219,249): error TS2322: Type 'number' is not assignable to type 'Score'.` and `scripts/model-bakeoff.ts(319,28): error TS2322: Type 'Score' is not assignable to type 'number | null'. Type 'string' is not assignable to type 'number'.` These files are expressly excluded and were not edited. |
| Original reviewer diagnostic script | PASS execution, exit 0 | `probes.log`: HTTP billed 9/2/$0.04 in exactly one failed entry; transport/invalid JSON one request/one failed entry; schema retry two requests/two budgets/two failed entries; image transport/invalid JSON one failed entry each. String stripping alone still does not establish legacy provenance; new dispatch rejects that input instead. |
| OpenSpec | PASS, exit 0 | `openspec-final.log`: `Change 'image-generation-expansion' is valid`. Local CLI via `npx --no-install`; no network. |
| Role/model/branch constraints | Implementation check | No genre/universe/media-type branch or hardcoded model id added at production call sites. Text uses summarizer, render uses illustrator, video uses videographer through existing role resolution. Evaluation hooks and strict-routing body fields are retained; full suite includes bake-off tests. |
| Build/database/network/provider/promotion | SKIPPED as instructed | No app/docs build, database commands, paid calls, real renders, schema changes, live writes, deletes, commits, deployment or activation. |
| Independent review | Pending | Builder did not review/approve its own code. |

## Failed or skipped
Required typecheck currently fails in the two excluded files with the exact diagnostics above; Manager must have the bake-off author settle them and rerun. This job did not widen scope or revert another job's changes. All test files pass on the final observed full-suite run.

An earlier typecheck (`typecheck.log`) failed in this job's new test double: `src/lib/ai/media-gateway.test.ts(207,43): error TS2352` for casting an intentionally partial failing-body response directly to Response. Corrected to `as unknown as Response`; it no longer appears in the final diagnostics.

Two tooling attempts failed: the first video-test write used a project-relative path while already inside apps/web (`FileNotFoundError`); it wrote no file and was corrected to the proper absolute path. The first temporary regeneration-baseline run failed while decoding captured Vitest output with Windows cp1252 (`UnicodeDecodeError`); finally restored source, then the run was repeated using UTF-8 and logged. An initial Next documentation lookup used `.mdx` where the installed file is `.md`; the installed `use-server.md` was then read successfully. No unfinished source replacement remains.

Graphify indexing was skipped: this dispatch is bounded implementation with no existing project graph and prohibits network/paid calls; source/caller tracing was used. No separate index was created. Actual durable exactly-once DB writes are not proven: tests assert one recorder invocation per submitted generation request; existing usage storage can still fail/swallow insert errors. Atomic ledger/idempotency belong to later accounting tasks.

### What remains for task 2.4
No existing prompt/image row was rewritten, deleted, inspected or bulk-regenerated in a database. Existing completed assets and prompt text remain readable as before. Runtime direct render jobs without inline proof now refuse and record a reason; explicit regeneration makes new prompts from current public prose. Proof is deliberately process-local and nonserializable. A crash/restart cannot recover proof, so durable legacy pending-job classification, reviewed provenance markers, lifecycle migration, review-required states, and authorized stored-content inventory/remediation still belong to task 2.4 (plus durable render jobs in 4.2). No date, marker stripping or text equality is treated as proof. The new pure minting helper is called by the projected generator; it is internal source trust, not a public endpoint or persisted owner approval.

Publication remains independent: only successful fresh generation updates chapter image_prompts; failed/disabled generation leaves them untouched; rendering errors affect their own image rows and the video job affects its own video row. No publication caller was added or changed.

## Questions for the owner
- None needed for these source changes. Per-run approval for real rendering remains required; none was requested or performed in this unattended run.

## Review
**Reviewer:** Pending independent Reviewer/Manager assignment.
- No self-review, acceptance, gate clearance or promotion.

## Next
Manager: have the bake-off author resolve the two type errors, rerun typecheck, then dispatch independent review of F1-F5 with these logs. Mark tasks 1.1/1.2 complete only after acceptance, release claims on close, and carry durable provenance/legacy cleanup to task 2.4. No further implementation was started.


## Round 3 - F5 proof issuance and single-use dispatch (2026-11-22)

**Result:** Scoped F5 fix implemented and ready for independent re-review. Final focused checks and typecheck pass. The latest full suite fails in three files outside this round's scope during the concurrent turn/moderation work. F1-F4 remain closed per the Manager; no changes to their implementations were made.

### Root cause and fix
The exported `projectGeneratedImagePrompts` helper could register arbitrary caller strings without executing text generation, and its WeakMap entry survived dispatch. Identity/freeze checks established neither fresh generation nor single use.

- Removed the arbitrary-string issuing helper and proof map/checker from `image-context.ts`. Its runtime exports are now only the three existing projection helpers.
- Moved the private WeakMap to `image-prompts.ts`. The only issuing operation (`projectedPrompts.set`) is inline at the successful end of `generatePrompts`, after current chapter/entity projection, owner/key resolution, the real `callStructured` call using `imagePromptResultSchema`, and render-text projection. The fresh batch is frozen before registration. There is no exported function that certifies caller-supplied strings. `generatePrompts` accepts chapter/story ids and always performs fresh projected generation; a third caller-supplied legacy-array argument cannot become its output/proof.
- Exported only the consuming check for dispatch. It verifies batch identity and chapter/story, then synchronously removes proof. Ordinary arrays, copies, foreign chapter/story batches and used batches fail.
- `queueChapterIllustration` consumes proof before database reads, inserts or rendering. This makes sequential and concurrent replay fail, including after provider failure or later disabling illustration. A failed or disabled dispatch cannot be retried with the same proof. Rejected queues log `chapter illustration refused` with chapter/story ids and the fixed reason `Image prompt provenance is unverified or already consumed; generate fresh prompts from public prose.`, then throw. No prompt text is logged and no row/provider call is created by that refusal. This is a server diagnostic, not a new durable job/ledger record. Direct row rendering still records its existing provenance refusal on the image row and makes no provider call.

### Tests and changed fixtures
- `image-prompts.test.ts`: `does not expose a way to certify legacy strings through the exported surface` tries the reviewer's old exported mint if present, asserts it is absent in both modules, checks the generation module's exact export surface, tries consuming a legacy array, and confirms repeated ordinary-array dispatch is refused/logged with zero image rows or renders.
- `issues proof only after fresh projected generation and consumes it on the first dispatch` calls the real generator with an extra legacy argument, observes one fresh text call and an immutable fresh result, renders it once, then observes logged replay refusal and zero additional image calls/rows. An exported direct-row rerender also returns a recorded provenance failure without another call.
- `allows only one of two concurrent dispatches of a fresh batch` asserts one fulfilled/one rejected dispatch, one image/provider call and one refusal diagnostic.
- `binds generated proof to its chapter/story and refuses copied arrays` preserves the previous binding/copy coverage using the actual generation path rather than a public mint.
- `chapter-illustration.test.ts`: `consumes a batch even when its first render fails, refusing another dispatch`; `refuses a used batch with a recorded reason even after illustration is disabled`.
- Existing chapter-illustration fixtures no longer mock the generator or mint certificates. They run real `generatePrompts` with a mocked structured gateway that validates the synthetic response against the supplied schema. Renderer-only payer assertions clear generation's recorded attribution before dispatch, preserving their original renderer checks. The missing-render-key test obtains its fresh batch before clearing the key, so it still verifies render refusal. The disabled-queue fixture obtains a legitimate batch while enabled and then disables before dispatch; it still expects no image row. Regeneration's fresh-output and authorization expectations remain intact.
- `image-context.test.ts` replaces the public-mint-based proof test with an exact projection-only export-surface assertion. Binding/copy coverage moved to the real-generation test above.

### Actual check output
Commands ran from `apps/web`; log paths are under `handoffs/logs/`.

| Check | Result | Real output |
| --- | --- | --- |
| New F5 regressions on pre-fix source | Expected FAIL, exit 1 | `2026-11-22-image-privacy-round3-baseline.log`: `Test Files 1 failed (1)`; `Tests 3 failed / 18 skipped (21)`. Exposed mint, sequential replay and concurrent replay all fail. |
| Focused image checks: gateway, media-gateway, image-context, image-prompts, chapter-illustration, phase-8-exit-criterion; `--configLoader native --pool threads` | PASS, exit 0 | `2026-11-22-image-privacy-round3-focused-final.log`: `Test Files 6 passed (6)`; `Tests 108 passed (108)`. |
| `npm run typecheck` | PASS, exit 0 | `2026-11-22-image-privacy-round3-typecheck.log`: `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Latest `npm test -- --configLoader native --pool threads` | FAIL, exit 1 | `2026-11-22-image-privacy-round3-full.log`: `Test Files 3 failed / 121 passed (124)`; `Tests 23 failed / 1333 passed (1356)`. Failing files: `src/lib/engine/turns.test.ts` (20), `src/lib/engine/deadlines.test.ts` (2), `src/lib/engine/exit-criterion.test.ts` (1). Turns failures: `TurnStateError: Turn turn-1 is open: moderation_pending; another attempt may be running.` at `completeModeration`, `turns.ts:624`. Deadline and Phase 5 exit checks: `expected +0 to be 1` for `outcome.locked`. All six focused image files pass in this full run. |

An earlier full run before the final disabled-replay test passed 124 files / 1,355 tests (exit 0, observed tool output at 14:19:06). The latest run above is the reported final result; the earlier green result does not supersede its failures. No changes or fixes were attempted in the concurrent job's files.

One intermediate fixture edit used a project-relative path while the shell was already in apps/web and failed with `FileNotFoundError`. It wrote no file. The immediately following intermediate focused run failed 9 old chapter-illustration tests because their obsolete mint/mock fixture had not yet been replaced (`No "consumeProjectedPromptProvenance" export is defined on the "@/lib/engine/image-prompts" mock`). The corrected edit ran from the project root, replacing that fixture with real generation; all focused tests now pass. The intermediate output is retained in `2026-11-22-image-privacy-round3-focused1.log`; the subsequent passing run is in `focused2.log` and final output above.

### Scope, limitations and return
Only these application files were changed in Round 3: `apps/web/src/lib/engine/image-context.ts`, `image-prompts.ts`, `chapter-illustration.ts`, and their three test files. Evidence consists of this appended section and round3 test logs. No STATUS/task/spec/history changes were made in this round. `turns.ts`, `turn-state.ts`, `moderate.ts`, their tests and all other jobs' files were left untouched. No migration, database commands, model calls, network, build, deletes, commits, activation or promotion. The original reviewer probe script was read, not edited; its arbitrary-mint operation is now absent from the exported surface and is covered by the new regression.

Proof remains process-local and deliberately fails closed on restart or any consumed-dispatch retry; durable provenance/recovery stays in tasks 2.4/4.2. No durable accounting or recovery claim is added. Existing stored prompts/assets remain untouched. The generation path and render dispatch remain after publication; no publication path was changed.

**Owner questions:** None. **Independent review:** Pending; Builder has not reviewed or approved this change. Manager should obtain bounded F5 re-review and let the concurrent turn/moderation author settle the three full-suite failures before final acceptance. No gate was cleared.
