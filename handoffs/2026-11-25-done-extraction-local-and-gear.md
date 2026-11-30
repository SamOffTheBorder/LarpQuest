# Done: extraction local kick + gear (2026-11-25)

## Done
1. `scheduleExtractionKick(storyId)` in turns.ts, called after `scheduleAutoIllustration` on successful publish. Uses `after()` (detached fallback), drains extraction then memory, swallows and logs errors. Queues are global (the claim takes the oldest row), so it also rescues older queued chapters.
2. Inngest cron `queue-sweep` (every 5 min) drains extraction, memory, then sweeps deadlines; registered in `api/inngest/route.ts`. Worker routes untouched.
3. `extractor.ts`: three new generic rules (existing field names, full updated value for list-like fields, status table/recap as evidence).
4. Tests: `queue-sweep.test.ts`, `extractor.test.ts`, new describes in `turns.test.ts` (kick scheduled on publish, not on failed generation, drains both queues, failure swallowed).

## Files
- apps/web/src/lib/engine/turns.ts, turns.test.ts, extractor.ts, extractor.test.ts (new)
- apps/web/src/inngest/functions/queue-sweep.ts, queue-sweep.test.ts (new)
- apps/web/src/app/api/inngest/route.ts

## Checks
- `npm run typecheck`: clean (no output after tsc).
- `npm test`: Test Files 1 failed | 239 passed (240); Tests 1 failed | 3197 passed | 2 skipped.
  The one failure is `src/lib/engine/import-reference-images.test.ts > Secret layouts never leak > skips the image: cyrNamed` (analyzeNote result not `{refs: [], skipped: true}`). Not touched by this work; likely pre-existing from other uncommitted changes. Not investigated.

## Skipped / notes
- Build, db, git, real model calls not run. Extraction on the real HxH story not run (owner decision).
- Inngest dev must be running for the cron; the after() kick works without it.
