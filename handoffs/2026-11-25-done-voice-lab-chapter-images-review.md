# Review: Voice Lab chapter images and full-screen viewer

**Reviewer:** Claude Opus subagent (not the author; Builder was Claude Sonnet)  **Date:** 2026-11-25
**Reviewed:** handoffs/2026-11-25-builder-voice-lab-chapter-images.md, handoffs/2026-11-25-done-voice-lab-chapter-images.md and every file the done note lists. No source edits, no build, no database, no model calls, no .env reads.

## Verdict: REQUEST CHANGES

The security work is sound, and so is most of the core. The count rule, queueing every row before rendering, the 2-worker pool, the owner/GM route, explicit postMessage origins, and the frame's origin, source and storyId checks are all correct. Provenance and usage_log stay in the path, and publication is never blocked. But several defects would show up in normal use:

- Images bunch at the start of the chapter.
- Existing chapters show only one image.
- A failed regenerate hides the good images.
- A row can stay queued forever.
- The viewer does not trap focus, which the owner asked for.

## Checks run

| Check | Result | Output |
|---|---|---|
| `npm run typecheck` (apps/web) | pass | `tsc --noEmit`, exit 0 |
| `npx tsc --noEmit -p tsconfig.app.json` (experiments/voice-lab/web) | pass, but weak | exit 0. tsconfig.app.json has no `strict`, so null checks are off. `-p .` checks nothing because tsconfig.json is `files: []` with references only |
| `npx vitest run` on image-count, image-prompts, chapter-illustration, chapter-images-batch, voice-lab-render, media-gateway (plus 2 more matched) | pass | `Test Files 8 passed (8)`, `Tests 111 passed (111)` |
| `npx vitest run image-lightbox chapter-images/route lightbox voice-lab-storyforge` | pass | `Test Files 4 passed (4)`, `Tests 23 passed (23)` |

## Findings, ranked

1. **Images bunch at the start of the chapter (fix-now).** `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx:512-531` calls `api.selectChapterImages(segments)` without `max_per_chapter: sfImageCount`, although the handoff required the count. When selection returns more beats than there are images, `placeImages` (`experiments/voice-lab/web/src/storyforgeImages.ts:67`) takes `chosen.slice(0, imageCount)`, which is the first N beats, so every image lands in the early part of the chapter. Fix: pass `max_per_chapter`, and also have `placeImages` pick an evenly spread subset of the chosen beats when there are more beats than images. Add a test for the case of more beats than images.

2. **The 30 s batch window merges and splits batches (owner-decision, with a fix-now mitigation).** See `apps/web/src/lib/engine/chapter-images-batch.ts:46-48`.
   - Split, which is a regression: the old renderer inserted each row after the previous render finished, about 90 s apart (`illustration-actions.ts:32`). Every chapter illustrated before this change will now show only its last image in the Voice Lab.
   - Merge: a Regenerate pressed within 30 s of the last insert, or auto-generation on publish followed by a manual press, puts both batches together. The gap between them is only one prompt-model call. The counts then double, and the order interleaves.
   - Owner decision: add a real `batch_id` column (a migration), or keep inferring batches.
   - Mitigation without a migration: chain rows by gap (a row joins the batch if it is within N s of the next row, not of the newest). A chain still cannot split two batches that are close together, so it does not fix the merge.
   - Either way, add tests for legacy rows spaced about 90 s apart and for back-to-back batches. Today's two tests cover neither.

3. **A failed regenerate hides the good images (fix-now).** When regenerate fails as a whole, `apps/web/src/app/stories/[storyId]/illustration-actions.ts:55-73` inserts one placeholder `failed` row in `after()`. That row is the newest, so it becomes the "latest batch". The Voice Lab then drops the previous complete images and shows "Images 1 / 1, 1 failed". Fix: leave that row out of batch selection (mark it or give it a distinct prompt), or fall back to the newest batch that has a complete row.

4. **A row can stay queued forever, and polling never stops (fix-now).** `renderChapterImage` throws before its own try/catch if the row read (`apps/web/src/lib/engine/chapter-illustration.ts:212-214`) or the story read (`:217-219`) fails. The worker catch at `:167-171` only calls `console.error`, so the row is never marked failed. The same happens if the server process dies mid-render. The Voice Lab progress bar never finishes, and `workspace.tsx` polls every 4 s for as long as the section is open. Fix: mark the row failed in the worker catch (a best-effort update). Also treat queued rows older than a cutoff (for example 10 min) as failed in `buildLatestBatches`, so `done < total` cannot hold forever. Add a test where the row read rejects.

5. **The viewer does not trap focus (fix-now; the owner required it).** Neither `apps/web/src/app/stories/[storyId]/image-lightbox.tsx:25-42` nor `ChapterPlayer.tsx:878-892` handles Tab, and `lightboxKeyAction` (`apps/web/src/lib/lightbox.ts:7-13`, and its copy) ignores it. Tab moves focus out of the `aria-modal` dialog to the page behind it. On the web page that means the thumbnails and the chapter controls. Restoring focus on close works in both copies, and so do Esc, Close, backdrop clicks and the arrow keys. Fix: Close is the only focusable element in the dialog, so on Tab or Shift+Tab call `preventDefault` and keep focus on Close. Put this in the shared pure logic so both copies and `lightbox.test.ts` cover it.

