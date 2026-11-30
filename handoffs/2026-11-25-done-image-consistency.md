# Done: image consistency (Builder, Claude Sonnet)

Brief: `2026-11-25-builder-image-consistency.md`

## What was done
- Fixed art style per story at `stories.turn_config.media.style` (no migration). Zod trimmed, 1 to 300 chars, default is the house manga ink/screentone style. Prepended once at render time as `Art style: <style>.` plus a blank line, then the scene. Owner/GM "Art style" field and Save button next to the illustration switch. Empty resets to the default. No genre/universe/media branching.
- Summarizer system prompt: do not describe style or medium; name every depicted character by the exact entity-list name plus physical description (public prose names only).
- Stale queued rows (older than 15 min): first time, marked failed ("stalled ... Re-running once") and one batch re-run, tagged with the retry marker in the row's `error`. If the stale row already carries the marker, marked failed ("stalled again ..."), no further auto re-run. Rows are never deleted. The chapter page shows stale queued rows as failed/retryable (owner/GM only).
- F1: `generateChapterImagesAction` and `regenerateChapterImages` refuse while a fresh queued row or an auto batch is in flight ("already generating"; a lost race in the `after` job leaves no failed row).
- F2: the auto path writes a failed row if it fails before any row exists.
- F3: flag-off and hidden-chapter tests assert zero `callStructured` calls (flag-off also zero prompt generation).
- F4: `turns.test.ts` mocks `next/server` `after` and `autoIllustrateChapter`; `scheduleAutoIllustration` tests: uses `after`, falls back detached when `after` throws, never throws when the job rejects.

## Files changed (all in apps/web)
Source: `src/lib/engine/image-style.ts` (new), `image-prompts.ts`, `chapter-illustration.ts`, `stories.ts`, `src/app/stories/[storyId]/chapter-images-data.ts`, `illustration-actions.ts`, `illustration-switch.tsx`, `settings/page.tsx`.
Tests: `src/lib/engine/image-style.test.ts` (new), `image-prompts.test.ts`, `chapter-illustration.test.ts`, `turns.test.ts`, `src/app/stories/[storyId]/illustration-actions.test.ts`, `chapter-images-data.test.ts`.
Out-of-scope files untouched.

## Checks (from apps/web)
`npm run typecheck`: clean (tsc --noEmit, no output, exit 0).
`npm test`:
```
 Test Files  235 passed (235)
      Tests  3095 passed | 2 skipped (3097)
   Duration  14.37s
```
No build, database, supabase, git or model calls were run.

## Failed or skipped
Nothing failed. The hidden-chapter test does not assert zero prompt-generation calls, only zero summarizer calls: the hidden guard lives inside `generatePrompts`, so it is entered once.

## Open questions for the owner
1. Wording of the `Art style: ...` prefix is fine as is, or prefer different phrasing?
2. The retry marker is stored in the queued row's `error` column (`Retry of a stalled image batch.`) to avoid a migration. Acceptable?
3. The manual Generate images path always starts a fresh batch after an exhausted retry (the owner asked for it); only the auto path stops.
