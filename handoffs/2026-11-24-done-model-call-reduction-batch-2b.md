# Done: model-call-reduction batch 2b (review fix-now items)

Nothing is wired. No database, supabase, model or git-changing commands; package.json and lock untouched.

## Fixes

1. Prefilter fails closed (`src/lib/moderation/prefilter.ts`, `prefilter.test.ts`)
   - Unknown or non-string rating returns `{ tripped: true, matches: [], reason: 'unknown_rating' }`; never throws.
   - Non-string submission content returns tripped with `reason: 'invalid_submission'`.
   - Non-string story terms are skipped (`storyTerms: readonly unknown[]`).
   - Unused `PrefilterError` removed (grep over src and scripts: no hits).
   - Tests: unknown rating (including undefined), non-string submission, non-string terms.
2. Arc summary text (`src/lib/memory/arc-compaction.ts`, `arc-compaction.test.ts`)
   - `buildArcSummaryText` now returns `ArcSummaryTextResult`: `{status:'ok', text}` or `{status:'empty', reason:'no_live_chapters'|'no_content'}`.
   - A latest entry alone over budget is truncated on a word boundary with ` [truncated]`, never returned empty.
   - Future 2.5b caller must handle `status: 'empty'` and must not store it.
   - Tests: truncation, both empty results. 15/15 in that file.
3. Retrieval ranking (`scripts/measure-retrieval.ts`, test)
   - `Hit` carries `score` (similarity or FTS score). `topKeys` filters live hits, stable-sorts chapter and arc hits together by score, then cuts to k.
   - `hitKey` gives `ch:<n>` or `arc:<from>-<to>`, so an arc and a chapter with the same number are distinct. Overlap works on keys.
   - Tests: combined sort before cut, distinct keys.
4. Retrieval script requests (`scripts/measure-retrieval.ts`)
   - Fixture is parsed first; an empty queries list prints "no recorded queries: skipped" and returns before reading env or making any request.
   - Non-live read, vector RPCs, FTS RPC and the FTS probe throw with status and first 300 body chars on failure. Only a 404 on the probe means FTS not installed.
5. Fixture id `capability-positive-locked` renamed to `capability-positive-unusable` (`scripts/fixtures/code-check-snapshots.json`).

## Checks (from apps/web)

- `npm run typecheck`: clean (no errors).
- `npx vitest run`: Test Files 219 passed (219); Tests 2884 passed | 1 skipped (2885).
- Scripts tests via scratchpad config (`measure-code-checks.test.ts`, `measure-retrieval.test.ts`): Test Files 2 passed; Tests 14 passed (14).

## Skipped

- 2.6 live retrieval run: still skipped (queries fixture empty, no requests made).

## Owner decisions (unchanged, not acted on)

1. Pack coverage gaps.
2. Evasion hardening.
3. Replace versus fallback for the code-built arc summary.
