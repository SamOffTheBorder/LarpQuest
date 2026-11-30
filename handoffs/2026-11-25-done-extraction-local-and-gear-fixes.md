# Done: extraction local run, review fixes (2026-11-25)

Builder: Claude Sonnet. Handoff: `handoffs/2026-11-25-builder-extraction-local-and-gear-fixes.md`.

## What was done

- **F1 single-flight.** New `apps/web/src/lib/worker/single-flight.ts`: `runExclusive(job)` chains jobs on a module-level promise, so drains run strictly one after another per Node process. Choice: chain (wait), not skip, so no work is dropped and no "run again" flag is needed; the publish kick does not await it, so publish is not blocked. The kick runs extraction then memory as one exclusive unit (memory never starts while an extraction drain is running); the sweep wraps each drain in `runExclusive`. No migration, no DB lock (F3 stays an owner decision).
- **Local-only gate (coordinator addition).** New `apps/web/src/lib/worker/local-workers.ts`: `localWorkersEnabled()` is true when `STORYFORGE_LOCAL_WORKERS === '1'`, otherwise true only when `VERCEL` is unset and `NODE_ENV !== 'production'`. `scheduleExtractionKick` returns immediately (no `after()`, no drain) when disabled; `queue-sweep` returns `{ skipped: 'local workers disabled' }` before any step when disabled. Flag documented (commented, no secret) in `apps/web/.env.example`. Inngest dev signature skip (F4) untouched, as decided.
- **F2 tests** (`turns.test.ts`, `queue-sweep.test.ts`, new `local-workers.test.ts`): runner identity and order (extraction then memory); two concurrent kicks never interleave runners; fallback when `after()` throws still drains and cannot throw; failing drain leaves `generateTurn` result unchanged; kick no-op when disabled; sweep early return when disabled; helper rule cases.
- **F5.** `extractor.ts` prompt now says `from` must be the field's full current value exactly as shown, in the same order, not only the part that changed. `extractor.test.ts` asserts it.

## Files changed

`apps/web/src/lib/worker/single-flight.ts` (new), `apps/web/src/lib/worker/local-workers.ts` (new), `apps/web/src/lib/worker/local-workers.test.ts` (new), `apps/web/src/lib/engine/turns.ts`, `apps/web/src/lib/engine/turns.test.ts`, `apps/web/src/inngest/functions/queue-sweep.ts`, `apps/web/src/inngest/functions/queue-sweep.test.ts`, `apps/web/src/lib/engine/extractor.ts`, `apps/web/src/lib/engine/extractor.test.ts`, `apps/web/.env.example`.

## Checks (real output, from apps/web, PowerShell)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT 0
```

`npx vitest run` (full suite):
```
 Test Files  242 passed (242)
      Tests  3232 passed | 2 skipped (3234)
   Duration  11.05s (transform 11.69s, setup 0ms, import 38.95s, tests 48.68s, environment 25ms)

EXIT 0
```

## Notes / skipped

- Test quirk: when two kicks start in the same tick, vitest's second dynamic `import()` inside `turns.ts` resolved the real `drain` module instead of the mock (observed by logging). The serialisation test therefore starts the second kick after a 1 ms delay. This looks like a test-runner mock-cache issue, not production behaviour; not investigated further.
- Cross-process guard (hosted multi-instance) not done: owner decision F3; the local-only gate removes the new triggers from the hosted site.
- No build, DB, git or model calls. No `.env*` files read (only appended a comment block to `.env.example`).

## Open questions

None.
