# Done: token usage meter in settings (2026-11-25)

## What was done

- `apps/web/src/lib/engine/usage-meter.ts`: pure aggregator. Totals per connection and per model (calls, failed calls, prompt, completion, total tokens, cost, token share) for 24h, 7d, 30d and all time. Connections come from a data table keyed on the prefix constants in `roles.ts` (`claude-code/`, `agy/`, `ollama/`); a slug with a provider namespace is OpenRouter; anything else is Other (still counted). All connections are always listed, even with zero rows.
- `apps/web/src/app/settings/usage/page.tsx`: Usage page. Period chosen by `?period=` (default 7d). One section per connection with a share-of-tokens bar, numbers and a per-model table. Cost is summed from `cost_usd` only (Claude, agy and Ollama rows write 0, so they show $0.00; no prices invented).
- `apps/web/src/components/user-menu.tsx`: added a "Usage" item beside Spending (settings navigation).
- Query: service-role client, same as Spending, filtered to the signed-in user, `created_at >= period start` applied in the query, newest first, capped at 10,000 rows. If the cap is hit the page says totals are partial.
- `apps/web/src/lib/engine/usage-meter.test.ts`: covers every period, unknown models, failed calls with tokens, a connection with zero rows, an empty set and period starts.

No migration, no change to `usage_log` or the spend cap, no new dependencies, nothing in the forbidden areas.

## Checks (from apps/web)

- `npm run typecheck`: `tsc --noEmit`, no errors.
- `npm test` tail:
```
 Test Files  230 passed (230)
      Tests  2988 passed | 1 skipped (2989)
   Duration  11.77s
```
No build, no database commands, no page test for the new page (Spending has one; not required by the brief).

## Coverage list: which calls write usage_log

Writes a row (through `createUsageRecorder` into the gateway's `generateStructured` / embedding / media paths, which record every attempt including failed ones): all text roles via `gateway.ts` for any route, including `claude-code/` (Claude bridge) and `ollama/` models, since the route is chosen inside the gateway and the same recorder runs. Also `media-gateway.ts` image (illustrator, including `agy/` images) and video (videographer) calls, validator, world-pitch, schema-editor, extraction, memory, gatekeeper, premise, baseline, beat-check, revision, universes and import callers that pass a recorder.

Gaps to check or fix (not changed here):
- `src/lib/engine/universes.ts` defaults to `nullUsageRecorder` (lines 298, 353). Callers that omit the recorder log nothing. The code guards the canon-bible paths, but other paths may not log.
- Claude bridge and Ollama token counts depend on what those endpoints return in `usage`; if they return none, rows show 0 tokens and the meter understates them. I did not call them to verify.
- The Voice Lab Python sidecar's local LLM (`experiments/voice-lab/tts-service/llm_attribute.py`, `image_prompt.py`, `image_select.py`, `engines/image_engine.py`) has no `usage_log` writes that I could find (no `usage_log` reference in any non-venv Python file), so its token use is invisible to this page.
- Rows with a null `user_id` (or written under another user) are not shown.
- The Voice Lab `cast-voices` route and other API routes pass a recorder; I did not audit each caller beyond the grep.

## Open questions for the owner

- Whether to add logging to the Voice Lab sidecar (separate job; out of scope here).
- Page test and `in-flight` auth behavior are untested beyond typecheck; Reviewer may want a page test mirroring `spending/page.test.tsx`.

## Round 2 (review fixes, 2026-11-25)

Changes:
1. Cap: new `apps/web/src/lib/engine/usage-fetch.ts` (`fetchUsageRows`) pages 1000 rows at a time with `.range()`, newest first, up to 10,000, and reports `capped` when the cap is reached. The page uses it; the notice shows when capped. Tested in `usage-fetch.test.ts` (multi-page, short page, cap reached with more rows, exactly the cap, empty, page error).
2. Removed the upper-bound time check in `usage-meter.ts`; a test covers a row slightly ahead of `now`.
3. `tokensReported` added to the connection table (agy is false). The page shows "Calls only (this route records no tokens)" and no bar for such connections. Bridge unchanged.
4. Models are grouped by the trimmed name. New tests: null tokens/costs/succeeded, rows exactly on the period edge (and just before), `/x` and `x/` go to Other, trimmed grouping, the agy flag.
5. Coverage list corrected (supersedes the Gaps list above):
   - Background calls (extraction, memory, beat-check, moderation, turns.ts:1450) write `user_id = null`, so the page does not show them yet. Owner decision.
   - agy records 0 tokens (the bridge always returns 0), so only calls are counted.
   - The Claude bridge records tokens.
   - Ollama non-streamed calls record tokens. Ollama streamed narration probably records 0 (gateway.ts:361-365); not observed.
   - Unchanged: universes.ts null-recorder default; Voice Lab sidecar writes nothing.

Not changed (owner): Spending, background-call attribution, the OpenRouter catch-all.

Checks (apps/web):
- `npm run typecheck`: `tsc --noEmit`, no errors.
- `npm test`:
```
 Test Files  232 passed (232)
      Tests  3021 passed | 1 skipped (3022)
   Duration  24.06s
```
No page-level test was added; the paging and notice logic is tested through the helper.
