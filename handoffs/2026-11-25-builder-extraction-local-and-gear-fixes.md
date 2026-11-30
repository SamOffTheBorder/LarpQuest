# Builder handoff: extraction local run, review fixes (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-extraction-local-and-gear-fixes.md

## Read first

- Review: `handoffs/2026-11-25-done-extraction-local-and-gear-review.md` (F1, F2, F5 are fix-now; F3, F4 are owner decisions, do not act on them)
- Your previous done note: `handoffs/2026-11-25-done-extraction-local-and-gear.md`
- `apps/web/src/lib/engine/turns.ts` (~913, ~942, ~1018-1040), `src/inngest/functions/queue-sweep.ts`, `extraction-worker.ts`, `memory-worker.ts`, `extractor.ts`, `diff.ts`

## Scope

1. **F1: one extraction run at a time per Node process.** Add a module-level guard (e.g. a shared promise chain or mutex in a small module) used by both the after-publish kick and the cron sweep, so queue drains run one after another, never in parallel. A second caller waits for (or chains after) the running one; it must not drop work silently (if you choose "skip when busy", the running drain must loop until the queue is empty so nothing is left behind; explain the choice). Applies to the extraction drain and the memory drain (memory must not start for a story while its extraction drain is running in this process). Keep the kick non-blocking for publish. No migration, no database lock (cross-process lock is an owner decision, F3).
2. **F2 tests:** two concurrent runs call `runOneExtraction` strictly one after the other (not interleaved); the kick runs extraction before memory; the fallback path when `after()` throws still schedules the drain and cannot throw; a failing drain leaves the publish result unchanged.
3. **F5 prompt:** in `extractor.ts` add that `from` must be the field's full current value exactly as stored, in the same order (generic wording, no genre/universe/media words). Update the extractor test.

## Rules

No build, database, supabase, git (including stash) commands, no real model or agy calls, no restarting the owner's processes, no `.env*` reads, never open `HunterXHunterLarp/` or other campaign folders. No new npm dependencies. Another Builder may be editing import scripts; do not touch them. Run `npm run typecheck` and `npm test` from `apps/web` in PowerShell (Bash vitest has an env issue); paste real tails.

## Acceptance

Scope 1-3 done; typecheck and full suite pass (report any failure outside your files as such, with output); done note lists files changed, real check output, anything skipped.

## If blocked

Write the question in the done note; do not guess on design.
