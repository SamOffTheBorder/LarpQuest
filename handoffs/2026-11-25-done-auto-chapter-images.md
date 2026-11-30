# Done: automatic chapter images (2026-11-25)

Builder: Claude Sonnet. Handoff: `handoffs/2026-11-25-builder-auto-chapter-images.md`. Needs review by Opus.

## Root cause

Confirmed. `image_prompt_queue` is never filled (publish_chapter stopped inserting) and no worker calls `runOneImagePromptGeneration`, so only the manual button generated images.

## What was done

- `chapter-illustration.ts`: new `autoIllustrateChapter(chapterId, storyId)`. Returns unless the story flag is on; skips if the chapter already has a `queued` or `complete` image row (failed rows do not block, so a fully failed batch could be retried by a later call; manual button still works); an in-process in-flight set stops a concurrent double call. Never throws: any failure is `console.error('auto chapter illustration failed', ...)`. Shared code: `regenerateChapterImages` and the auto path both call a new private `generateFreshPromptsAndQueue` (fresh prompts from public prose via `generatePrompts`, write `image_prompts`, `queueChapterIllustration`). The hidden-chapter guard is `generatePrompts`' existing one.
- `turns.ts`: `scheduleAutoIllustration(chapterId, storyId)` is called right after publication, after the duration, fight-continuation and beat-check steps and just before the return. Because `continueFight` calls `generateTurn`, continuation chapters hit the same spot. It uses `after()` from `next/server` (confirmed in `node_modules/next/dist/docs/.../after.md`) and falls back to a detached `void run()` with its own catch if `after()` throws outside a request scope. It dynamic-imports the engine module so existing turns tests' mocks are unaffected.
- UI: new `auto-images.ts` (`isAutoGenerating`: illustration on, no images, published within 10 minutes). `ChapterCard` takes `illustrationEnabled` and passes `autoGenerating` to `ChapterImages`, which shows "Images are being generated..." above the still-present manual button for owner/GM. `page.tsx` and `chapters/page.tsx` pass `story.illustrationEnabled`. No auto-refresh: the user reloads to see images.
- Tests: `chapter-illustration.test.ts` gets 7 `autoIllustrateChapter` tests (flag off, queues once, hidden chapter, failure logged not thrown, sequential double call, concurrent double call, existing queued row); the mock gained a thenable list-select for `chapter_images`. New `auto-images.test.ts`.

## Files changed

- apps/web/src/lib/engine/chapter-illustration.ts
- apps/web/src/lib/engine/chapter-illustration.test.ts
- apps/web/src/lib/engine/turns.ts
- apps/web/src/app/stories/[storyId]/chapter-images.tsx
- apps/web/src/app/stories/[storyId]/chapter-card.tsx
- apps/web/src/app/stories/[storyId]/page.tsx
- apps/web/src/app/stories/[storyId]/chapters/page.tsx
- apps/web/src/app/stories/[storyId]/auto-images.ts (new)
- apps/web/src/app/stories/[storyId]/auto-images.test.ts (new)

## Checks (from apps/web)

`npm run typecheck`: `tsc --noEmit` exit clean, no errors.

`npm test`:
```
 Test Files  233 passed (233)
      Tests  3030 passed | 1 skipped (3031)
   Duration  18.05s
```

## Skipped / not verified

- No test of `scheduleAutoIllustration` itself (turns.ts is heavy to mock); the after()/detached fallback is untested. I did not run lint, build or the app. `Date.now()` in `isAutoGenerating` is called during server render; a purity lint rule could flag it.
- I did not mutation-check each test by removing the fix.
- No migration, dependency, worker route or cron added.

## Open questions

- A server-action environment where `generateTurn` runs inside a streaming route: `after()` runs once the response finishes, so images start only after the stream closes. Intended, but confirm it matches expectations.
- If the dev server process dies after the response (serverless limits), detached work can be cut; `after()` mitigates this on hosted platforms.
