# Done note: image privacy group 1

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-image-privacy-group1.md`

## Result
Partly done: all scoped code is implemented and the 52 image checks, typecheck and OpenSpec validation pass; final full-suite acceptance is blocked by concurrent out-of-scope bake-off failures. Independent review is pending.

## What was done
- Added the sole image input projection in `apps/web/src/lib/engine/image-context.ts`, with coverage in `image-context.test.ts`.
- Routed existing prompt generation and queue processing through that projection in `apps/web/src/lib/engine/image-prompts.ts`. Chapter lookup is constrained by chapter AND story. Entity reads select only id/story/name/type, only for touched ids; an empty touched list makes no entity query. The projection checks same-story membership again even if a service/mocked query returns an unrelated entity.
- The prompt writer declares `summarizer`; rendering continues to resolve `illustrator` inside `media-gateway.ts`. Both call sites resolve the current owner's user key with platform fallback via `resolveUserApiKey`, rather than the GM-first story-key resolver, and pass the owner's real id to both usage recorder and budget guard. Missing owner/key refuses dispatch. Illustration off skips text generation and refuses a previously queued render.
- Applied the same module's GM-note stripping to new prompt output before chapter persistence, to prompts before inserting new image rows (including regeneration), and immediately before rendering. It rejects a prompt containing only recognized GM notes.
- Preserved the gateway's typed `StructuredOutputError` after its one schema retry instead of converting it to a plain Error. The worker still records the failure without changing publication fields.
- Fixed `media-gateway.ts`: every submitted image attempt reaches one usage recording path, including HTTP failures with billing metadata, missing image, unsupported remote image URL, transport failure and invalid JSON. A remote URL is not fetched; billed usage is recorded as failed before `MediaGenerationError` is thrown. Video transport was not changed.
- Added privacy, payer, disabled/key/owner refusal, owner-change, billed-text-retry and billed-image-failure checks. Adapted the existing Phase 8 composition test to the required disabled behavior and owner attribution.
- Added a claim to `handoffs/STATUS.md`; it remains pending independent Manager/Reviewer close. Work stayed on the existing non-production branch `docs/interview-showcase`; no git metadata changes or commits.

### Root causes
1. F2 privacy: the image worker serialized raw chapter prose and arbitrary `entities.data`, without the narrator's existing GM-note stripping. Its `touchedIds.size === 0 || ...` filter also selected the whole story for an empty list. Generated text could then copy private material into member-readable prompts and external render requests.
2. Attribution/budget: the text call used the image role, and both image call sites supplied null payer ids. Null attribution excluded the real owner from user-cap enforcement. The story-key resolver could select a GM key while an owner was expected to pay.
3. Billed failure: inline-image decoding ran before usage recording. A remote URL threw a plain Error, bypassing the usage write even when the payload carried an actual charge.

### Projection and field-visibility decision
Included: cleaned chapter prose and the id/name/type of touched same-story entities. Names and types are member-visible in the entity list/detail pages. Render strings are cleaned with the same existing reader.

Excluded: the entire entity `data` object, including schema-declared fields, nested values and unknown extra fields. No rule, private canon, exception, submission, private-universe row or reference image is read or supplied. `schema.ts` base fields have key/label/required/type but no audience annotation. `EntityStateView` renders arbitrary entries, and the actions/persistence layer provide no reliable field audience filter. A schema label or field's appearance on that unfiltered page cannot establish explicit public approval. Therefore this implementation uses the handoff's conservative fallback and invents no visibility convention. Visual traits remain available when present in public prose; unknown entity fields do not cross the boundary.

### Files changed
Application/test files:
- `apps/web/src/lib/engine/image-context.ts` (new)
- `apps/web/src/lib/engine/image-context.test.ts` (new)
- `apps/web/src/lib/engine/image-prompts.ts`
- `apps/web/src/lib/engine/image-prompts.test.ts`
- `apps/web/src/lib/engine/chapter-illustration.ts`
- `apps/web/src/lib/engine/chapter-illustration.test.ts`
- `apps/web/src/lib/engine/phase-8-exit-criterion.test.ts` (existing image composition regression; required fixture/disabled expectation updates)
- `apps/web/src/lib/ai/media-gateway.ts`
- `apps/web/src/lib/ai/media-gateway.test.ts`

Tracking/evidence: `handoffs/STATUS.md`, this note, appended `handoffs/history/done-notes-log.md`, and this run's `handoffs/logs/2026-11-22-image-privacy-*.log` files. No other worker's changes were reverted. `tasks.md` 1.1/1.2 remain unchecked pending clean full-suite acceptance; groups 2?5 remain untouched.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Privacy test fails on original code | pass: expected failure reproduced | Temporarily loaded the original HEAD version of this job's originally clean `image-prompts.ts`, ran only the new sentinel test, and restored the implementation in `finally`. Exit 1: `Test Files 1 failed (1)`; `Tests 1 failed / 15 skipped (16)`. Assertion received `SECRET_NOTE`, `SECRET_FIELD`, `PRIVATE_CANON`, `UNKNOWN_FIELD` and `FOREIGN_ENTITY`. Full output: `handoffs/logs/2026-11-22-image-privacy-baseline.log`. No provider/database/network call. |
| Final focused image suite | pass, exit 0 | Five files, `Test Files 5 passed (5)`; `Tests 52 passed (52)`. `image-privacy-focused-final.log`. |
| No GM-only content through text/storage/render | pass | `excludes GM/private/unknown-field sentinels from intercepted text, stored and rendered prompts`: model mock echoes the entire input so a leak propagates observably; assertions cover actual text-call input, chapter prompts, new image rows and actual `generateImage` arguments. Real chapter-illustration code runs with mocked provider/storage. |
| Required projection scenarios | pass | `No GM-only content in image prompt: removes notes and private entity fields`; `Empty touched ids: sends prose only, never every entity`; `Unknown visibility: excludes all data because current schemas have no reliable public annotation`; `refuses an entity from another story even when its id is touched`; `excludes untouched same-story entities`. Worker test also asserts empty ids cause zero entity reads. |
| Text role and real owner payer | pass | `declares summarizer and uses the current owner key, usage and budget for text and render`; checks both payer factories and key resolution with `new-owner`. |
| Renderer role resolution | pass | Existing `resolves the illustrator role, decodes the image, and records usage` checks custom configured model and illustrator usage. No model id was added at a call site. |
| Missing owner/key, disabled flag, owner change | pass | `refuses text and render when the story owner is missing`; `makes no text or render call when illustration is disabled`; `refuses a queued render when the owner is missing without calling the provider`; `refuses a queued render if illustration was disabled after queueing`; `rechecks the current owner and charges their key, usage and budget`; missing-API-key tests for text and render. |
| Per-attempt text failure usage | pass | `records the owner and summarizer usage on both billed malformed-output attempts`: real `callStructured`, fake HTTP responses, injected recorder. Two entries, each owner-1 / summarizer / 9 prompt tokens / 2 completion tokens / $0.02 / failed; typed error after exactly two attempts. |
| Billed image failure usage, including remote URL | pass | Parameterized `records actual failed usage before typed failure for %s` covers remote URL, missing image and HTTP 400. Each uses real media gateway with fake HTTP: one request and exactly one illustrator usage entry with 23 prompt tokens / 7 completion tokens / $0.04 / failed, then `MediaGenerationError`. |
| `npm test -- --configLoader native --pool threads` | fail on final broader run | Latest full run: `Test Files 1 failed / 122 passed (123)`; `Tests 27 failed / 1251 passed (1278)`; exit 1, bake-off only. Full log: `image-privacy-tests-acceptance2.log`. Earlier clean run before the two final key-refusal tests: `123 passed`, `1277 passed`, exit 0 (`image-privacy-tests-final.log`). |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. Final output: `image-privacy-typecheck-acceptance2.log`. |
| Genre/universe/media conditional and hardcoded model checks | pass, source check | New logic filters story/touched ids, rejects unavailable payer/key/disabled illustration and strips recognized notes. Models resolve from configured roles. No genre, universe or media-type branch or call-site model string added. |
| Existing image tests | pass after documented updates | All five image files pass, including the existing Phase 8 composition checks. Changes to expectations/fixtures are listed below. |
| `npx openspec validate image-generation-expansion` | pass, exit 0 | Local CLI (`--no-install`): `Change 'image-generation-expansion' is valid`; `image-privacy-openspec.log`. |
| Independent review / build / database / paid renders | skipped | Assigned to Manager/Reviewer or expressly prohibited by the handoff. No activation, live writes, database commands, model calls, network calls, migrations, build, commits or deletes. |

### Existing expectation changes
- `phase-8-exit-criterion.test.ts`: disabled illustration expects `[]` prompts rather than generated prompts, because the required disabled path now makes no text call. Enabled/publication-isolation expectations are unchanged. Fixtures now provide owner id and mock owner-key resolution.
- `chapter-illustration.test.ts`: direct-success and regeneration-success tests explicitly enable illustration; queued renders now recheck the flag. Their successful image expectations are unchanged. Fixture supplies owner id and owner-key resolver.
- `image-prompts.test.ts`: malformed-output expectation now matches the original typed gateway error (`failed validation`) instead of a wrapper's `unparseable` string. Fixture opts in and supplies owner id; no prior success assertion on raw private entity data was retained or weakened.
- No expectation was broadened to permit private input. New projection tests explicitly assert the narrower public input.

## Failed or skipped
The original-code sentinel failure is intentional regression evidence, not an unresolved implementation failure. Two early focused runs of the new real-text-gateway test failed because its test double omitted a timeout (`The "delay" argument must be of type number. Received undefined`) and then reused one consumed Response (`Body is unusable: Body has already been read`). The test double now supplies a timeout and a fresh Response for each attempt; all image tests pass.

The first complete suite run failed four Phase 8 composition tests: disabled illustration expected generated prompts, and enabled fixtures lacked `owner_id` (`Image prompt generation requires a story owner.`). The necessary existing image test updates above fixed them; the next suite passed 123 files / 1277 tests.

A later full run crossed concurrent tier edits and failed six tests in `settings-actions.test.ts`: for example `expected 'openrouter/free' to be 'custom/writer'`, with `Tests 6 failed / 1273 passed (1279)`. That output is retained in `image-privacy-tests-acceptance.log`; those files were not edited by this job. Their mtime and subsequent expectations changed during this run. The next full run had no tier failures, but failed 27 bake-off tests with `Invalid known-answer scoring: summarizer-1` and `expected ... to have a length of 24 but got 25` (`image-privacy-tests-acceptance2.log`). Bake-off files are explicitly excluded by this handoff, so no fix or rollback was attempted there. Typecheck and the final five-file image suite pass in that tree.

Real database insert persistence is not exercised: usage entries and provider responses are mocked; existing usage recorder remains responsible for inserting `usage_log`. Its existing behavior logs/swallow insert errors, so these tests prove call-path attribution and attempt recording, not database availability or exactly-once durable accounting. Unique attempt ids/reservations belong to the later accounting tasks.

No build, SQL/database inspection, stored-row cleanup, paid model/image calls or independent self-review was performed.

### Already-stored prompt report (report only; no rows inspected or changed)
Before this repair, both `chapters.image_prompts` and `chapter_images.prompt` may contain copied GM-note bodies, private canon copied into prose/entity data, hidden fields, or unrelated entity descriptions selected when touched ids were empty. Completed, failed and queued rows can all retain such text. Raw-source exposure was deterministic; whether a real model copied it into any specific stored row is UNKNOWN because this run did not query the database or call a model.

The Manager can inventory all candidate rows with read-only SQL in an authorized database session. Avoid copying prompt contents into shared logs:

```sql
select id as chapter_id, story_id, published_at
from public.chapters
where image_prompts is not null and image_prompts <> '[]'::jsonb
order by published_at, id;

