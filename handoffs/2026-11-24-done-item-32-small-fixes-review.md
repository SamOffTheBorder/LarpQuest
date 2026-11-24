# Review: item 32 small fixes (points 3, 6, 7) - 2026-11-24

Reviewer: Claude Opus (subagent). Author: Claude Sonnet. Scope: `handoffs/2026-11-24-done-item-32-small-fixes.md`, `git diff HEAD -- apps/web docs`, CLAUDE.md constraints. Read-only apart from this note.

## Verdict: APPROVE

All three fixes do what the done note claims. Nothing is fix-now. There is one owner decision, and there are two pre-existing issues the Manager should queue as follow-ups.

## Check 1: image rows (owner and GM only)

Correct.
- **The filter** is at `apps/web/src/app/stories/[storyId]/chapter-images-data.ts:51`. When `canSeeErrors` is false, only `complete` rows are kept. At line 58, `error` is passed through for failed rows only, and only managers can reach a failed row.
- **The manager test** is the same owner/GM test used elsewhere, evaluated on the server from the caller's own membership.
  - Play page: `page.tsx:91` sets `isGM = myRole === "owner" || myRole === "gm"`, then `:101` passes `canSeeErrors: isGM`.
  - Chapters page: `chapters/page.tsx:47` and `:54` do the same.
  - `myRole` comes from `getRequestRole` (`story-context.ts:26-41`). That is a service-role read of the caller's own `story_members` row (`story_id` plus `user_id`), cached per request. The client cannot influence it.
- **Players get images only for chapters they may read.** `loadChapterImages` (lines 75-105) calls `assertMember`. It only queries the `allowedChapterIds` of the chapters passed in, and those come from `listChapters` (`chapters.ts:140-167`), which drops `hidden_at` chapters for non-managers using the same owner/gm test. The pure builder also drops rows whose chapter is outside the allowed set, and only complete paths are signed.
- **Other paths that send rows to a browser:**
  - Share page: `share-links.ts:194` selects only `chapter_id, storage_path` with `status = 'complete'`, over chapters that already exclude hidden, archived and rolled-back ones. No error text is sent.
  - A repo-wide grep finds no `chapter_images` use in export, search, API routes or `experiments/voice-lab`. `chapter-card.tsx` and `chapter-images.tsx` import only the type.
- **Tests** (`chapter-images-data.test.ts`) test what they claim. The member result is empty for queued and failed rows, and `'bridge down'` is absent from the serialised player output. Managers see queued and failed rows with the error. The new "finished images only" case returns `['ok']` only.

## Check 2: video path (`generate-chapter-video.ts`)

Correct.
- **Fresh read:** `hidden_at` is selected at line 59, inside the `generate-video` step that sends the prose. The check at line 76 runs before key resolution, image download and `generateVideo` (lines 86-120), so nothing is sent while the chapter is hidden.
  - The image and story reads at lines 58-68 happen before the check, but they are internal database reads and send nothing out.
- **No retry:** the `mark-hidden` step (lines 131-139) marks the row failed and returns without throwing, so Inngest does not retry (function `retries: 2`, line 37).
  - If `mark-hidden` itself threw, the catch would mark the row failed and rethrow, and Inngest would retry. The memoised `generate-video` result (`hidden: true`) means a retry still sends nothing.
- **Failed text not shown to players:** `chapter_videos` rows reach a browser only through `share-links.ts:195`, which is complete-only and sends `storage_path` only.
- **No caller or switch added:** the function is registered only in `app/api/inngest/route.ts` (pre-existing). `requestChapterVideo` still has no app caller, so the path stays dormant.
- **Test** (`generate-chapter-video.test.ts`, hidden case) asserts:
  - the run resolves with no throw
  - `generate` is not called
  - no key lookup happens
  - an update has `status: 'failed'` with an error matching /hidden/i
  - no update has `status: 'complete'`

## Check 3: `voice_caster` free default

