# Handoff: review HxH map follow-ups, round 2

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-map-followups-round2.md`.
- Done note: `handoffs/2026-11-26-done-map-followups-round2.md`.
- Prior review: `handoffs/2026-11-26-done-map-and-usage-followups-review.md`.

## Files

`apps/web/src/lib/world-map/overrides.ts`, `overrides.test.ts`, and `fit.ts` (the builder says it was mutated and restored).

## Questions

1. Fix 1: are all bad characters in `overrides.test.ts` written as `\u` escapes, with zero bytes >127 in both files? Do the escapes still cover U+FFFE, U+FFFF, U+202A-U+202E, U+2066-U+2069 and lone surrogates, so the tests still exercise the `CONTROL` regex?
2. Fix 2: does the 588 exact-score test now fail if the island rule (`component !== main` in `fit.ts`) is inverted? Is `fit.ts` unchanged from before (compare against the prior review's citations)?
3. Fix 3: the builder removed the `eslint-disable-next-line` instead of moving it, because eslint called it unused. Is that correct (does `no-control-regex` or `no-misleading-character-class` fire on the regex without it)? Run `npx eslint src/lib/world-map/overrides.ts`.
4. Incident: the builder rebuilt `overrides.test.ts` from memory after a failed write (the file is untracked). Read the whole test file. Are any tests missing or weakened compared with what the prior review and the round 1 done note describe (`handoffs/2026-11-26-done-map-and-usage-followups.md`)? List anything that looks lost.
5. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/world-map` and `npm run typecheck`. Report LF/CR counts for both files.

## Rules

Review only; do not edit the files under review. Scratch probes go in your temp directory, not the repo. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or the generated map files. No build, database, SQL, git, network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-map-followups-round2-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
