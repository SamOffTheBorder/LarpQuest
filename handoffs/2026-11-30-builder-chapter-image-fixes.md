# Handoff: chapter image fixes (audit of HxH chapter 30)

**From:** Manager (Claude Opus)  **To:** Builder (Codex)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** ch30-audit image fixes (audit fixes 1 and 4)

## Goal
Chapter images stop recording a cached reference portrait as a "complete" scene, stop hammering the provider after a quota error, come out in one fixed aspect ratio, and keep recurring characters looking the same because the prompt writer sees their public appearance text.

## Background (audit findings, 2026-11-30)
- HxH chapter 30 ("Hunter x Hunter: Base World", story `78e92910-f8f1-42b1-aa7b-39af1230f2da`) produced 6 image rows: 4 "complete", 2 failed with 429. One "complete" image (the Gino strike) is really Gino's colour turnaround reference sheet. The same file (eTag `3aea94aaa0fb57ff8937d55a69903c6c`, 185814 bytes) is stored as 16 false "complete" rows across chapters 20 to 30.
- Cause: when agy saves no image, `collectFromBrain` in `apps/web/scripts/agy-image-bridge.mjs` (around line 238) picks the newest PNG/JPEG in `~/.gemini/antigravity-cli/brain/<conversationId>`. Antigravity writes a re-encoded JPEG of every reference it opens to `.system_generated/logs/media/step_N_media_0.jpg`. That copy is not byte-identical to the reference, so the sha256 check misses it, and the file passes as the "generated" image.
- After the first 429, the other queued renders still called the provider, and all of them failed.
- The four images came back in four different aspect ratios.
- `generatePrompts` in `src/lib/engine/image-prompts.ts` (around line 215) reads only `id, story_id, type, name`, and `projectImageContext` in `src/lib/engine/image-context.ts` passes names only. As a result the prompt writer invents clothing and builds, and characters drift between images.

## Read first
1. `apps/web/AGENTS.md` and `CLAUDE.md` (repo root).
2. `apps/web/scripts/agy-image-bridge.mjs`, all of it (`collectFromBrain`, `mapFailure`, the reference-writing block near line 292, the request handler).
3. `apps/web/scripts/agy-image-bridge.d.mts` and its existing tests (`grep -rl agy-image-bridge apps/web/src apps/web/scripts`).
4. `apps/web/src/lib/engine/chapter-illustration.ts` (the render worker loop near line 193, `renderChapterImage`, `RENDER_CONCURRENCY`).
5. `apps/web/src/lib/engine/image-context.ts`, `image-prompts.ts`, `image-style.ts`, `base-fields.ts` (the base `appearance` field at line 16) and their tests.
6. `handoffs/2026-11-22-done-image-privacy-group1.md`, which explains why entity data was cut from image prompts.

## Scope
- **Do:**
  1. **Bridge fallback.** `collectFromBrain` must never return a copy of a reference. At minimum:
     - skip every path with a `.system_generated` segment;
     - also skip any candidate whose pixel dimensions exactly match one of the job's reference images. Read the dimensions from the PNG/JPEG header; do not add a dependency.
     - Add tests with fixture files for: a cached media JPEG skipped, a same-size re-encode skipped, a real new image returned, and nothing found returning null.
  2. **Stop after the first 429.** In the chapter render loop, once one render fails with a rate-limit or quota error (HTTP 429 from the provider, or the gateway's typed rate-limit error, whichever the code uses), workers must not start further renders in that batch. Mark the remaining queued rows `failed` with the error `Skipped: image quota reached.` so the existing retry UI can re-run them. Add tests.
  3. **One aspect ratio.** Add one engine constant for the chapter image aspect ratio: landscape 3:2 by default. Do not branch on genre or media type. State it in every render prompt through the same path as `withImageStyle`, and pass it as a size or aspect parameter where the provider request supports one. The bridge prompt must ask agy for that ratio. Add tests.
  4. **Public appearance in prompts.** Extend `projectImageContext` so that only the base field `appearance` (the engine-declared field from `base-fields.ts`, read from `entities.data.appearance`) crosses into the prompt writer's entity section:
     - pass it through `stripGmNotes`;
     - cap it at 400 characters;
     - omit it when empty.
     - Every other field stays excluded, and the doc comment must say why this one field is allowed.
     - Update the entity `select` in `generatePrompts` to read `data`.
     - Keep the system prompt rule to reuse the given descriptions.
     - Tests must cover: appearance included, GM-note text stripped, other fields still excluded, length cap.
- **Do not touch:** `supabase/migrations/`, any database data, `experiments/voice-lab/`, model choices in `stories.model_config`. Do not run `npm run build`; another Builder job (voice lab) is running in this tree, and the Manager runs one build after both finish. Do not add npm packages. Minimal additive exports needed for tests are pre-authorized.
- **Work in:** the working tree on branch `work/storyforge-2026-11-23`. No git commands; the Manager commits.

## Decisions already made (do not reopen)
- Owner approved audit fixes 1 to 4 on 2026-11-30.
- Manager decision, 2026-11-30: the engine base field `appearance` is the one entity field treated as member-visible for image prompts, because it describes what anyone in a scene can see. **Precondition:** confirm from code that the entity page (`apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx`) already shows `appearance` to every story member, not only the GM. If it does not, do not implement item 4. Write the finding in the done note and finish items 1 to 3.
- The Manager will mark the 16 false rows failed in the database separately. Do not write SQL for that.

## Acceptance checks
- [ ] From `apps/web`: `npm test -- --configLoader native --pool threads` passes. Paste the summary line.
- [ ] `npm run typecheck` passes. Paste the output.
- [ ] New tests exist for each of items 1 to 4 (or 1 to 3 if the precondition fails). List them by file and test name.
- [ ] `grep -n "genre\|media_type" ` over the files you changed shows no new branch.

## Self-check before handing back (Builder)
Paste real outputs and exit codes. Recount any counts. Write files as UTF-8.

## Return format
Write a done note at `handoffs/2026-11-30-done-chapter-image-fixes.md` (template `~/.agents/templates/done-note.md`): what changed, files, checks with real output, what was skipped and why, and open questions.

## If blocked
Stop and put the question in the done note. Do not guess on privacy or design decisions.

## Gate
none