Correct.
- **Defined once (rule 6):** `RECOMMENDED_FREE_MODEL = 'openrouter/free'` is at `roles.ts:120`. `LEGACY_DEFAULT_MODELS.voice_caster` references it at `roles.ts:173`. The `FREE_FALLBACKS` list in `performance-profiles.ts` now imports it instead of repeating the literal.
- **No model string at a call site:** `cast-voices.ts` calls `callStructured` with `role: VOICE_CASTER_ROLE` and the story's `modelConfig`. The model is resolved through `resolveModelChoice`.
- **Stored configs untouched:** no migration and no config rewrite.
  - `defaultModelConfig()` (`roles.ts:333-335`) has no production caller, only tests. New stories use `fastDefaultModelConfig()` or a creation preset, and both set `voice_caster` explicitly.
  - The real effect is therefore the `resolveModelChoice` fallback (`roles.ts:~473`). It applies to a stored config that has neither a `voice_caster` entry nor a bookkeeper tier (`voice_caster` is in the bookkeeper tier, `roles.ts:38`).
- **Accepted by the OpenRouter route:**
  - The gateway handles `openrouter/free` explicitly. `gateway.ts:259-263` exempts it from the 404 fallback, so there is no loop.
  - `allFreeOpenRouterModelConfig()` already sends every text role, `voice_caster` included, to this id. That preset ships through `settings-actions.ts:295` and `premise-model-grid.tsx:58`, and is covered by `roles.test.ts:409`.
  - `knownModelModality` (`roles.ts:311-312`) excludes the id, so modality behaviour is unchanged.
- **usage_log still written (rule 8):** `callStructured` records usage on success (`gateway.ts:595`, `:625`) and on failure after submission (`gateway.ts:576`, `recordFailedUsage`).
  - Cost comes from the provider's `usage.cost`. `normalizeUsage` (`gateway.ts:126-141`) turns a missing or invalid value into 0, so a free call logs `costUsd: 0`.
  - `model-cost-kind.ts:57` classifies the id as free, so the budget and UI treat it as no-cost.
- **Test:** `roles.test.ts:182-195` asserts that `resolveModel(role, {})` returns `headDefaults[role]` with `usedFallback: true`. `headDefaults.voice_caster` is now `'openrouter/free'`, so the test exercises the new fallback.

## Check 4: rule 1 and test honesty

- No conditional on genre, universe or media type was added in any changed file.
- Each new or changed test asserts the behaviour its name claims. I found no assertion that would pass trivially.

## Findings

1. **owner-decision.** `roles.ts:173`, through `roles.ts:333-335`: the quality-first `defaultModelConfig()` now also gives `voice_caster` the free router.
   - **Recommendation:** keep it free. Voice casting is bookkeeping, its output is Zod-validated with one retry, and `defaultModelConfig()` has no production caller.
   - **Caveat:** `openrouter/free` routes to free providers that may log prompts. Character descriptions will go to them for any story whose stored config has no `voice_caster` entry and no bookkeeper tier. If the owner does not want that, the alternative is to set a paid `voice_caster` explicitly in `defaultModelConfig()` only, leaving the fallback free.
2. **Minor, optional (not fix-now).** `generate-chapter-video.ts:133-136`: the `mark-hidden` update does not check its returned `error`, so a failed write leaves the row at `running`. The existing `mark-failed` step (lines 163-168) and `mark-running` have the same pattern, so this matches file style. It can be folded into a later tidy-up.
3. **Pre-existing (not this round), recommend a follow-up.** `supabase/migrations/20260823000001_chapter_media.sql:51-55`: `chapter_images_select` and `chapter_videos_select` gate on `is_story_member(story_id)`.
   - Any member can read every row directly with their own auth client, including error text, queued and failed rows, and rows for hidden chapters.
   - The storage policies at lines 77-87 let any member read objects in the chapter-images and chapter-videos buckets, including objects for hidden chapters.
   - The app-level filter in this round is correct, but it is not the only line of defence. The follow-up should restrict non-complete and hidden-chapter rows and objects to owner/gm in RLS, written as a new migration.

## Checks run (from `apps/web`)

`npx vitest run` (vitest v4.1.10):
```
 Test Files  199 passed (199)
      Tests  2559 passed | 1 skipped (2560)
   Start at  01:00:32
   Duration  9.06s (transform 8.81s, setup 0ms, import 32.56s, tests 22.83s, environment 18ms)
```

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

exit=0
```
`tsc` printed no diagnostics. The `exit=0` line is the exit status of the `tail` in my pipeline, not of `tsc`. The background command as a whole exited 0, and with no diagnostic output that means the typecheck is clean.

Not run, per the brief: build, database commands, model calls, git writes, process start or kill.
