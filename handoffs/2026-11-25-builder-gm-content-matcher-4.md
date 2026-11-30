# Handoff: GM-content matcher round 4 (2026-11-25)

**To:** Builder (Claude Sonnet)  **From:** Manager  **Review:** a different model (Opus)

## Goal
Fix the fix-now findings of the round 3 review. Nothing imports the matcher; keep it that way.

## Read first
- `handoffs/2026-11-24-done-gm-content-matcher-3-review.md` (the findings, with reproduction cases)
- `apps/web/src/lib/engine/private-content-check/` (all files)
- `openspec/changes/gm-only-content-flag/` (spec and design)

## In scope
- **B1:** a secret placed after repetitive text in the same note must be found (or at least reported with a recorded reason) at 50k, 200k and 1M chars, with bounded work.
- **B2:** an ordinary corpus of about 150-200 notes of 4-5k chars with no secret must return `clean`, not `incomplete`.
- **(e):** the common-word filter test must fail on status `check-failed`.
- Keep round 3 guarantees: never `clean` after any truncation; cross-source fairness; bounded time.
- Tests for each, with invented content only.

## Not in scope
Findings (c) common-word filter behaviour and (d) short numeric secrets: owner decisions, do not change them. Spec edits S14-S16: list them in the done note only. No wiring into the app, no new dependency, no language or genre conditionals outside `lang/`. Never open or quote campaign folders. No build, database commands or model calls.

## Checks
From `apps/web`: `npm test` and `npm run typecheck`, real output in the done note, plus timings for the B1 and B2 cases.

## Return
Done note at `handoffs/2026-11-25-done-gm-content-matcher-4.md`: what changed, files, check output, any regression disclosed plainly, open questions. If blocked, stop and write the question there.
