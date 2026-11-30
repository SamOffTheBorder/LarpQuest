# Reviewer handoff: extraction local run + gear rules (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-extraction-local-and-gear-review.md

## Read first

Brief `handoffs/2026-11-25-builder-extraction-local-and-gear.md`; Builder's done note `handoffs/2026-11-25-done-extraction-local-and-gear.md`. Changed: `apps/web/src/lib/engine/turns.ts` (+test), `extractor.ts` (+new test), `src/inngest/functions/queue-sweep.ts` (+test), `src/app/api/inngest/route.ts`.

## Questions

1. Can the after-publish kick ever block, delay, fail or reverse a publish (including the detached fallback when `after()` throws)? Is it scheduled only on success?
2. Concurrency: kick + cron + worker routes draining at once. Does `claim_extraction_job` make double-processing impossible? Any risk of runaway loops, unbounded drains inside a request, or memory worker running before extraction for the same chapter?
3. Does the cron sweep honour the same budgets/limits as the worker routes? Any auth bypass (the Inngest route is public in dev)?
4. Prompt rules: generic (CLAUDE.md rule 1: no genre/universe/media wording), clear, and consistent with `diff.ts` (`from` must match exactly; does "full updated value" for list fields conflict with how arrays/strings are compared)?
5. Tests real (would fail on old code)?
6. The Builder saw one failure in `import-reference-images.test.ts` (cyrNamed); another Builder is mid-edit on that file. Note it, do not judge it.

## Rules

Read-only: write only your done note. No git, build, database or supabase commands, no real model calls, no `.env*` reads, never open campaign folders. Run `npm run typecheck` and `npx vitest run turns extractor queue-sweep` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
