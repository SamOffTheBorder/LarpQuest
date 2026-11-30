# Done (re-review): extraction fixes, local-only triggers (2026-11-25)

Reviewer: Claude Opus. Author: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-extraction-local-and-gear-fixes.md`. Read-only review; this note is the only write.

## Verdict

APPROVE. F1, F2 and F5 from the first review are fixed. The local-only gate is correct and checked in both places. No finding blocks. The findings below are low-severity hardening.

## Ranked findings

**R1 (low, fix-now if cheap, else owner-decision): anchor the chain on `globalThis`.**
- `apps/web/src/lib/worker/single-flight.ts:18` keeps `tail` as module state. Serialisation holds only while the kick and the sweep share one module instance.
- Today they do. The kick's only caller is the route handler `src/app/stories/[storyId]/turns/[turnId]/generate/route.ts:77`, and the sweep runs in the `/api/inngest` route handler. Both are app route handlers in the same server bundle layer, so they share one module cache.
- Two cases could break that silently: a dev HMR re-evaluation of `single-flight.ts`, or a later caller from a `'use server'` action (Next bundles server actions in a separate layer). Storing the tail on `globalThis[Symbol.for('storyforge.drainTail')]` is a three-line change and removes both risks.

**R2 (low, fix-now): no unit test for `runExclusive` itself.**
- Wedge-safety holds by construction. `single-flight.ts:22-25` maps both outcomes of `result` to `undefined`, so a rejected job never blocks the next one. The caller still gets the rejection through `result`.
- Only the turns tests cover this, indirectly: later tests run on the real chain after a rejecting drain. Add `single-flight.test.ts` with three cases: (a) a job that starts after a rejected job still runs; (b) jobs run in FIFO order and never overlap; (c) the caller of the rejected job sees the rejection.

**R3 (low, owner-decision): one hung job holds the chain for a long time. It is bounded, not permanent.**
- `drainQueue` checks its 45 s budget only between jobs (`src/lib/worker/drain.ts:72`). One extraction can take up to `AI_REQUEST_TIMEOUT_MS` per model attempt (default 900 000 ms, `src/lib/env.ts:78`), plus the Zod retry. Every later kick and sweep drain waits behind it.
- If the Inngest dev step's HTTP call times out while it waits, the step fails (`retries: 0`). Its queued drain still runs once the chain frees. Nothing is lost.
- Side benefit: locally, the chain also stops the old stale-reclaim problem from F3. No second in-process drainer can re-claim a slow job after 5 minutes.
- Option: a per-job timeout inside the drain. Not needed now.

**R4 (low, owner-decision): the worker routes are not in the chain.**
- `src/app/api/worker/extract/route.ts:36` and `src/app/api/worker/memory/route.ts:22` call `drainQueue` directly. On the hosted site this is correct: they are the only drainers there.
- Locally they run only if someone calls them by hand. Wrapping them in `runExclusive` is harmless and would make those manual calls safe too. The brief kept the routes unchanged, so this is the owner's call.

**R5 (info): launcher and gate.** See Q2 below. No change needed now.

## Answers to the brief's questions

1. **F1.**
   - `runExclusive` enqueues synchronously. There is no `await` between reading `tail` and writing it, so two callers can never both chain onto the same predecessor. Drains therefore run strictly one after another within one module instance (see R1).
   - The kick (`src/lib/engine/turns.ts:1032-1035`) runs extraction and then memory as one exclusive unit. The sweep (`src/inngest/functions/queue-sweep.ts:22-25`) wraps each drain separately, and both sweep drains go through the same chain. Memory therefore never runs while an extraction drain runs in this process.
   - A kick can slot in between the sweep's two drains. That is harmless: the kick is itself extraction then memory.
   - A rejected drain cannot wedge the chain: `tail` swallows both outcomes. A hung drain delays the chain but is bounded (R3).
   - No other in-process caller runs `runOneExtraction` or `runOneMemoryJob` outside the chain, except the worker routes (R4).
2. **Local-only gate.**
   - `src/lib/worker/local-workers.ts:37-40` implements the stated rule exactly.
   - It is checked in both places, before any work: `turns.ts:1021` (before `after()` is called) and `queue-sweep.ts:21` (before any step). In Inngest each step re-enters the handler from the top, so the gate is re-checked on every step.
   - The sweep's early return also skips `sweepDeadlines`. That is fine: the sweep is new, and hosted deadlines run on their existing cron.
   - **Launcher:** `storyforge-play.bat:130` runs `node node_modules\next\dist\bin\next dev -p 3100`. The older `storyforge-local.bat:143` runs `npm run dev`, which is also `next dev`. Both mean `NODE_ENV=development`, so the workers are on by default. Neither launcher sets `STORYFORGE_LOCAL_WORKERS`, and neither needs to today.
   - I checked the env file key names only, never values: no `VERCEL=` or `VERCEL_ENV=` key exists in `apps/web/.env*`.
   - **Recommendation:** no launcher change now. Add `set "STORYFORGE_LOCAL_WORKERS=1"` to the launcher only if local play ever moves to `next build` + `next start`. Also note that `vercel env pull` writes `VERCEL_*` keys into `.env.local`, which could switch the workers off silently. Setting the flag in the launcher would guard against that if the owner wants belt-and-braces.
3. **F2 tests are real.**
   - The serialisation test (`turns.test.ts:1160-1188`) would fail without `runExclusive`: the two `extraction:start` events would interleave.
   - The order test (`:1129-1158`) asserts runner identity and order.
   - The `after()`-throws test (`:1204-1211`) and the publish-unchanged test (`:1213-1229`) cover the other two gaps.
   - The sweep gate test and the helper rule tests are direct.
   - **The 1 ms delay (`:1183`) does not hide a production race.** `runExclusive` enqueues synchronously, so the order in which the two kicks reach it cannot change serialisation, only which kick goes first. Both kicks produce the same event sequence, so the assertion does not depend on that order either.
   - The reported symptom (a second same-tick dynamic `import()` resolving the unmocked `drain`) is a vitest module-runner behaviour. The ESM spec guarantees a single module record per specifier in Node and in the Next bundle.
   - The test passed 5/5 when run in isolation.
4. **F5.**
   - The wording at `src/lib/engine/extractor.ts:47-48` is correct: "`from` must be the field's full current value exactly as shown, in the same order, not only the part that changed." It matches `diff.ts`, which compares `from` by canonical JSON and is order-sensitive for arrays. "As shown" fits, because the model sees the snapshot.
   - It is generic: no genre, universe or media words. The test asserts it (`extractor.test.ts:9`).

## Checks (real output, apps/web, PowerShell)

`npx vitest run src/lib/engine/turns.test.ts src/lib/engine/extractor.test.ts src/inngest/functions/queue-sweep.test.ts src/lib/worker`:
```
 Test Files  6 passed (6)
      Tests  159 passed (159)
   Duration  1.13s (transform 914ms, setup 0ms, import 753ms, tests 1.03s, environment 0ms)
