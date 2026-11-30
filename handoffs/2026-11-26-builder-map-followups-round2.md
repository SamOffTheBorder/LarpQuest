# Handoff: HxH world map follow-ups, round 2

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-26-done-map-and-usage-followups-review.md` (all of it).
- Prior brief and done note: `handoffs/2026-11-26-builder-map-and-usage-followups.md`, `handoffs/2026-11-26-done-map-and-usage-followups.md`.

## Fixes

1. `apps/web/src/lib/world-map/overrides.test.ts` (around :69): write every bad character (U+FFFE, U+FFFF, the bidi controls and any others) as `\u` escapes in the source, never as literal bytes. After the edit the file must contain no raw bytes in those ranges; show a byte scan proving it.
2. The exact-score test (583) must pin the island rule: add or move an island pin onto land, so that inverting `component !== main` (or the island check) changes the result. State the mutation you reasoned about and, if you can do it without leaving changes, show the test failing under it, then restore.
3. `overrides.ts:60-61`: move the new comment so the `eslint-disable-next-line` sits directly above the regex line. Run `npx eslint src/lib/world-map/overrides.ts` and paste the output.

## Out of scope

Only `overrides.ts` and `overrides.test.ts`. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or the generated map files. No build, database, SQL, git, network, real model or agy calls. No restarts. Never read `.env` files.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run src/lib/world-map`, `npm run typecheck`, and the eslint command above. Both files are LF today; keep them LF and report counts.

## Return

Done note: `handoffs/2026-11-26-done-map-followups-round2.md`. If blocked, write it there and stop. Final message 10 lines or fewer.
