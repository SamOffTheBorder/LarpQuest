# Handoff: review dice Phase B part 3c (dice in the story export and the account export)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.5, review 1

## Goal
Decide whether dice data can leave the app through an export in any way the app itself would not show it: a hidden roll's result reaching a player, one member's rolls reaching another's account export, or a former member receiving a stored result.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-b3c-exports.md` (seven decisions, then the Manager answer near its end that REPLACES decision 2: a story export is rendered for the least privileged reader whoever requests it) and `handoffs/2026-11-22-done-dice-phase-b3c-exports.md`
- `openspec/changes/dice-roll-system/design.md` D6 (last paragraph) and the Manager amendments
- `apps/web/src/lib/engine/dice.ts`: the two new reads `listDiceRollsForStoryExport` and `listDiceDataForAccountExport`, the existing projection they must go through, and `dice.test.ts`; `apps/web/src/lib/engine/export.ts` and `export.test.ts`; `apps/web/src/lib/engine/account-export.ts` and `account-export.test.ts`; `apps/web/src/components/dice-roll-view.ts` (the text helpers the export reuses); `apps/web/src/app/settings/account/export/route.ts`
- These files carry other work from today (there is no commit to diff against): identify the export additions from the done note and by reading.

## Questions to answer
1. **Story export.** Is every roll in the Markdown, PDF and EPUB output produced by the existing projection for a non-privileged viewer, for every requester including an owner? Trace all three formats: does any of them take a different path to the roll data? A roll stored with a GM-only audience: what exactly appears? A roll stored as visible to all members: full receipt? An override on a hidden roll: its public reason appears, its grades do not? Is the new actor-less read reachable from anything other than the export job, and does the export job check membership before it is called? Does the read scope its queries to the story and the turn?
2. **Chapter matching.** Rolls are attached to a chapter through its turn: what happens for a rolled-back, hidden or archived chapter (the export filters those chapters; are their rolls also absent), for a roll whose turn row is gone (`turn_id` null), and for a turn with no chapter?
3. **Account export.** Only rolls the user requested and overrides the user made; another member's rolls in the same story absent. For a story where the user is a current member: projected for the user's current role (a former GM now a player gets markers for hidden rolls they once made: confirm, and say whether that is consistent with what the app shows them). For a story the user has left or been removed from: only what the user supplied (story id, time, notation, or check key and objective), no faces, totals, targets, grades or modifiers; is the objective of a hidden check the user's own input in every case, or can it contain something another person wrote? Is the account export reachable only by the account's owner (route and any other caller)?
4. **Text helpers.** The export imports view helpers from a components folder: do they import anything client-only or anything that would pull browser code into a server module? Do they drop or include anything the export should not (the turn panel review found that the view drops actor and time for overrides, and a fix round is rewriting those helpers right now: say what the export will need rechecked after that round)?
5. **No change for stories without dice.** The byte-for-byte test for a story with no rolls: does it cover all formats or only Markdown? Did the refactor of how Markdown reads chapters change any existing output?
6. **Cost.** 155 database operations for 50 chapters, three batched reads per chapter: acceptable, and is there any per-roll query left?
7. **Tests.** Which test fails if: the story export uses the requester's role; the account export omits the actor filter; a former member's rolls include the result; the hidden branch is bypassed (builder ran this one); the PDF or EPUB path formats rolls differently from Markdown? Name any that would not.
8. Is task 3.5 accurately ticked?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run src/lib/engine/dice.test.ts src/lib/engine/export.test.ts src/lib/engine/account-export.test.ts --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** a builder is fixing the dice turn panel (`dice-actions.ts`, `dice-controls.tsx`, `dice-panel-data.ts`, `dice-request-id.ts`, `components/dice-roll-view.ts`, `components/dice-roll-log.tsx`, one more additive read in `dice.ts`); another is adding a dice settings form (`dice-settings.tsx`, `settings/page.tsx`, additive exports in `resolution-models.ts`); a third edits docs and one comment in `roles.ts`. Report failures located only there with their location, rerun once, and move on.
- **Do not:** edit any source, spec, migration or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3c-exports-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
