# Done: item 32 small fixes (points 3, 6, 7) - 2026-11-24

## 1. Failed/queued image rows owner and GM only
- `apps/web/src/app/stories/[storyId]/chapter-images-data.ts` (`buildChapterImageViews`, the visible filter; doc comments): when `canSeeErrors` is false only `complete` rows are kept, so queued and failed rows (and error text) are never serialised for a player. Error is now passed through for failed rows because only managers reach that branch. Callers (`page.tsx`, `chapters/page.tsx`) already pass `canSeeErrors: isGM` (owner or gm), unchanged.
- Comment updated in `illustration-actions.ts` (about line 60).
- Tests: `chapter-images-data.test.ts` rewritten case for managers-only rows, new "players finished images only" case, asserts error text absent from the serialised player result.
- Root cause: the loader returned every row to all members and only blanked the error text, so players saw an "Image failed" row.

## 2. Hidden-chapter check on dormant video path
- `apps/web/src/inngest/functions/generate-chapter-video.ts`: chapter select now includes `hidden_at`, read fresh in the same step that sends prose. If set, the step returns `{ hidden: true }` before any key resolve, download or `generateVideo`; a new `mark-hidden` step sets the `chapter_videos` row to `failed` with "Chapter is hidden; video generation skipped." and returns without throwing (no Inngest retry). Nothing else switched on; no caller added.
- Test added in `generate-chapter-video.test.ts` (no provider call, no key lookup, row failed, no throw).
- Root cause: the video job read chapter prose and sent it to the provider with no `hidden_at` check, unlike image-prompts.ts and chapter-illustration.ts.
- Note: this file had no existing non-retryable pattern (it marks failed and rethrows); I used mark-failed plus return, which Inngest does not retry.

## 3. Free default for voice_caster
- `apps/web/src/lib/ai/roles.ts`: `RECOMMENDED_FREE_MODEL` moved above `LEGACY_DEFAULT_MODELS` (same value, `'openrouter/free'`), and `voice_caster: RECOMMENDED_FREE_MODEL` (about line 173). Stored configs untouched.
- `apps/web/src/lib/ai/performance-profiles.ts`: the `FREE_FALLBACKS` literal now references `RECOMMENDED_FREE_MODEL`, so the free model is defined once.
- `roles.test.ts`: `headDefaults.voice_caster` updated to `'openrouter/free'` (it asserts defaultModelConfig, which derives from the legacy defaults).
- Docs: `docs/docs/reference/model-roles.md` does not mention a voice_caster default (grep found none); not edited.
- Root cause: `LEGACY_DEFAULT_MODELS.voice_caster` was a paid Haiku model, used whenever a config lacked the role.
- Side effect to know: `defaultModelConfig()` (quality-first preset) also now gives voice_caster the free router, since it spreads these defaults.

## Checks (from apps/web)
`npx vitest run`: Test Files 199 passed (199); Tests 2559 passed | 1 skipped (2560).
`npm run typecheck`: tsc --noEmit, no output, exit clean.
(An intermediate run failed on the roles.test headDefaults and the video test mock; both fixed above.)

## Skipped / open questions
- No build, db, git or process commands run.
- Open: should the quality-first `defaultModelConfig()` keep a paid voice_caster? Currently it follows the fallback.
