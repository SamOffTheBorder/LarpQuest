# Handoff: dice Phase B part 3c (exports), round 2: fixes from review 1

**From:** Manager  **To:** Builder (Codex, the author of round 1)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.5, round 2

## Goal
Close the two findings and the coverage follow-up of `handoffs/2026-11-22-done-dice-phase-b3c-exports-review.md` (verdict CHANGES NEEDED). Read it first. The reviewer found the visibility rules, the account scoping and the chapter matching correct. This round starts after the dice turn panel fix round has finished rewriting the shared text helper (`apps/web/src/components/dice-roll-view.ts`); read that file as it is now before changing anything.

## Manager decisions (binding)
1. **Finding 1, completeness of the account export.** The two account reads in `dice.ts` (rolls the user requested, overrides the user made) and the membership list they depend on are read in pages with a stable order (creation time, then id) until a page comes back short, so no row is lost at the API's row cap (1,000 in `supabase/config.toml`). Same actor filters, same projection. Test with a mock that caps every response at a small page size: every row across three pages is present exactly once, in order. Apply the same paging to the per-turn story export reads if a turn can exceed the cap; if the database's own limits make that impossible (20 rolls per actor per turn, and a bounded number of members), say so with the numbers and leave them.
2. **Finding 2, the export test against the helper's final shape.** Update the export fixtures and expected text for the helper as rewritten by the turn panel fix round (it now carries who and when for overrides and public events). Keep, and do not weaken, the whole-output checks: the hidden roll's faces, total, target, grade and objective appear nowhere, and the owner's and a player's output are identical.
3. **Times in an export are absolute.** An export is a file read later, so every time in it is an absolute UTC timestamp (ISO 8601), never a relative phrase such as "now" or "5 minutes ago". If the shared helper formats times relatively for the page, give it an additive optional formatting argument (default unchanged for the page) and have the export pass an absolute formatter; test that the export output contains the ISO timestamps of the fixture and no relative phrase.
4. **Names in an export.** Where the helper shows who made an override or event, the export shows the same member name the app shows; if the export has no names available without a new query per roll, load the story's member names once per export and pass them in. A missing name falls back to the role, never to a raw user id.
5. **Coverage follow-up, PDF and EPUB.** Add content-level tests for both formats with a visible roll, a hidden roll, a hidden overridden roll and a roll whose stored audience is all members: extract the text from the generated file the simplest reliable way available without a new dependency (for EPUB, the chapter XHTML inside the archive using whatever the code already uses to build it; for PDF, assert on the text passed to the PDF writer at the boundary the code exposes, or on the uncompressed content stream if the writer supports it: say which you did and why) and assert the same things as for Markdown: the public text is present, the planted secret values are absent. Also test that a rolled-back, a hidden and an archived chapter contribute no dice section (the reviewer notes the mock's `is()` is a no-op: make the mock honour the filters the code uses).
6. Unchanged: the least-privileged projection for story exports, the download rules, the account export's scope, the input-only rule for stories the user has left.

## Scope
- **Do:** `apps/web/src/lib/engine/export.ts`, `export.test.ts`, `account-export.ts`, `account-export.test.ts`; the two account reads and the story export read in `apps/web/src/lib/engine/dice.ts` with `dice.test.ts`; the additive optional formatter in `apps/web/src/components/dice-roll-view.ts` and its test if decision 3 needs it (do not change what the page renders by default); the done note.
- **Do not touch:** the dice page files (`dice-actions.ts`, `dice-controls.tsx`, `dice-panel-data.ts`, `dice-request-id.ts`, `components/dice-roll-log.tsx`), `dice-settings*`, `stories.ts`, `resolution-models.ts`, `roles.ts`, migrations, `database.types.ts`, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`; from the repository root, `npx --no-install openspec validate dice-roll-system`. No database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] The paging test fails against the round 1 reads (show once) and passes after.
- [ ] Markdown, PDF and EPUB content tests as described; the hidden-branch mutation still fails the Markdown test and at least one of the two new format tests (show once, restore, confirm restored).
- [ ] Full suite green and typecheck clean (paste totals); spec validates.

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-dice-phase-b3c-exports.md`.

## If blocked
An additive optional argument or an additive read is not a block. Stop only for something that would change existing behaviour or needs a file outside the scope; then write the question in the done note.

## Gate
None.
