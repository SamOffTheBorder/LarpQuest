# Done: review of usage meter, round 2 (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Read-only review; only this note written.

## Verdict: APPROVE (with two small fix-now follow-ups)

Every round 1 fix-now item is fixed, and the tests for the code fixes fail without them. Paging works as specified. Two small gaps remain: page order has no tie-breaker, and agy model rows still print 0 token columns. Both are one-line or two-line fixes. They can be done without another full review round; the Manager decides.

## Ranked findings

1. **fix-now (low): offset paging has no stable order.** `apps/web/src/app/settings/usage/page.tsx:41-43`. Pages are ordered by `created_at` alone, with `.range()` offsets. `created_at` defaults to `now()`, which is the transaction start time, so rows written in one transaction share a timestamp. Postgres does not promise the same order for tied rows between two separate queries, so a tie that crosses a 1000-row boundary can be counted twice or skipped. Fix: add `.order('id', { ascending: false })` after the `created_at` order (`id` is the uuid primary key, `20260812000006_api_keys_and_usage.sql:27`). A related case: a new row inserted for this user while pages load pushes every offset down by one, so the row at the boundary is counted twice. That needs more than 1000 rows plus a call in flight in another tab, so it is minor. The full fix is keyset paging (`created_at, id` lower than the last row seen). I leave that to the owner (owner-decision, low).
2. **fix-now (low): agy model rows still show "0" tokens.** `page.tsx:132-141`. The connection header now says "Calls only" with no bar (good). But the per-model table under it still prints Prompt 0, Completion 0 and Total 0 for each `agy/` model. That shows agy as 0 tokens, which question 3 rules out. Fix: when `!c.connection.tokensReported`, render "-" in the three token cells, or hide those columns.
3. **nit: `capped` is true when the period has exactly 10,000 rows.** `usage-fetch.ts:38`. That case is complete, but the page calls it partial. To tell the two apart, fetch `cap + 1` rows and trim the extra one. The test at `usage-fetch.test.ts:39` writes down the current behaviour. Harmless.
4. **nit: page size assumes the server's max_rows is at least 1000.** `usage-fetch.ts:4`. If a hosted project sets `max_rows` below 1000, the first page comes back short. The loop then stops early with no notice, which is the round 1 bug again. Supabase defaults to 1000 and `config.toml` sets 1000, so this holds today. The comment already names the dependency.
5. **nit: the page wiring has no test.** The helper is tested, but nothing checks that the page passes `from`/`to` into `.range()`, filters `user_id` on every page, or shows the notice when `capped` is set. This is a small closure (`page.tsx:35-45`) and I read it as correct. A page test like `spending/page.test.tsx` would cover it.

## Answers to the handoff questions

1. **Round 1 findings fixed? Do the tests fail without the fixes?**
   - F1 (cap never reachable): fixed by `fetchUsageRows`. The multi-page test (`usage-fetch.test.ts:23`) and the cap tests fail with the old single `.limit()` design.
   - F2, F3, F4 (done note coverage): corrected in Round 2, item 5 of the done note, and the wording matches my findings. Background attribution is correctly left to the owner.
   - F3 (behaviour): `tokensReported` was added. `usage-meter.test.ts:93` fails if the flag is missing or wrong. See finding 2 for the remaining table cells.
   - F6 (future rows dropped): fixed (`usage-meter.ts:117-130`). `usage-meter.test.ts:67` puts a row 36 s ahead of `now` and fails against the old `at > nowMs` check.
   - F7 (trim grouping): fixed (`usage-meter.ts:133`). `usage-meter.test.ts:86` fails with untrimmed grouping (it would give 3 model rows).
   - F8 (test gaps): added tests for null values, period edges and `/x` / `x/`. These lock in behaviour that was already correct, so they pass before and after, as expected for gap tests. There is still no page test (finding 5).
2. **Paging:** Correct. Inclusive ranges `[0,999]`, `[1000,1999]`, and so on, clamped to the cap (`usage-fetch.ts:32`). Rows come newest first (`page.tsx:42`). The loop stops at a short page, including an empty one (`data.length < to-from+1`); the 2500-row test checks the exact ranges requested. It stops at 10,000 with `capped: true` (tested with 50,000 rows available, 10 calls). A page error returns no partial rows plus the error (tested on the second page), and the page shows the alert instead of partial totals. Caveat: finding 1 (order tie-breaker).
3. **agy rows:** The header shows "Calls only (this route records no tokens)" with no meter bar, and agy's 0 tokens do not change other connections' shares. The per-model table still prints 0s (finding 2).
4. **Anything new:**
   - Privacy: unchanged and correct. Every page query carries `.eq('user_id', user.id)` from `requireUser()`, and only the six needed columns are selected.
   - NaN: none. `tokenShare` is guarded when the total is 0 (`usage-meter.ts:149`). Null and non-numeric values become 0 through `?? 0` and `|| 0`. A failed page never reaches the aggregator.
   - Next.js 16: `searchParams` is typed as a Promise and awaited after `requireUser()`; this is a server component with no `cookies()` call of its own. An array `?period=` falls back to `7d` through `isUsagePeriod`.

## Checks run (from apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

`npm test`:
```
 Test Files  232 passed (232)
      Tests  3021 passed | 1 skipped (3022)
   Start at  01:42:21
   Duration  12.59s (transform 12.70s, setup 0ms, import 43.89s, tests 54.12s, environment 23ms)

EXIT=0
```

## Skipped

No build, database or supabase commands, and no model calls (per the handoff). Nothing failed, so there was no need to separate out other Builders' files.

## Open questions for the owner

- Keyset paging instead of offsets (finding 1, second part): worth it, or is the tie-breaker enough?
- Still open from round 1: count background (null-user) calls from your stories on this page?
