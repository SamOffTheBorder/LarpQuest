# Done: single-flight hardening (R1, R2)

Date: 2026-11-25. Builder: Claude Sonnet subagent. Review by Claude Opus pending.

## Done
- R1: `apps/web/src/lib/worker/single-flight.ts` now keeps the chain in a `{ tail }` object on `globalThis` under `Symbol.for('storyforge.worker.single-flight')`, created lazily. `runExclusive` signature and behaviour are unchanged.
- R2: new `apps/web/src/lib/worker/single-flight.test.ts` with three cases: work continues after a rejected job; jobs run in order with max concurrency 1; the caller of a failed job gets its error. The global is deleted in `beforeEach`.

## Files changed
- `apps/web/src/lib/worker/single-flight.ts`
- `apps/web/src/lib/worker/single-flight.test.ts` (new)

## Checks (from apps/web, PowerShell)
`npx vitest run src/lib/worker src/lib/engine/turns.test.ts src/inngest`:
```
Test Files  8 passed (8)
Tests  173 passed (173)
```
`npm run typecheck` (`tsc --noEmit`): no errors, exit 0.

## Failed or skipped
Nothing. No build, database, git, model calls or restarts. `scripts/import-reference-images.*` untouched.

## Open questions
None.

## Review
(pending, Claude Opus)
