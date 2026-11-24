# Handoff: image prompt privacy, review fixes (image group 1, round 2)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `image-generation-expansion` tasks 1.1 and 1.2, fix round 1

## Goal
Close the five findings of the independent review so that every media call (image prompt writing, image rendering, video) sends only member-visible text, is paid by the story owner, is budget-checked before each physical request and writes exactly one usage row per submitted request.

## Read first
- `handoffs/2026-11-22-done-image-privacy-group1-review.md` in full (findings F1 to F5, the path inventory in answer 1, and its probe script under `handoffs/logs/2026-11-22-image-privacy-review-probes.cjs`)
- `handoffs/2026-11-22-builder-image-privacy-group1.md` and `handoffs/2026-11-22-done-image-privacy-group1.md` (round 1)
- `apps/web/src/lib/ai/gateway.ts` (`callStructured`, about lines 499 to 560), `apps/web/src/lib/ai/media-gateway.ts` (image and video paths, about lines 156 to 260), `apps/web/src/lib/engine/image-context.ts`, `image-prompts.ts` (about lines 115 and 164), `chapter-illustration.ts` (about lines 167 to 218), `apps/web/src/inngest/functions/generate-chapter-video.ts` (about lines 90 to 104) and the routes that start or retry it
- `CLAUDE.md` constraints 2, 6, 7 and 8

## Manager decisions (binding)
1. **F1 and F3, the shared structured-call path.** Fix them in `gateway.ts` for every caller, not only image prompts, because constraint 8 applies to every model call: (a) every physical request that was submitted writes exactly one usage row, including transport rejection, a response that is not valid JSON, and an HTTP error, and an HTTP error body that carries usage or cost has those values recorded, not zeros; (b) the budget check runs before each physical attempt, including the one Zod retry, so a retry is refused when the first attempt exhausted the cap. Do not change request bodies, the retry count, the Zod handling, the typed errors or the two optional evaluation hooks (`beforeAttempt`, `strictRouting`) added earlier today. Existing gateway tests must pass unchanged except where they asserted the missing row or the single budget check; list each such change.
2. **F2, video.** Video stays a parked feature, but its code is reachable, so it gets the same rules: the prompt text passes through `image-context.ts` (GM notes stripped, no entity data), the story owner is the payer with the owner's key resolution used for images, a missing owner or key refuses before any provider call, the spend check precedes the call, and submit, JSON and result-fetch failures each write one usage row with any billed values. If the source image for a video is an illustration, the video prompt must not reuse that illustration's stored prompt text. No new video feature.
3. **F4.** A prompt job that finds illustration disabled returns a skipped outcome and leaves `chapters.image_prompts` untouched. Only a successful generation writes that column.
4. **F5, stored prompts written before this change.** A stored prompt string is never sent to a provider again and never copied into a new row: regeneration writes fresh prompts through the projection from the current public prose and renders those. A render job whose prompt cannot be shown to come from the projected pipeline is refused with a recorded reason. Use what the data already offers to tell the two apart without a migration (for example, generate and store the prompt in the same call that enqueues the render, so the render path never reads an older stored string); if that cannot be done without a schema change, stop at "regeneration always rewrites" and say what remains for task 2.4. Do not rewrite, delete or bulk-regenerate existing rows. The Manager checked the local database: it holds no stored image prompts and no image rows; the hosted database has not been checked.
5. Nothing here may delay or fail publication (constraint 2).

## Scope
- **Do:** the files named above and their tests; `openspec/changes/image-generation-expansion/tasks.md` checkboxes 1.1 and 1.2 only when complete, plus a short note under them listing what was added beyond their text (video, gateway accounting).
- **Do not touch:** queue tables, migrations, worker routes, reference images, caps, gallery (image groups 2 to 5); `turns.ts`, `validator.ts`, `gatekeeper.ts`, `stories.ts`, `private-universe.ts`; `roles.ts` and tier files; `scripts/model-bakeoff.ts`, `scripts/bakeoff/` and `src/lib/ai/model-bakeoff.test.ts` (a job on them was cut off mid-edit and its tests may fail: not yours, but your gateway change must not break the bake-off's use of the two hooks: read how it calls them); dice, creator and Cloudflare files; `package.json`, the lockfile, campaign folders, `.env*`. Another job is editing GM-only files and a migration right now: do not revert anything you did not write.
- No model, image or video calls (mock them), no network, no database commands, no commits, no `npm run build`.

## Acceptance checks
- [ ] The reviewer's probes as tests, each failing on the current code and passing after: structured call transport failure and invalid JSON write one usage row each; HTTP 400 with usage in the body records those tokens and cost; a billed malformed first response followed by a retry performs two budget checks and the retry is refused when the cap is reached; video receives no GM-note text and is paid by the owner; a disabled prompt job leaves nonempty stored prompts in place; regeneration never sends or copies a stored legacy string.
- [ ] Exactly one usage row per submitted request in every case above (assert the count), never two.
- [ ] `npx vitest run src/lib/ai/gateway.test.ts src/lib/ai/media-gateway.test.ts src/lib/engine/image-context.test.ts src/lib/engine/image-prompts.test.ts src/lib/engine/chapter-illustration.test.ts src/lib/engine/phase-8-exit-criterion.test.ts --configLoader native --pool threads` plus any video test file passes; `npm run typecheck` passes; report the full suite as observed and name every failing file.
- [ ] No genre, universe or media-type branch; no hardcoded model id at a call site.
- [ ] `npx openspec validate image-generation-expansion` exits 0.

## Return format
Write `handoffs/2026-11-22-done-image-privacy-group1-round2.md` from `~/.agents/templates/done-note.md`: per finding the root cause, the fix, the test name and files; every changed expectation in existing tests and why; real check output; what remains for task 2.4.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. Real renders need the owner's approval per run.
