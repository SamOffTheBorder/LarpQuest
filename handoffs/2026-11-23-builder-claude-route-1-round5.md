# Handoff: Claude bridge, round 5: one test still fails now and then under load

**From:** Manager  **To:** Builder (the same Codex session that built the bridge)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` follow-up (tests only)

## Goal
The bridge is accepted. One of its tests is not reliable: after your round 4, another builder's full-suite run at 01:03 failed in `claude-bridge.test.ts` > "settles and cleans up even if a child never closes" with `Error: Condition not reached` at `claude-bridge.test.ts:58:9`, called from `:278:74`. The same file passed three times alone, and in three other full runs since. So the test still waits on real time somewhere (the `eventually` helper polls the wall clock) and loses the race when many test files run at once. Make every test in the file independent of wall-clock timing. Test code only.

## What to do
1. Find every use of the polling helper and every real `setTimeout`/`setImmediate` wait in `apps/web/src/lib/ai/claude-bridge.test.ts`. For each, replace the wait with something deterministic: await the handler's own promise, await a promise the fake resolves when the awaited thing happens (spawn called, write called, file created), or drive the injected clock. Where the handler gives no such hook, add one to the fake (not to the bridge).
2. If one remaining case truly needs the bridge to expose a hook, stop and describe it instead of changing `claude-bridge.mjs`.
3. Prove it: run the bridge test file 10 times in a row, and the full suite 3 times in a row, and paste all totals. If you can make the old test fail on demand (for example by running the file 4 times in parallel), show that the new one does not.

## Scope
- **Do:** `apps/web/src/lib/ai/claude-bridge.test.ts`; a `## Round 5` section appended to `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md`.
- **Do not touch:** `claude-bridge.mjs`, anything else. Other builders are editing `apps/web/src/lib/import/` and `apps/web/scripts/run-import.ts`, `dry-run-import.ts` now: failures and typecheck errors there are reported, not fixed.
- Checks from `apps/web`: as in item 3 (`npm test -- --configLoader native --pool threads …`), `npm run typecheck`. No bridge start, network, database, build or git steps.

## Return format
The `## Round 5` section: each wait you found (line), what replaced it, the run totals, anything left that still depends on real time and why.

## If blocked
Write the question in the done note and stop.

## Gate
None.
