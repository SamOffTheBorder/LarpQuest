# Handoff: re-review extraction fixes (local-only triggers)

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- The first review: `handoffs/2026-11-25-done-extraction-local-and-gear-review.md` (F1-F5).
- The fix brief: `handoffs/2026-11-25-builder-extraction-local-and-gear-fixes.md`.
- The owner's added decision: the after-publish kick and the cron sweep run only in local play, never on the hosted site. The Inngest dev signature skip is accepted as-is.
- The done note: `handoffs/2026-11-25-done-extraction-local-and-gear-fixes.md`.

## Files

All under `apps/web`:
- `src/lib/worker/single-flight.ts` (new)
- `src/lib/worker/local-workers.ts` and its test (new)
- `src/lib/engine/turns.ts` and `turns.test.ts`
- `src/inngest/functions/queue-sweep.ts` and its test
- `src/lib/engine/extractor.ts` and its test
- `.env.example`

## Questions to answer

1. **F1:** Does `runExclusive` really stop overlapping drains within one process, across both the kick and the sweep? Can a rejected drain wedge the chain? Is memory ever started during extraction?
2. **Local-only gate:** The rule is `STORYFORGE_LOCAL_WORKERS === '1'`, or `VERCEL` unset and `NODE_ENV !== 'production'`.
   - Check how the owner actually plays locally: read `storyforge-play.bat` at the project root and any launcher scripts it calls. If it uses `next build` and `next start`, `NODE_ENV` is production and the workers would be off unless the flag is set. Say whether the launcher sets the flag and what fix you recommend. Do not edit the launcher.
   - Is the gate checked in both places, the kick and the cron step?
3. **F2 tests:** Are they real? Look at the 1 ms delay workaround in the serialisation test. Does it hide a production race, or only a vitest mock-cache quirk?
4. **F5:** Is the prompt wording correct?

## Rules

- No build, no database, no git, no real model calls.
- Run vitest in PowerShell.
- Do not restart any processes.

## Return

Write `handoffs/2026-11-25-done-extraction-local-and-gear-fixes-review.md` with:
- findings ranked, each with file and line;
- each finding marked fix-now or owner-decision;
- a verdict of APPROVE or REQUEST CHANGES.
