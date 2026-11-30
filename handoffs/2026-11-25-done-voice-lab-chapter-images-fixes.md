# Done: Voice Lab chapter images fixes (Opus review)

Author: Builder (Claude Sonnet). Brief: `handoffs/2026-11-25-builder-voice-lab-chapter-images-fixes.md`.

## What was done

1. **Placement.** `ChapterPlayer.tsx` now calls `api.selectChapterImages(segments, { max_per_chapter: Math.max(sfImageCount, 1) })`. `placeImages` (`storyforgeImages.ts`) picks an evenly spread subset of the chosen beats (first and last included) instead of the first N. Tests: images span the chapter; equal counts use every beat; one image takes the first beat. The old test that expected the first N was replaced.
2. **Batch inference.** `chapter-images-batch.ts` now chains by gap: a row joins the batch if it is within `BATCH_GAP_MS = 180 s` of its neighbour. Legacy rows were about 90 s apart, so 180 s (twice that) keeps them whole; a test with 0/90/185/300 s rows stays one batch. Cost: a Regenerate started within 180 s of the previous batch's last row merges into it. Only a `batch_id` column fixes that (owner decision, no migration done).
3. **Whole-regenerate failure placeholder.** Smallest fix: the placeholder row (prompt `FAILED_PLACEHOLDER_PROMPT`, status failed) is skipped when choosing the latest batch, so earlier complete images stay visible in the Voice Lab. The constant is shared with `illustration-actions.ts`. Trade-off: that failure no longer shows in the Voice Lab; the chapter card (`buildChapterImageViews`, unchanged) still shows it to owner/GM.
4. **Stuck queued rows.** The worker catch in `queueChapterIllustration` now marks the row `failed` (best effort, own try/catch) when `renderChapterImage` throws before its own try. `STALE_QUEUED_MS = 15 min`: a queued row older than that counts as failed for progress and polling (read-time only, no DB write). Character-refs changes in `chapter-illustration.ts` are untouched.
5. **Focus trap.** `lightboxKeyAction` returns `keepFocus` for Tab in both copies (`apps/web/src/lib/lightbox.ts`, `experiments/voice-lab/web/src/lightbox.ts`); both components handle it (preventDefault, focus Close). The shared `describe.each` test covers both copies.
6. **Workspace polling.** `workspace.tsx`: fast poll (4 s) only while a row is queued, otherwise an idle poll every 30 s; immediate refresh on window focus and tab visibility. The idle poll re-signs URLs, so they refresh far before the 1 h expiry. Delay choice is pure: `nextImagePollDelay` in `voice-lab-render.ts`, tested.
7. **Viewer details.** In `ChapterPlayer.tsx` while the viewer is open: every key without Ctrl/Cmd/Alt is stopped before the player (Space etc.); the image opens on Space as well as Enter (preventDefault); page scroll is locked with `document.body.style.overflow = "hidden"` and restored on close. The `apps/web` lightbox already locked scroll.
8. **Signing.** `loadVoiceLabChapterImages` selects `prompt` too and signs only the latest batch's complete rows (`latestBatchRows`).

## Files changed

- `apps/web/src/lib/engine/chapter-images-batch.ts` and `.test.ts`
- `apps/web/src/app/stories/[storyId]/chapter-images-data.ts`
- `apps/web/src/app/stories/[storyId]/illustration-actions.ts`
- `apps/web/src/lib/engine/chapter-illustration.ts` and `.test.ts` (new test: render throws before its try, rows end `failed`)
- `apps/web/src/lib/lightbox.ts`, `lightbox.test.ts`, `apps/web/src/app/stories/[storyId]/image-lightbox.tsx`
- `experiments/voice-lab/web/src/lightbox.ts`, `storyforgeImages.ts`, `screens/ChapterPlayer.tsx`
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`
- `apps/web/src/lib/voice-lab-render.ts` and `.test.ts`, `apps/web/src/lib/voice-lab-storyforge-images.test.ts`

## Checks (real output)

- `apps/web`: `npm run typecheck` printed no errors (clean exit).
- `apps/web`: `npm test`: `Test Files 228 passed (228)`, `Tests 2969 passed | 1 skipped (2970)`.
- `experiments/voice-lab/web`: `npx tsc --noEmit -p tsconfig.app.json`: no output, exit 0.

## Not tested (no DOM)

React wiring of the focus trap (only the pure Tab action is tested), the workspace effect (listeners, timers), the scroll lock and restore, Space-key stopping and Space-to-open in `ChapterPlayer.tsx`. Pure helpers behind them are tested. Needs a manual walk in the Voice Lab.

## Skipped / not done

No `batch_id`, no migration, `countPlayerCharacters` unchanged (both owner decisions). No build, DB or model calls.

## Open questions for the owner

- Add `batch_id` to `chapter_images`? It removes the 180 s merge window and the placeholder special-case.
- Should a whole-regenerate failure be visible in the Voice Lab?

## Review

Pending.
