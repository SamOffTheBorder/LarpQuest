# Handoff: review reference images round 5

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## What to review

The round 5 changes:
- `apps/web/scripts/import-reference-images.mjs`
- `apps/web/scripts/import-reference-images.d.mts`
- `apps/web/src/lib/engine/import-reference-images.test.ts`

## Standard

Read these first:
- the builder brief, `handoffs/2026-11-25-builder-reference-images-fixes-5.md`;
- its done note, `handoffs/2026-11-25-done-reference-images-fixes-5.md`;
- the last review, `handoffs/2026-11-25-done-reference-images-fixes-4-review.md`.

The standard: no image whose surrounding text mentions a Secret-section word may be imported, the importer fails closed, and nothing new is over-skipped.

The probes are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`: `probe4.mjs`, `probe3.mjs`, `probe2.mjs`, `overskip4.mjs`, `fixidea4.mjs`. Re-run them, then try to break the fix with new layouts:
- entities the mapping misses;
- nested markup;
- Windows line endings;
- very long lines (check performance against review-4 finding 5).

## Questions to answer

1. Did findings 1-3 and 6 from review 4 get fixed?
2. Are there new leaks or over-skips?
3. Is the cost on very long lines acceptable?

The `display:none` leak (finding 4) is a known owner decision. Don't count it as a failure.

## Rules

- No build, no database, no git, no real model or agy calls.
- Never open `HunterXHunterLarp/` or read any Secret section.
- Run vitest in PowerShell.
- A known failure in `turns.ts` / `turns.test.ts` belongs to another in-progress build. Ignore it.

## Return

Findings go in `handoffs/2026-11-25-done-reference-images-fixes-5-review.md`:
- ranked, with file and line;
- each marked fix-now or owner-decision;
- a verdict of APPROVE or REQUEST CHANGES.