6. **Live updates never start if nothing is queued when the Voice Lab opens (fix-now, medium).** See `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:86-104`. The effect polls again only while some chapter has `done < total`. Generation from the chapter page, a publish while the Voice Lab is open, and the first seconds of any generation (the prompt-model call runs before any rows exist) all start with nothing queued. In each case the Voice Lab never sees the new batch until the section is reopened. Fix: a slow idle poll (for example 30 s), or a refetch when the frame posts ready or the chapter changes. Also, the signed URLs last 1 h and are not refreshed once polling stops, so a Voice Lab left open longer shows broken images. An idle poll fixes that too.

7. **Voice Lab viewer details (fix-now, low).**
   - `ChapterPlayer.tsx:889` stops only Escape and the arrow keys from reaching the player. Space and the other playback shortcuts still reach it while the viewer is open.
   - The clickable `<img role="button">` (`:3070-3083`) responds to Enter but not Space.
   - The Voice Lab has no body scroll lock, which the web copy has.
   - The effect depends on `viewerIndex`, so focus jumps back to Close on every arrow press. That is harmless.
   - `.img-viewer` sits inside `.cine-image`. A browser walkthrough should confirm `position: fixed` is not clipped by a transformed or overflow-hidden ancestor.

8. **Every image in the story is re-signed on each 4 s poll (fix-now, low).** `apps/web/src/app/stories/[storyId]/chapter-images-data.ts:75-86` signs URLs for every complete row in the story, then keeps only the latest batch. Sign only the latest batch's paths.

9. **The Voice Lab typecheck is weak (info).** `experiments/voice-lab/web/tsconfig.app.json` is not strict. The changes to `ChapterPlayer.tsx` and `App.tsx` passed it, but that check does not catch null bugs. I found none reading the code closely.

10. **The PC count includes inactive entities (owner-decision).** `countPlayerCharacters` in `apps/web/src/lib/engine/image-prompts.ts` counts every entity with `controlled_by` set, including archived or retired characters. This is the same question as the done note's "is a PC any entity with `controlled_by` set?"

## Checklist from the brief

- **Count rule:** correct. `imageCountForChapter` = min(12, max(3, PCs + 2)). The schema is `.max(count)` and the instruction is in the system prompt.
- **Queue all, then render:** correct (`chapter-illustration.ts:140-160`). If an insert fails, the rows already queued are marked failed. 2 workers. Failures are isolated per row, except for finding 4.
- **Batch window:** finding 2.
- **Placement and fallback:** the fallback of even spacing is correct. The case of more beats than images is wrong (finding 1).
- **Progress state:** correct. Failed counts as done, the bar is hidden when finished, and it has `role="progressbar"`.
- **Security:**
  - Pass. The route returns 401 with no user and 404 for anyone but the owner or GM, and sets `no-store` (test covers it).
  - Non-managers still get complete rows only, through the unchanged `buildChapterImageViews`.
  - URLs are signed only for complete rows.
  - `postVoiceLabImages` refuses `*` and an empty origin.
  - The frame checks origin, `source === window.parent` and storyId, then runs the strict `parseSfImages`.
- **Provenance:** pass. `consumeProjectedPromptProvenance` is at `chapter-illustration.ts:118`, and `projectImageRenderPrompt` at `:144` and `:232`.
- **Publication and usage_log:** pass. Publication is never blocked, and `createUsageRecorder` is kept.
- **Project rules:** pass. No genre, universe or media-type conditionals, no new dependencies, no migration.
- **Frame code (polling and intervals):** the workspace timeout is cleared on unmount, and the App listener is removed on cleanup. No leaks found, apart from the endless polling in finding 4.
- **The two lightbox copies:** the pure logic is identical, and `lightbox.test.ts` runs the same cases against both. The React wiring differs: the Voice Lab uses capture-phase keys and has no scroll lock.
- **Review fixes 2 and 3:** both done. Fix 2: non-managers see no model name and no settings link, covered by `image-lightbox.test.ts:38` and `chapter-card.tsx`, which passes `imageNote` only for the GM. Fix 3: `imageFailureMessage` names `AGY_IMAGE_BRIDGE_TOKEN`.
- **Test gaps:** none of these would fail a test today:
  - more beats than images (finding 1)
  - legacy rows or back-to-back batches (finding 2)
  - the placeholder row (finding 3)
  - a row read that rejects (finding 4)
  - Tab (finding 5)

## Questions for the owner

- Should batches be a real `batch_id` column (a migration), or keep inferring them (finding 2)?
- Should retired or archived PCs count toward the image count (finding 10)?
- From the done note, still open: the cap of 12, strict `.length(N)` versus lenient `.max(N)`, and whether the arrows wrap or stop at the ends. I have no objection to the current choices.
