# Done: review of token usage meter (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Read-only review; only this note written.

## Verdict: REQUEST CHANGES

The aggregator is sound and the privacy filter is correct. Two things stop it from being an honest meter: (1) PostgREST's 1000-row limit means the 10,000 cap can never be reached, so totals go partial without the notice; (2) background roles write rows with `user_id = null`, which this page never shows, and the coverage list does not say so.

## Ranked findings

1. **fix-now — the cap notice can never show; totals go partial without a warning.** `apps/web/src/app/settings/usage/page.tsx:15,40,43`. `supabase/config.toml:13` sets `max_rows = 1000` (hosted Supabase also defaults to 1000). PostgREST cuts any response at 1000 rows whatever `.limit(10000)` asks for, so `rows.length >= USAGE_ROW_CAP` is never true. A user with more than 1000 calls in the period sees the newest 1000 as if they were the whole total, with no notice. Fix: either set `USAGE_ROW_CAP = 1000` (the notice then works), or page through with `.range(i, i+999)` until a short page comes back or 10,000 is reached. Add a page test that returns exactly the cap and checks the notice. (`spending/page.tsx:21` has the same silent 1000-row truncation in the spend total. That is outside this change but worth its own ticket, since the number is money.)

2. **fix-now (done note) / owner-decision (behaviour) — background calls are invisible.** These callers record with `createUsageRecorder(storyId, null)`: `lib/engine/extraction-worker.ts:135`, `lib/engine/memory-worker.ts:120,158`, `lib/engine/beat-check.ts:177`, `lib/engine/turns.ts:1450`, `lib/moderation/moderate.ts:84`. Their rows have `user_id = null`, so `.eq('user_id', user.id)` drops them. Extraction and memory run on every chapter, so the meter undercounts real token use (Claude bridge and Ollama included). The coverage list names extraction and memory as callers that write a row. That is true, but it reads as if they show on the page, and they do not. The page copy says "Tokens used by your account" and should not suggest it is complete. Owner decision: also count null-user rows from stories the user owns, as a "story background" line, or pass the owner id into those recorders. The second option is a separate job: it touches engine files and also changes what the spend cap counts.

3. **fix-now (done note) — agy rows always record 0 tokens.** `scripts/agy-image-bridge.mjs:328` returns `usage: {prompt_tokens: 0, completion_tokens: 0, cost: 0}` every time, and `media-gateway.ts:199-201` records that. The agy meter can only count calls; its token share is always 0%. The coverage list should say so. The page could also show "calls only" for that connection; that is the owner's call.

4. **fix-now (done note) — Ollama streamed narration probably records 0 tokens. Inferred, not tested.** `gateway.ts:361-365` sends `usage: {include: true}` (an OpenRouter extension) but no `stream_options: {include_usage: true}`. Ollama's OpenAI-compatible `/v1` stream does not send usage without that option, so `ollama/` narrator rows likely show 0 tokens. Non-streamed Ollama calls (structured roles) do return `usage`, and `normalizeUsage` (`gateway.ts:126-142`) reads it. The **Claude bridge does record tokens**: `scripts/claude-bridge.mjs:59-62,362-378` converts `input + cache + output` into `prompt_tokens`/`completion_tokens` for both non-stream and stream (final `usage` chunk before `[DONE]`), including failures. The done note's "did not verify" can be replaced with: Claude bridge yes; Ollama structured yes; Ollama streaming probably 0; agy always 0.

5. **owner-decision (low) — every non-prefixed slash slug counts as OpenRouter.** `usage-meter.ts:68`. Anything with a `/` that is not `claude-code/`, `agy/` or `ollama/` is labelled OpenRouter. That is right for every current text and image route. The videographer default `kling-v2.1` (`roles.ts:182`) goes to its own provider (`media-gateway.ts:272`) and falls into Other, which is acceptable. A videographer override such as `kling/v2.1`, or any future non-OpenRouter route with a namespace, would be mislabelled. The prefixes come from `roles.ts` constants in a data table, which meets the "data table, not branches" rule; the OpenRouter rule is a single fallback, not scattered branching. No prefix can shadow another: each ends in `/` and none is a prefix of another.

