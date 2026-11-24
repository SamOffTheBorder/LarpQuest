# Done: agy image route, fix round 3

Builder: Claude Sonnet (subagent). Needs review by a different model.

## What changed

1. **Hidden-chapter guard (fix-now).** `apps/web/src/lib/engine/image-prompts.ts` `generatePrompts`: the chapter select now includes `hidden_at`; right after the read-error checks, a non-null `hidden_at` returns `null` before any key lookup, summarizer call or usage write.
   - **How it settles:** `runOneImagePromptGeneration` already marks the queue row `complete` and returns `{ claimed: true, skipped: true }` when `generatePrompts` returns null. So a hidden chapter ends settled (never retried by stale-claim recovery), writes nothing to `chapters`, and publication is untouched. `regenerateChapterImages` (manual path) also returns early on null.
2. **Render-time guard.** `apps/web/src/lib/engine/chapter-illustration.ts` `renderChapterImage`: inside the existing try, before `generateImage`, it reads `chapters.hidden_at` for the row's chapter. If hidden (or the read fails) it throws, so the existing catch marks that `chapter_images` row `failed` ("Chapter is hidden; image not generated.") and nothing goes to the image route. This was not guarded before.
3. **Failure-row insert.** `illustration-actions.ts` (in `after()`): the `{ error }` from the insert is now checked and logged (`could not record chapter image failure`). The row text no longer claims "Could not write image prompts": prompt is `Image generation failed`, error is `Image generation failed: <actual message>`, since the catch covers prompt writing and image rendering.
4. **Comment.** The wrong "shown to managers only" comment was in `illustration-actions.ts` (not `chapter-images-data.ts`; the comment in `chapter-images-data.ts` was already accurate). It now says managers see the error text and members see a plain "Image failed" row. Who sees the row is unchanged.
5. **Tests added.**
   - `image-prompts.test.ts` (new `hidden chapters` block): hidden chapter makes no model, key or render call and the queue item ends `complete`; visible chapter behaves as before; manual regenerate of a hidden chapter sends nothing; chapter hidden after prompt writing gets a `failed` image row and no render.
   - `illustration-actions.test.ts`: a rejected failure-row insert is logged.
   - `agy-image-bridge.test.ts`: stale brain file ignored (clock advanced with fake `Date`, because on Windows `birthtime` cannot be backdated); symlink skipped; oversized body returns 413 and `run` is never called.

## Checks (from apps/web)

```
npx vitest run src/lib/engine src/lib/ai "src/app/stories/[storyId]"
 Test Files  116 passed (116)
      Tests  1711 passed | 1 skipped (1712)
VITEST EXIT=0

npm run typecheck  (tsc --noEmit)
TYPECHECK EXIT=0
```

## Skipped / not done

- The symlink test is skipped on this machine: `EPERM: operation not permitted, symlink` (no symlink privilege on Windows). It will run where symlinks are allowed. The bridge's symlink skip is therefore not exercised here.
- No bridge behaviour change; no bug exposed by the new tests.

## Open questions

- Owner decision from the review still stands: whether members should see the plain "Image failed" row at all.
- A chapter hidden at render time now leaves a `failed` row (error text manager-only). Say if you would rather skip silently with no row.