EXIT 0
```

`npx vitest run src/lib/engine/turns.test.ts -t "serialises concurrent kicks"`, 5 runs:
```
run 1..5 : Tests  1 passed | 136 skipped (137)   (all five)
```

## Skipped

- No build, database, git, model calls or process restarts (per brief). I did not run typecheck or the full suite; the brief asked for vitest only.
- I read no env values, only key names via `grep -l`.
- The import-reference-images and vault-universe files are being edited by other builders. They were outside the filtered run and were not judged.

## Follow-up: single-flight hardening

Done note reviewed: `handoffs/2026-11-25-done-single-flight-hardening.md`. Files: `apps/web/src/lib/worker/single-flight.ts` and `single-flight.test.ts` (new).

**Verdict: APPROVE.** R1 and R2 are closed. There are no findings to fix.

- **R1, the global chain (`single-flight.ts:20-37`):**
  - `Symbol.for('storyforge.worker.single-flight')` uses the process-wide symbol registry, so a reloaded or duplicated module copy resolves the same key.
  - On first use, `state()` creates the holder lazily with `??=` (line 26). The code is synchronous, so two callers cannot race to create it.
  - `runExclusive` reads the holder and replaces `tail` in one synchronous step (lines 30-35), so the enqueue is still atomic.
  - The rejection-swallowing `tail` is unchanged, so a failed job still cannot wedge the chain, and the caller still gets the rejection through `result`.
  - `tail` lives on a mutable holder object rather than as the global value itself. A stale module copy therefore still sees updates, which is correct.
- **R2, the tests (`single-flight.test.ts`):** all three are real.
  - Case 1 (line 13) fails if `tail` does not swallow rejections: the next job would never run and would reject with `boom`.
  - Case 2 (line 22) checks FIFO order and that at most one job is active, across three queued jobs that each wait 5 ms.
  - Case 3 (line 45) fails if `result` itself swallows the error.
- **Test reset:** `beforeEach` deletes the global key (line 6). It cannot leak into other suites, for three reasons:
  - `vitest.config.mts` sets no `pool` or `isolate`, so Vitest 4 defaults apply and each file runs isolated.
  - Every case awaits its own jobs, so the chain is idle whenever the key is deleted.
  - Even without isolation, deleting the key drops only the reference to a settled promise.
  - The turns tests that use the real chain still pass alongside it.
- **Nit (no action):** the same key string is written in both the module and the test. If someone renames one, the reset silently stops resetting, but the cases would still pass because each one awaits its own jobs.

Check (apps/web, PowerShell): `npx vitest run src/lib/worker src/lib/engine/turns.test.ts src/inngest`
```
 Test Files  8 passed (8)
      Tests  173 passed (173)
EXIT 0
```
I did not run a build, typecheck, database, git or model calls.
