# Handoff: dice Phase B part 3d: show each chapter's rolls on the story page

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.3 (the remaining half: chapter wiring)

## Goal
A reader of a published chapter sees the rolls made during that chapter's turn, under the chapter, in the projection their role is allowed to see. Read-only: no roll, no override and no action can be started from a chapter. The roll log component, the view projection and the roll services already exist and are accepted; this job loads the data and places the log.

## Read first
- `openspec/changes/dice-roll-system/tasks.md` task 3.3; `specs/dice-resolution/spec.md` requirements "Visible audited overrides and visibility settings" and "Readable and accessible reveal"; `design.md` D6 and the Manager amendments
- `handoffs/2026-11-22-done-dice-phase-b3a-turn-panel-review.md`: the "Re-review 1" section (what the accepted log and projection do) and answer 10 of the first review (how the chapter display should reuse them)
- Code under `apps/web/src`: `components/dice-roll-log.tsx`, `components/dice-roll-view.ts`, `components/dice-roll-log.test.ts`; `app/stories/[storyId]/dice-panel-data.ts` (how the turn panel loads and projects rolls and resolves member names); `app/stories/[storyId]/page.tsx` (chapter cards, lines around 240 to 335) and `chapter-reader.tsx`; `lib/engine/chapters.ts` (`Chapter`, `listChapters`); `lib/engine/dice.ts` (`listDiceRolls`, `projectRoll`, `viewerRole`, `exportPages`, `listDiceRollsForStoryExport`); `lib/engine/export.ts` (how the export matches rolls to chapters by turn)
- `CLAUDE.md` constraint 1; `apps/web/AGENTS.md` (Next.js 16: read the installed docs before writing page code)

## Manager decisions (binding)
1. **One server read for all displayed chapters.** Add one additive function in `dice.ts` that takes the story, the actor and a list of turn ids and returns the actor's projection of every roll of those turns, grouped by turn id. It checks membership once the same way `listDiceRolls` does, uses the same `projectRoll` with the actor's real role (not the export's spectator projection), reads overrides only for rolls the actor may see in full (same rule as `listDiceRolls`), reads in pages with a stable order (creation time, then id) so nothing is lost at the API's 1,000-row cap, and batches turn ids and roll ids so the number of queries does not grow with the number of chapters beyond one batch per 100 ids. Do not change `listDiceRolls` or any other existing function in that file. An empty turn list makes no query after the membership check.
2. **Chapter to turn.** `Chapter` has no turn id today. Add `turnId` to `Chapter` from the chapter row (additive field; no change to which chapters `listChapters` returns or to any other field). An imported or legacy chapter whose row has no turn gets `null` and simply shows no rolls.
3. **Which chapters show rolls.** Every chapter the page already shows to this viewer, with whatever badge it has (rolled back, hidden from members). The viewer's own projection applies; nothing is widened or narrowed because a chapter is rolled back or hidden. The page does not show archived chapters differently than it does today.
4. **Read-only.** The chapter log is `DiceRollLog` with no `renderOverride` and no `revealId`: no form, no button, no server action reachable from it, and no animation (the reveal is only for the roll the viewer just made in the turn panel). A chapter with no rolls renders no dice section at all (no heading, no "No rolls yet" text): if the component cannot do that today, add an additive optional prop to it (default unchanged for the turn panel).
5. **Names and times.** Actor names resolved on the server from the member list the page already loads, username or role, `Member` for someone no longer there, never a raw user id: reuse the turn panel's mapping; if it is inline in `dice-panel-data.ts`, move it to one small shared server helper used by both (same output). Times are shown exactly as the accepted log shows them today.
6. **The live turn's rolls stay in the turn panel.** A chapter shows only the rolls of its own published turn; the live turn has no chapter, so nothing is shown twice.
7. **Server and client boundary.** The read and the projection happen in the server page (or a server-only loader next to it, like `dice-panel-data.ts`); only `RollView` values cross to the browser. `chapter-reader.tsx` is a client component that receives children: pass the log as server-rendered children inside the chapter card, do not import a server-only module into a client file. If the log can render on the server without becoming a client component, keep it there.
8. **No literal for a model, check, stat, tier, grade or audience value** in any file you add or change.

## Scope
- **Do:** the new read in `apps/web/src/lib/engine/dice.ts` with tests in `dice.test.ts`; `turnId` on `Chapter` in `lib/engine/chapters.ts` with its test; a server-only loader (new file next to `dice-panel-data.ts`) with a test; the chapter card in `app/stories/[storyId]/page.tsx`; the optional prop on `components/dice-roll-log.tsx` with its test if decision 4 needs it; the shared name helper if decision 5 needs it; tick task 3.3 in `openspec/changes/dice-roll-system/tasks.md` when the checks pass; the done note.
- **Do not touch:** existing functions in `dice.ts` (another job's export reads there are in review: add your function, change nothing else), `dice-actions.ts`, `dice-controls.tsx`, `dice-intent.ts`, `dice-request-id.ts`, `dice-settings*`, `components/dice-roll-view.ts` beyond importing from it, `lib/engine/export.ts`, `account-export.ts`, `stories.ts`, `resolution-models.ts`, `lib/ai/*` (a gateway job is running there), migrations, `database.types.ts`, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`; from the repository root, `npx --no-install openspec validate dice-roll-system`. No database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps. A failure located only in `src/lib/ai/gateway*` or the export files belongs to another job: rerun once, then report it.

## Acceptance checks
- [ ] Read tests: rolls of three turns come back grouped by turn in stable order; a player gets the hidden marker for a GM-only hidden roll and the full receipt for one whose stored audience is all members, an owner gets both in full, with planted secret values absent from the player's result; a non-member is refused; a capped mock (small page size) returns every roll of three pages exactly once; an empty turn list makes no roll query; overrides are not read for rolls the actor may not see.
- [ ] Loader test with non-empty fixtures: planted protected properties on hidden and full service receipts do not reach the props; a chapter without a turn id and a chapter without rolls get no entry.
- [ ] Page-level test (in the style of `dice-settings-page.test.ts`): a chapter with rolls renders the log under that chapter and not under another; a chapter without rolls renders no dice heading; the rendered chapter log contains no form, button or override control.
- [ ] Show once that making the new read use the spectator projection for everyone, or the owner projection for everyone, fails a test (restore, confirm restored).
- [ ] Full suite green and typecheck clean (paste totals); spec validates.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3d-chapter-roll-log.md` from `~/.agents/templates/done-note.md`: what was added where, the number of database reads for a page of 50 chapters with rolls, real check output, what was not done, what still needs a browser.

## If blocked
An additive field, an additive optional prop or a small shared helper with unchanged output is not a block. Stop only for something that would change existing behaviour or needs a file outside the scope; then write the question in the done note.

## Gate
None.
