# Done: review of automatic chapter images (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Handoff: `handoffs/2026-11-25-reviewer-auto-chapter-images.md`. Builder note: `handoffs/2026-11-25-done-auto-chapter-images.md`.

## Verdict

**APPROVE.** No fix-now blocker. Publication cannot be delayed, blocked or undone by this change. Four low-severity follow-ups below; none needs to hold the merge.

## Answers to the questions

1. **Rule 2 (publication).** Safe. `scheduleAutoIllustration` (`turns.ts:938`, `turns.ts:986-1005`) runs after `publish_chapter` has committed. It is synchronous and returns `void`. `after(run)` only enqueues work; the detached `void run()` is not awaited. `run` wraps the dynamic import and the call in try/catch, and `autoIllustrateChapter` (`chapter-illustration.ts:216-239`) catches everything itself. No throw can reach the `catch → markTurnFailed` at `turns.ts:975`. The function never writes to `chapters` (except `image_prompts` via the shared helper, same as the manual path), `turns` or submissions.
2. **`after()` in Next 16.** Correct. The only caller is the SSE route `app/stories/[storyId]/turns/[turnId]/generate/route.ts`. `generateTurn` runs inside `ReadableStream.start`, which the constructor calls synchronously within the handler's AsyncLocalStorage context, so `after()` finds the work store. Per `node_modules/next/dist/server/after/after-context.js:116-125`, callbacks wait for the response to close (after `done` is sent and the stream closes). If the client has already disconnected, they run on the next tick. Calls nested inside another `after` are allowed (docs `after.md:56`). Outside a request (`after.js:16-18` throws synchronously), the fallback runs detached and cannot reject unhandled, because `run` catches everything. Fight continuations call `generateTurn` recursively in the same request, so each chapter schedules its own job, and both run after close.
3. **Double-call guard.** Sequential: correct (DB check for `queued`/`complete` rows). Concurrent in-process: correct (the `autoInFlight` set). Across processes: the DB check is not atomic. Its window is the length of the `generatePrompts` summarizer call. That is acceptable for the single local dev process. The manual button is not guarded (finding F1).
4. **Privacy.** Unchanged. Both paths go through `generateFreshPromptsAndQueue` → `generatePrompts`, which builds prompts from the same public prose with the hidden-chapter guard (`image-prompts.ts:196`). `renderChapterImage` checks again for hidden chapters before rendering. Provenance consumption is unchanged.
5. **Flag off / usage.** With the flag off, `autoIllustrateChapter` makes one `stories` read and returns, so there are no model calls and no rows. `generatePrompts` and `queueChapterIllustration` also check the flag. Usage rows come from the existing recorders in `generatePrompts` and `generateImage`; the change adds no model call sites.
6. **UI.** The notice renders only inside the `isGM ?` branch (`chapter-images.tsx:32-41`). `ChapterCard` is a server component (no `'use client'`), so calling `Date.now()` while rendering a dynamic page is fine and causes no hydration mismatch. One gap: after an automatic failure the notice is misleading (F2).
7. **Tests.** Concurrent double call: fails without `autoInFlight`, because both calls pass the empty-rows check before either inserts. Sequential double call and existing queued row: fail without the DB check. Failure-logged: fails without the try/catch. Flag off and hidden chapter: these **would still pass without the new code**, because `generatePrompts` has its own flag and hidden guards (F3). `scheduleAutoIllustration` is untested, and turns tests now run the real auto path detached (F4).

## Findings (ranked)

- **F1, low, owner-decision.** `illustration-actions.ts:56` / `chapter-illustration.ts:188`. While the automatic job is in its prompt stage there are no rows yet, so the notice and the "Generate images" button both show. Clicking the button starts a second full batch, which doubles the spend. Option: have `regenerateChapterImages`, or the action, also skip when `autoInFlight` holds the chapter (export a `isAutoIllustrating(chapterId)`). That covers the single local process. Or accept the risk, since the notice already says the button is a fallback.
- **F2, low, fix-now (small).** `chapter-illustration.ts:230-235`. When the automatic path fails before any rows exist (summarizer error, missing key, prompt write failure), it only logs. The GM sees "Images are being generated" for 10 minutes, then just the button, with no error. The manual path writes a `failed` placeholder row (`illustration-actions.ts:62-73`). Doing the same here would show the error, and because failed rows do not block the guard, a later call can still retry.
- **F3, low, fix-now (test).** `chapter-illustration.test.ts:403-408, 421-429`. The flag-off and hidden-chapter tests do not prove that the summarizer was skipped (the `callStructured` mock is not counted), and they pass even without the guard in `autoIllustrateChapter`. Counting `callStructured` calls would make them prove "zero model calls".
- **F4, low, fix-now (test hygiene).** `turns.ts:3, 1000-1003`. `turns.test.ts` does not mock `next/server`'s `after` or `@/lib/engine/chapter-illustration`. So every publish in a turns test throws out of `after()` and starts the real `autoIllustrateChapter` detached against that file's Supabase mock, and the work outlives the test. It is harmless today (all errors are caught), but it can leak into later tests. Mocking `next/server` (as `illustration-actions.test.ts:16` does) gives one place to add a small `scheduleAutoIllustration` test: it never throws, it uses `after` when available, and it falls back when `after` throws.

## Checks (from apps/web)

`npm run typecheck`: **fails**, but only in another Builder's file, `src/lib/engine/character-refs-loader.ts` (reference-image work, out of this scope). The generated DB types lack `entities.aliases` and `entity_reference_images.is_primary`. No errors in any file this change touched.
```
src/lib/engine/character-refs-loader.ts(39,49): error TS2345: ... column 'aliases' does not exist on 'entities'.
src/lib/engine/character-refs-loader.ts(49,22): error TS2339: Property 'storage_path' does not exist on type 'SelectQueryError<"column 'is_primary' does not exist on 'entity_reference_images'.">'.
...
EXIT=1   (unique files with errors: src/lib/engine/character-refs-loader.ts)
```

`npm test`:
```
 Test Files  233 passed (233)
      Tests  3043 passed | 1 skipped (3044)
   Duration  13.52s
EXIT=0
```

## Skipped

No build, lint, app run, git or DB commands (per handoff). I did not mutate the code to check that each test fails; the failure behaviour above comes from reading the code.

## Open questions for the owner

- F1: guard the manual button during an automatic run, or accept the occasional duplicate batch?