select id as chapter_image_id, chapter_id, story_id, status, created_at
from public.chapter_images
where prompt is not null
order by created_at, id;
```

Treat every listed legacy prompt as potentially affected; no creation date proves safe input provenance. Searching for the literal `GM note` is insufficient because generated output could paraphrase it or drop the marker. Review content only in an owner/GM-authorized private session, compare the recognized notes/entity sources privately, and keep row ids/status in the handoff. Stripping recognized notes at render time cannot recover an unmarked secret already embedded in an old generated prompt. Existing manual regeneration reuses such legacy strings; it now strips explicit note paragraphs but cannot certify their semantic safety. Provenance migration/review-required handling remains task 2.4, outside this dispatch. Do not treat this code repair as clearance to bulk rerender legacy prompts.

### Spec details outside this group or unavailable in current schema
- No reliable member-visible entity field metadata exists; all data fields are excluded, as the handoff authorizes. No schema/visibility annotation was invented.
- Current legacy jobs have no captured payer/key/config snapshot. Calls re-read the real current owner instead of retaining a null payer or stale caller id. Pausing on a change to a previously captured owner requires the later job snapshot/admission schema; this group does not claim that scenario is implemented.
- V2 descriptors, cap zero/new cap settings, provenance review-required states, unique attempt ids, transactional prompt finalization, durable render jobs, references, monthly admission and gallery/lifecycle changes remain groups 2?5. The existing inline render loop and prompt-completion-before-chapter-write ordering were not redesigned here. Publication remains independent.
- Reader stripping protects recognized explicit GM note paragraphs. It does not infer secrets already present as unmarked public fiction.

## Questions for the owner
- None needed for this group's implementation. A future group must establish authoritative field-visibility metadata before adding entity data back to image context; the Manager can scope that separately. Real renders still need per-run owner approval.

## Review
**Reviewer:** Pending independent Manager/Reviewer assignment; Builder did not self-review or approve.
- No gate cleared. F2 closure requires independent review of this patch and the stored-row limitation.

## Next
Manager: finish/settle the concurrent bake-off work, rerun full tests, and obtain independent review of this group. Only after full acceptance mark tasks 1.1/1.2 complete. Keep groups 2?5 behind the dependencies in the Manager's design amendment. Retain this claim until review/close; no promotion is authorized.
