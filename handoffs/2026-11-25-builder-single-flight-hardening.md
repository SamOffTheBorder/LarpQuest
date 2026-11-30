# Handoff: single-flight hardening (R1, R2)

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

`handoffs/2026-11-25-done-extraction-local-and-gear-fixes-review.md` (R1, R2) and `apps/web/src/lib/worker/single-flight.ts`.

## In scope

1. R1: keep the chain on `globalThis` under a `Symbol.for('storyforge.worker.single-flight')` key, so a hot reload or second module copy shares it. Same public API.
2. R2: new `src/lib/worker/single-flight.test.ts`: work continues after a rejected job; jobs run in order without overlapping; the caller of a failed job still gets its error. Reset the global between tests.

## Out of scope

Anything else. No build, database, git (including stash), real model calls, no process restarts. Don't touch `scripts/import-reference-images.*` (another builder is editing it).

## Acceptance checks

In PowerShell from `apps/web`: `npx vitest run src/lib/worker src/lib/engine/turns.test.ts src/inngest` and `npm run typecheck`. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-single-flight-hardening.md`.
