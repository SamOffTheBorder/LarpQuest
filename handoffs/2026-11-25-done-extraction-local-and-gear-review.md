# Done (review): extraction local kick + gear rules (2026-11-25)

Reviewer: Claude Opus. Author: Claude Sonnet. Read-only review; this note is the only write.

## Verdict

REQUEST CHANGES. One fix-now finding (F1). Publication safety is sound; the problem is concurrent drainers corrupting entity state.

## Ranked findings

**F1 (fix-now, high): concurrent drainers cause out-of-order extraction and lost entity updates.**
- `apps/web/src/lib/engine/turns.ts:942` and `:1018-1040` add a drainer on every publish. `src/inngest/functions/queue-sweep.ts:18` adds another every 5 minutes. Nothing serialises them.
- `claim_extraction_job` (`supabase/migrations/20260812000005_extraction_queue.sql:42-63`, `for update skip locked`) stops two drainers claiming the same row. It does not stop drainer A claiming chapter N while drainer B claims chapter N+1 of the same story.
- `extractAndApply` (`extraction-worker.ts:97-177`) reads the entity snapshot once, checks `from` in JS (`diff.ts:116`), then `apply_entity_update` (`20260813000002_turn_and_entity_operations.sql:36-39`) overwrites the whole `data` jsonb with no compare-and-set on the database side. B extracts N+1 against pre-N state and its write overwrites A's changes on any shared entity. A's `entity_history` row survives but `entities.data` loses it, so history and state disagree.
- The fight split triggers it on every split, not just occasionally. `continueFight` (turns.ts:913) calls `generateTurn` for the continuation (turns.ts:1092), which schedules its own kick. The outer publish then schedules a second kick (turns.ts:942). Next's `after()` queue is p-queue with default (unbounded) concurrency (`node_modules/next/dist/server/after/after-context.js:32`), so the two drains run in parallel in the same request. It also happens in the owner's backlog scenario (chapters 2-6 queued): the first kick and the next cron tick drain in parallel.
- Suggested fix, within scope: a process-level single-flight guard shared by the kick and the sweep, e.g. a helper next to `drainQueue` keyed by queue name. If a drain is in flight, a new caller skips it (or sets a "run again" flag), so only one extraction drainer runs per process. Locally this covers kick + kick + Inngest-dev cron, because Inngest dev calls back into the same Next server. Add a test showing two concurrent kicks call `runOneExtraction` serially.
- Cross-process (Vercel kick + Vercel cron + Inngest Cloud) needs a database guard: a claim that skips any story with an in-flight `claimed` row, or a per-story advisory lock. That is a migration, so it is an owner decision (F3).

**F2 (fix-now, low): test gaps.**
- `turns.test.ts:1130-1137` checks that drain ran twice, not that the extraction runner went first and the memory runner second. Assert the runner identity and order, as `queue-sweep.test.ts` does.
- No test for the detached fallback when `after()` throws (turns.ts:1037-1039).
- No test that generateTurn's result is unchanged when the kick's callback rejects. Today this holds only by construction.

**F3 (owner-decision, medium): production behaviour changes, not only local play.**
- The kick also runs on Vercel inside the generate request's `after()` window. That is up to 45 s for extraction plus 45 s for memory (`drain.ts:28-34`), counted against that route's maxDuration.
- If the function is killed mid-job, the row stays `claimed` until stale recovery (5 min). Nothing is lost, but expect more stale reclaims.
- If production has Inngest Cloud keys, `queue-sweep` also runs there every 5 minutes, alongside the Vercel and GitHub cron.
- Related, pre-existing: the 5-minute stale reclaim (`extraction-worker.ts:40`) can re-claim a chapter whose slow extraction (local model) is still running. With three drainers that is more likely. Options: gate the kick and sweep to local (an env flag), raise the stale window, or add the database guard from F1.

**F4 (owner-decision, low): Inngest route auth in dev.**
- `inngest/client.ts:31` sets `isDev` when `NODE_ENV !== 'production'`, so the serve handler skips signature checks. Anything that can reach the dev server can invoke `queue-sweep`.
- The effect is limited to draining queues: normal work under the per-story budget guard. This exposure already applied to the research functions; nothing new in kind.
- Production requires the signing key. Worker routes and their auth are unchanged (verified: `api/worker/*/route.ts` untouched by this diff).

**F5 (fix-now, nit): prompt wording.**
- `extractor.ts:44-46`: "full updated value" is consistent with `diff.ts`. A field is replaced whole, and `from` is compared by canonical JSON, which is order-sensitive for arrays.
- Suggest adding "and `from` is the field's full current value exactly as shown, in the same order". Otherwise models tend to put only the changed item in `from`, and the diff is rejected as `stale_value`.
- Wording is generic (CLAUDE.md rule 1 holds). There are no conditionals, and the example nouns are cross-genre.

## Answers to the brief's questions

1. **Can the kick affect a publish?** No. It is scheduled after the publish RPC succeeds and after the duration, fight and beat steps (turns.ts:942). It is not awaited, its own try/catch swallows errors, and the detached fallback `void run()` cannot throw synchronously. It is never reached on `fail`/`retry`/throw paths (it sits inside `if (outcome.action === 'publish')` after the RPC check). A failed job is recorded as `failed` by the runner, and the drain stops on error (`drain.ts:79-87`).
2. **Concurrency.** Double-claiming one row is impossible, except for stale reclaim of a slow job. Parallel processing of different chapters of the same story is possible and harmful: see F1.
   - No runaway loops: each drain is capped at 25 jobs / 45 s and stops on error or an empty queue.
   - The memory queue is independent of extraction; it is enqueued at publish, not gated on extraction. The kick runs memory after extraction, but a parallel drainer can still run memory for a chapter first. That ordering already existed with the separate cron routes.
3. **Budgets and auth.** The cron uses the same `drainQueue` defaults and the same runners, so the per-story budget guard is inside the runner.
   - Deadlines differ slightly: the route catches the error and returns 200, while the cron lets it fail the last step. `retries: 0` makes that harmless.
   - Auth: see F4.
4. **Prompt.** Generic and clear, and consistent with `diff.ts`. See the F5 nit.
5. **Tests.**
   - The `after()` count of 2 (turns.test.ts:1110) would fail on the old code, which called `after()` once.
   - The swallow test and `queue-sweep.test.ts` are real.
   - The extractor tests are string checks: adequate for prompt rules.
   - Gaps are listed in F2.
6. `import-reference-images.test.ts` (cyrNamed) failure is noted and not judged; another Builder is mid-edit on that file. It is outside the filtered run below.

## Checks (real output, from apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT 0
```

`npx vitest run turns extractor queue-sweep`:
```
 Test Files  3 passed (3)
      Tests  136 passed (136)
   Duration  1.00s (transform 547ms, setup 0ms, import 389ms, tests 755ms, environment 0ms)
EXIT 0
```

## Skipped

No build, git, database, supabase, or model calls (per brief). The full suite was not run; only the filtered run the brief named.
