# Done note: Voice Lab chapter images

**By:** Builder subagent (Claude Sonnet 5.5)  **Date:** 2026-11-25  **Handoff:** handoffs/2026-11-25-builder-voice-lab-chapter-images.md

## Result
Done: StoryForge chapter images play inside the Voice Lab player at their beats with a live progress bar, image count is PCs + 2, and both image views have a full-screen viewer. Not reviewed by a second agent yet.

## What was done
- Image count rule `imageCountForChapter(pcCount)` = PCs + 2, floor 3, cap 12 (`apps/web/src/lib/engine/image-count.ts`). `generatePrompts` asks for exactly that count in story order (`image-prompts.ts`: `countPlayerCharacters`, `imageCountInstruction`, schema `.max(count)`).
- All rows are inserted queued before any render; 2 render workers with try/catch and a failure path (`chapter-illustration.ts`).
- Latest-batch builder (`lib/engine/chapter-images-batch.ts`, 30 s window, no migration), loader `loadVoiceLabChapterImages` (`chapter-images-data.ts`), owner/GM-only route `api/stories/[storyId]/voice-lab/chapter-images/route.ts` (401 no user, 404 otherwise, `no-store`).
- Host to frame messaging: `lib/voice-lab-render.ts` (`parseVoiceLabImagesPayload`, `postVoiceLabImages`, explicit origin, never `*`); `voice-lab/workspace.tsx` polls every 4 s only while any chapter has done < total.
- Frame side: `experiments/voice-lab/web/src/storyforgeImages.ts` (pure: validator, placement, held beat, progress), `App.tsx` (origin, source and storyId checked), `screens/ChapterPlayer.tsx` (image i goes at the i-th beat chosen by `/select-chapter-images`, fallback evenly spaced; local generation skipped when StoryForge images exist; queued slot holds the previous image; progress bar "Images 2 / 5" with `role="progressbar"` and aria-value attrs, failed counts as done, "N failed" note, hidden when finished).
- Review finding 3: bridge-token message names `AGY_IMAGE_BRIDGE_TOKEN` (`lib/ai/media-gateway.ts`).
- Full-screen viewer (owner request): click an image to fit it to the screen on a dark backdrop; Esc, Close button or backdrop click closes; left/right arrows move between images (wrap); focus moves to Close on open and returns to the image on close; body scroll locked on the web page.
  - Web: `lib/lightbox.ts` (pure logic), `app/stories/[storyId]/image-lightbox.tsx` (client component), wired in `chapter-images.tsx` (queued/failed notes and GM controls unchanged).
  - Voice Lab: `web/src/lightbox.ts` (identical copy of the pure logic), overlay and clickable `.cine-image img` in `ChapterPlayer.tsx` (chapter's placed StoryForge images, else the current beat's angles; capture-phase key handler stops playback shortcuts while open), `.img-viewer` CSS in `App.css`.
- Tests: `image-count.test.ts`, `image-prompts.test.ts` (count requested), `chapter-illustration.test.ts` (all queued before any render), `chapter-images-batch.test.ts`, `voice-lab-render.test.ts` (payload/wildcard/malformed), `voice-lab-storyforge-images.test.ts` (placement, fallback, held beat, progress, message validator rejecting wrong origin/source/story/type/malformed), `chapter-images/route.test.ts` (401, 404 for player, 200 owner/gm), `lightbox.test.ts` (keys, backdrop, clamp, both copies), `image-lightbox.test.ts` (markup; review fix 2: non-manager sees no model name and no settings link, GM does).
- Mocks in `phase-8-exit-criterion.test.ts` and others gained `.not()` for the new PC-count read.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm run typecheck` (apps/web) | pass | `tsc --noEmit` finished with no errors |
| `npm test` (apps/web) | pass | `Test Files  227 passed (227)` / `Tests  2944 passed \| 1 skipped (2945)` |
| Voice Lab web typecheck/tests | skipped | The Voice Lab web package has no test or typecheck script (only `build`, `lint`, `dev`, `preview`). Its pure logic is tested from apps/web by relative import. `ChapterPlayer.tsx`/`App.tsx` edits are not type-checked by any check I ran. |
| Build | skipped | Not run, per handoff |

## Failed or skipped
- Voice Lab React code (ChapterPlayer overlay, App listener) has no automated test; the viewer's open/close/focus behaviour is covered only through the pure key/backdrop logic and static markup, since vitest runs in node with no DOM. Not visually checked in a browser.
- No build, no DB commands, no real model or image calls.
- The lightbox logic is duplicated in two files because the frame cannot import from apps/web; `lightbox.test.ts` runs the same cases against both.

## Questions for the owner
- Is the cap of 12 images per chapter right (named constant `MAX_CHAPTER_IMAGES`)?
- The latest batch is found by a 30 s window on `created_at` (no migration). Want a real batch or position column instead?
- A player character is an entity with `controlled_by` set. Correct?
- The prompt schema is lenient (`.max(N)`) so fewer prompts than asked still works. Prefer strict `.length(N)`?
- Viewer arrows wrap around; prefer stopping at the ends?

## Review
**Reviewer:** pending (a different agent than the author; suggest Codex B).

## Next
Review, then a browser walkthrough of the Voice Lab overlay and progress bar. Reference images are a separate later job.
