# Builder handoff: Voice Lab chapter images fixes from the Opus review (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-voice-lab-chapter-images-fixes.md

Start only after the character-refs job (handoffs/2026-11-25-done-image-character-refs.md) is done, because it edits `chapter-illustration.ts`.

## Read first

- `handoffs/2026-11-25-done-voice-lab-chapter-images-review.md` (the review: fix-now findings 1 and 3-8, plus the mitigation for finding 2)
- `handoffs/2026-11-25-builder-voice-lab-chapter-images.md` and `handoffs/2026-11-25-done-voice-lab-chapter-images.md` (the original brief and done note)

## Scope

1. **Placement:** pass the StoryForge image count as `max_per_chapter` to `/select-chapter-images` (`ChapterPlayer.tsx` ~512-531). Spread the chosen beats across the chapter rather than taking the first N (`storyforgeImages.ts:67`). Test that images land across the chapter.
2. **Batch inference:** apply the review's gap-chain mitigation: a row joins the batch if it is within N s of its neighbour, not of the newest row. Older chapters, whose rows were about 90 s apart, must not be split; choose N from the code and say why. Do not add a migration; `batch_id` is an owner decision.
3. **Whole-regenerate failure placeholder** (`illustration-actions.ts:55-73`): a placeholder failed row must not hide an earlier batch that has complete images. Choose the smallest correct fix and explain it.
4. **Stuck queued rows:** in the worker catch, mark the row failed when `renderChapterImage` throws before its own try block (`chapter-illustration.ts` ~167-171, ~212-219). Treat queued rows older than a named constant (for example 15 minutes) as failed for progress and polling, so polling stops.
5. **Focus trap** in both viewer copies: Tab and Shift+Tab stay inside the dialog. Keep the two copies in step, with the shared test covering both.
6. **Workspace polling** (`workspace.tsx:86-104`): pick up batches started after the Voice Lab opened, using a slow idle poll or a refresh on focus or visibility, while keeping the fast poll only while rows are queued. Refresh signed URLs before they expire after 1 hour.
7. **Viewer details:** while the viewer is open, stop playback shortcuts (Space and the rest) from reaching the player; open an image on Space as well as Enter; lock page scroll.
8. **Signing:** re-sign only the latest batch's complete rows on each poll.

## Out of scope (owner decisions)

- A `batch_id` column.
- Whether inactive or retired PCs count toward the image count (review finding 10). Leave `countPlayerCharacters` as is.

## Rules

- Same rules as the original brief: owner/GM visibility unchanged, provenance and `projectImageRenderPrompt` stay in the path, project rules 1-8, no conditionals on genre, universe or media type.
- No new dependencies, no migration, no `.env*` reads.
- No build, database or supabase commands, no real model calls. Do not restart the owner's processes.
- Never open campaign folders. Do not edit `private-content-check/`.

## Acceptance checks

- Each fix has a test that would fail without it, where testable. Without a DOM, test the pure logic and say what remains untested.
- From `apps/web`, run `npm run typecheck` and `npm test`. In `experiments/voice-lab/web`, run `npx tsc --noEmit -p tsconfig.app.json`. Paste the real output tails.

## If blocked

Write the done note saying what blocked you, then stop.