6. **fix-now (low) — rows dated after `now` are silently dropped.** `usage-meter.ts:127`. `created_at` comes from the database clock and `now` from the app server clock. If the database runs a few seconds ahead, the newest calls disappear from every period. The query already sets the lower bound and nothing sets an upper one, so drop the `at > nowMs` check (or allow a small skew).

7. **nit — model key is trimmed for matching but not for grouping.** `usage-meter.ts:65` vs `:131`. `" x"` and `"x"` would match the same connection but show as two table rows. Harmless.

8. **nit — test gaps.** No test for null token or cost values, period-edge timestamps, the `/x` and `x/` OpenRouter edges, or the page (cap notice, bad `?period=`). See answer 7.

## Answers to the handoff questions

1. **Privacy:** Yes, limited to the signed-in user. `requireUser()` supplies `user.id` from the session, the query is `.eq('user_id', user.id)` (`page.tsx:38`), and it selects only `model, tokens, cost, succeeded, created_at`: no emails, keys, story ids or other users' data. RLS does **not** back it, because the service-role client bypasses RLS. This matches Spending, and `usage_log_select_own` (`20261124000004`) is still marked DRAFT/not applied, so the service role is needed for now. `?period=` is checked by `isUsagePeriod` (`page.tsx:31`); an unknown value, an array (`?period=a&period=b`) or a missing value falls back to `7d` and never reaches the query string unchecked.
2. **Connection mapping:** It matches the strings the routes record. The gateway records the resolved, prefixed model (`activeModel` / `resolved.model`, `gateway.ts:577,597,627,710,968`), not the stripped wire id, and media records `resolved.model` (`media-gateway.ts:213,222`). So `claude-code/sonnet@medium`, `ollama/...`, `agy/gemini-3.8-flash-medium` and OpenRouter slugs all land correctly. It is a data table. Caveat in finding 5.
3. **Aggregation:** Periods are rolling windows from one `now`, applied both in the query (`gte`) and in the aggregator; consistent apart from finding 6. Failed calls are counted in `calls`, `failedCalls`, tokens and cost (`usage-meter.ts:102-112`), which is correct. Null tokens and cost become 0 through `?? 0` and `|| 0`, so no NaN. The cap is applied newest first (`order created_at desc`), so the shown window is the honest recent end, but the notice is broken (finding 1).
4. **Cost:** Summed from `cost_usd` only; no price table. `Number('0.010000')` handles Postgres numeric strings, and the test covers string costs (`0.02` across two string rows). Correct.
5. **Page:** `searchParams` is typed as a Promise and awaited; `requireUser()` runs first. Bar width is `tokenShare * 100%`, and `tokenShare` is 0 when the period total is 0 (`usage-meter.ts:144`), so no NaN. Each bar has `role="meter"` with aria-label, min, max and now; period links use `aria-current="page"`; the error and cap notices use `role="alert"` / `role="status"`. The nav link is at `components/user-menu.tsx:40`. Fine.
6. **Coverage list:** Partly accurate. Corrections: findings 2 (null-user callers are invisible), 3 (agy always 0 tokens) and 4 (Claude bridge records tokens; Ollama streaming probably does not). The universes `nullUsageRecorder` default and the Voice Lab sidecar gap are listed correctly.
7. **Do the tests fail without the code?** Yes for what they cover. Removing failed-call counting, the period filter, string-cost parsing, zero-row connections or the zero-total guard each breaks a named assertion. They would not catch the cap bug, the future-row drop or null-value handling. There is no page test.

## Checks run (from apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

`npm test`:
```
 Test Files  231 passed (231)
      Tests  3007 passed | 1 skipped (3008)
   Start at  01:37:08
   Duration  14.45s (transform 14.61s, setup 0ms, import 49.88s, tests 55.30s, environment 22ms)
EXIT=0
```
(Counts are higher than the Builder's run because other agents' files changed in between; nothing failed.)

## Skipped

No build, database or supabase commands, no model calls (per the handoff). The Ollama streaming conclusion (finding 4) is inferred from the request body, not observed.

## Open questions for the owner

- Should the meter include background (null-user) calls from your stories, and if so as a separate line or folded into the connection totals?
- For agy, show "calls only" instead of a token bar?
