# Handoff: HxH map F1-F3 and usage meter follow-ups

To: Builder (Claude Sonnet subagent). Review by another model afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Map review: `handoffs/2026-11-25-done-hxh-world-map-review.md`, findings F1, F2 and F3 (fix-now). O1 and F4 are not in scope.
- Usage review: `handoffs/2026-11-25-done-usage-meter-review-2.md`, findings 1 and 2.

## Scope

1. **Map F1.** `apps/web/src/lib/world-map/overrides.ts` `validatePins`: reject `widthKm` unless it is a safe integer inside `BOUNDS.widthKm` (find the constant). Add a test for undefined, NaN, Infinity, 99 and 10001.
2. **Map F2.** Extend the name check (`overrides.ts:61`) to also reject U+FFFE, U+FFFF, U+202A-U+202E, U+2066-U+2069 and lone surrogates (`/\p{Cs}/u` or a well-formed check). Write the characters as `\u` escapes in source, never literal. Add tests.
3. **Map F3.** In `overrides.test.ts:153-170`: assert the exact score breakdown for the fixture; replace the tie-break test with two different seeds of equal score (for example an empty pin list) and assert the first wins.
4. **Usage.** `apps/web/src/app/settings/usage/page.tsx` already appears to have `.order('id', { ascending: false })` after the `created_at` order and "-" in agy token cells. Confirm both, and add or point to a test that would fail without each. Change code only if one is missing.

## Out of scope

- Do not touch the generated map files, the pins file, the map script's seed or anything under `HunterXHunterLarp/`, `NarutoLarp/` or a vault. Never open them.
- No other files. No build, database, SQL, git (including read-only), network, real model or agy calls. Do not restart processes. Never read `.env` files. No new npm deps.
- Tests use invented names.

## Acceptance

From `apps/web` in PowerShell, paste real output:
- `npx vitest run src/lib/world-map src/app/settings/usage src/lib/engine/usage-meter.test.ts` (adjust paths to the real test files)
- `npm run typecheck`

Keep each file's line ending; report byte counts (CRLF vs LF) for changed files.

## Return

Done note: `handoffs/2026-11-26-done-map-and-usage-followups.md` — what changed with file and line, check output, anything skipped. If blocked, write the blocker there and stop. Final message 10 lines or fewer.
