# Handoff: premise editor follow-ups (R1-R3)

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-25-done-premise-fixes-review.md` (R1-R3).
- Your last done note: `handoffs/2026-11-25-done-premise-fixes.md`.

## In scope

1. **R1:** send each section's original prefill value as a hidden field. On save, for each section the GM changed, raise `PremiseEditConflictError` (same message) if the stored value no longer equals the original. Keep the existing `updated_at` check. Don't use the page-load `updated_at` (every publish bumps it). Tests: stale original gives a conflict; an unchanged original saves.
2. **R2:** on a conflict or validation error, return the submitted values in the action state and use them as the boxes' default values, so typed text isn't lost.
3. **R3:** add `worldLedger?: never` (and `turnConfig?: never`) to `TurnPanel`'s prop type so the compiler rejects a full `Story`. Correct the done-note claim in your new done note.

## Out of scope

No build, database, migration, git (including stash) or model calls. Don't touch the arc plan, extraction, images, dice, `src/lib/import/` or `scripts/`. No genre conditionals.

## Acceptance checks

In PowerShell from `apps/web`: `npx vitest run premise-edit premise-sections premise-visibility public-premise turn-panel-story` and `npm run typecheck`. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-premise-fixes-2.md`.
