# Handoff: review HxH map F1-F3 and usage follow-ups

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief: `handoffs/2026-11-26-builder-map-and-usage-followups.md` (the standard).
- Done note: `handoffs/2026-11-26-done-map-and-usage-followups.md`.
- Original findings: `handoffs/2026-11-25-done-hxh-world-map-review.md` (F1-F3), `handoffs/2026-11-25-done-usage-meter-review-2.md` (1-2).

## Files

`apps/web/src/lib/world-map/overrides.ts`, `overrides.test.ts`, `apps/web/src/app/settings/usage/page.tsx`, `page.test.ts`.

## Questions

1. F1, F2, F3, usage 1 and usage 2: fixed, partly or not, with file and line.
2. The name regex is shared with `source`. Could the stricter check reject a valid pins file or `source` value that worked before?
3. Is the surrogate check correct for valid surrogate pairs (for example an emoji in a name)?
4. Does the exact-score test (583) pin the scoring rule, or only the fixture? Would inverting the island rule fail it?
5. The usage `page.test.ts` is a source-text check. Is it robust enough, or would a real render test be cheap? Low priority.
6. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/world-map src/app/settings/usage` and `npm run typecheck`. The Manager counted every file under `src/lib/world-map` and `src/app/settings/usage` as CRLF with 0 bare LF; confirm for the changed files.

## Rules

- Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, any vault or the generated map files.
- No build, database, SQL, git, network, real model or agy calls. No restarts. Never read `.env` files.

## Return

Review at `handoffs/2026-11-26-done-map-and-usage-followups-review.md`: status table, ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
