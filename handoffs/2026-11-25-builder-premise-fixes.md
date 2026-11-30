# Handoff: premise and plan visibility fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md` (F1-F6).
- Original brief and done note: `handoffs/2026-11-25-builder-premise-and-plan-visibility.md`, `handoffs/2026-11-25-done-premise-and-plan-visibility.md`.
- `CLAUDE.md` (rules, Next.js 16 notes).

## In scope

1. **F1 (high):** `app/stories/[storyId]/page.tsx:145-147` passes the whole `Story` (raw `worldLedger` included) to the client `TurnPanel`. Pass only the fields `TurnPanel` uses. Check every other client component on the story pages that receives a `Story` or `worldLedger` and narrow those too; list what you found. Add a test that the props handed to client components contain no `worldLedger`, `privateTrigger` or hook-gate text.
2. **F3 (medium):** `lib/engine/premise-edit.ts` read-merge-write: add an optimistic check on `updated_at` (or the same row lock the World Advisor and canon edit use, if that fits without a migration). 0 rows updated returns a typed conflict error that the editor shows as "The story changed while you were editing; reload and try again." Test it.
3. **F4 (low):** prefill the editor from the raw stored sections (GM-only path), not the filtered public reader, so saving never deletes a section the reader dropped. A stored section over the length cap must not make every save fail: only validate the sections the GM changed, or raise the cap to match the stored schema. Test both.
4. **F6 (nit):** use index-plus-name keys for cast items.

## Out of scope

- F2 (RLS, migration) and F5 (edit history) are owner decisions. No migrations.
- No build, database, git (including stash), real model calls, process restarts.
- Don't touch `scripts/import-reference-images.*` or `src/lib/import/vault-universe*`.
- No genre or universe conditionals. Never open campaign folders.

## Acceptance checks

In PowerShell from `apps/web`: vitest on the touched test files plus `src/app/stories`, and `npm run typecheck`. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-premise-fixes.md`: what was done, files changed, checks with real output, anything skipped.
