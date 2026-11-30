# Builder handoff: StoryForge chapter images inside the Voice Lab player (2026-11-25)

To: Builder (Claude Sonnet subagent). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-voice-lab-chapter-images.md

## Goal (owner, verbatim)

"Make them take place in the voice lab section on where they're appear in the story like how the old local generation is for local image generation. Do it fast. also make sure to have a progress bar with all the images being generated. At least one per player character then two more allotted."

Meaning:
1. A StoryForge chapter's images (`chapter_images` rows, made by the Generate images button or on publish) appear **inside the Voice Lab chapter player** (the iframe in the story's Voice Lab tab) at the point in the chapter where they happen, the same way the Voice Lab's own old local scene images appear: the cinematic panel shows an image at its beat and holds it until the next one.
2. A **progress bar** shows done/total for the chapter's images while they generate (done = complete + failed), and it updates live without a page reload.
3. Images per chapter = **number of player characters + 2**. Put the rule in one named, tested function. If a story has no player characters, use 3 (0 + 2, floored at 3). Cap at 12 (named constant) as a safety limit, and note the cap in the done note as an owner question.

## Read first

- StoryForge side: `apps/web/src/lib/engine/image-prompts.ts` (`generatePrompts`, it decides the count today), `apps/web/src/lib/engine/chapter-illustration.ts` (`queueChapterIllustration`, `regenerateChapterImages`, `renderChapterImage`), `apps/web/src/lib/engine/chapter-images-data.ts` (`loadChapterImages`, signed URLs, visibility rules), `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx` (iframe, postMessage), `apps/web/src/lib/voice-lab-render.ts` (message helpers), `apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts` (owner/GM API route pattern).
- Voice Lab side: `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx` (old local images: `IMAGES_PER_SEG`, prewarm `{ ready, done, total }`, `imageTargetIndices`, the cinematic hold), `experiments/voice-lab/web/src/api.ts`, `experiments/voice-lab/tts-service/image_select.py` and the `/select-chapter-images` route in `tts-service/main.py`, `experiments/voice-lab/openspec/changes/voice-lab-image-density/design.md`.

## Suggested design (change it if the code says otherwise, and say why)

- **Count:** `generatePrompts` asks for exactly `imageCountForChapter(playerCharacterCount)` prompts and returns them **in story order** (first prompt = earliest moment). Find how the engine already identifies player characters (characters linked to player members); do not branch on genre, universe or media type.
- **Total known up front:** `queueChapterIllustration` currently inserts and renders one row at a time, so the total is unknown until the end. Insert all `queued` rows for the batch first, then render them (sequentially, or at most 2 at once like the old Voice Lab). Keep each row's failure isolated to that row. A batch is the set of rows created by one call; use an existing column (for example `created_at`) to tell the latest batch apart. No migration.
- **Delivery to the iframe:** the iframe (localhost:5173) is a different origin from StoryForge (3100), so do not fetch StoryForge from inside it. The parent `workspace.tsx` fetches a new owner/GM API route (pattern of the snapshot route) that returns, per chapter, the latest batch's images in order: `{ id, order, status, url }` with signed URLs for complete rows, plus `{ done, total }`. The parent polls every few seconds while any row is queued (stop when none are), and posts it to the iframe with a new typed message helper in `lib/voice-lab-render.ts` (validated on both sides, origin-checked like the existing messages).
- **Placement:** in ChapterPlayer, when StoryForge images exist for the playing chapter, place image *i* (story order) at the *i*-th beat chosen by the existing beat selection (`/select-chapter-images` with the count set to the number of StoryForge images), falling back to evenly spaced beats if selection fails. Reuse the existing cinematic panel and hold logic; do not generate local images for a chapter that has StoryForge images. A queued image's slot shows the previous image (or nothing) until it lands.
- **Progress bar:** in the player, shown while `done < total`, labelled like "Images 2 / 5", with failed ones counted as done and a small "1 failed" note. Accessible (`role="progressbar"`, `aria-valuenow`/`aria-valuemax`).
- If a real position anchor per image is needed for good placement, do **not** add a column: write a draft SQL file under `openspec/changes/` and raise it as an owner question.

## Also fix (from the approved review of the image-setup change, `handoffs/2026-11-25-done-image-setup-message-review.md`)

- Finding 2: add a test that renders `ChapterImages` or `ChapterCard` with `isGM: false` and an illustrator note, and asserts the model name and settings link are absent.
- Finding 3: in `apps/web/src/lib/ai/media-gateway.ts` (~line 62), the "Check the bridge token." message must name the setting `AGY_IMAGE_BRIDGE_TOKEN` (name only, never a value).

## Rules

- Prompts come from public prose only. Never GM-private text; keep `consumeProjectedPromptProvenance` and `projectImageRenderPrompt` in the path.
- Visibility unchanged: the Voice Lab tab is owner/GM only; the new route requires owner or gm; non-managers never get queued/failed rows or errors.
- Project rules 1-8 (`CLAUDE.md`). No conditionals on genre, universe or media type.
- No new npm or pip dependency, no migration, no `.env*` reads.
- Do not run a build, database commands, `supabase` commands or real model/image calls. Do not kill or restart the owner's running processes (web 3100, Voice Lab 5173/8000, bridges).
- Do not open or quote campaign folders (`HunterXHunterLarp/`, `NarutoLarp/` etc.) in tests; use invented fixtures.
- Do not edit `apps/web/src/lib/engine/private-content-check/` (under review now).

## Acceptance checks

- Tests: the count rule (0, 1, 4 PCs, cap); `generatePrompts` requests that count; all rows are queued before any render; placement mapping (story order to chosen beats, fallback spacing); progress state (done/total, failed counted); the message validator rejects malformed or wrong-origin messages; the new route refuses non-owner/GM; the two review fixes.
- From `apps/web`: `npm run typecheck` and `npm test` pass. From `experiments/voice-lab/web`: its typecheck/test scripts pass if it has them (say which ran). Paste the real tail of each output.

## Return

Done note at the path above (from `~/.agents/templates/done-note.md`): what was done, files changed, checks with real output, anything skipped or failed, and owner questions (the cap, anything else). If blocked, write the done note with what blocked you and stop.
