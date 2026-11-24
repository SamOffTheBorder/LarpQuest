# Handoff: dice Phase B part 3c: dice in the story export and the account export

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.5

## Goal
Dice rolls appear in the two existing exports, and an export never gives anyone more than the app would show them: a hidden roll stays a marker for anyone who is not an owner or GM, and a person's account export contains their own rolls only.

## Read first
- `openspec/changes/dice-roll-system/design.md` D6 (last paragraph: sanitise protected outcomes from all player-facing exports) and the Manager amendments; `specs/dice-resolution/spec.md`, requirements "Append-only roll persistence and membership policies" and "Readable and accessible reveal"; task 3.5 in `tasks.md`
- `apps/web/src/lib/engine/export.ts` and `export.test.ts` (story export: who may request it, for whom it is rendered, where the file goes, who can download it), `apps/web/src/lib/engine/account-export.ts` and `account-export.test.ts` (what a user's export contains today, how it treats stories the user has left or been removed from)
- `apps/web/src/lib/engine/dice.ts` (`listDiceRolls`, `getDiceRoll`, the `DiceReceipt` union, the one projection function), and `apps/web/src/components/dice-roll-view.ts` (pure text building for a receipt, written today; reuse it if a server module may import it, otherwise say why not)
- `handoffs/2026-11-22-done-dice-phase-b2a-services.md` ("Public function signatures") and `docs/docs/architecture/account-deletion.md` for how account data is scoped
- `CLAUDE.md` constraints 1 and 5

## Manager decisions (binding)
1. **One projection.** Every dice value that enters an export comes out of the existing projection in `dice.ts` for a named viewer. No second projection, no direct read of the dice tables in the export modules that bypasses it.
2. **Story export.** A story export is rendered for the member who requested it, with that member's role at render time. Each chapter gets a short dice section listing the rolls of that chapter's turn as `listDiceRolls(storyId, requesterId, turnId)` returns them: full receipts as text (notation, faces, modifiers, total or hits, target, original grade and, when overridden, the effective grade and each public reason), hidden projections as the words "Hidden roll" plus their public events. If the export file can later be downloaded by other members of the story, say so in the done note with the code location and stop before building: a file rendered for a GM must not be downloadable by a player (that would be a finding against the existing export, and a Manager decision). A chapter with no rolls gets no dice section. A story whose resolution model is `none` and has no rolls exports byte-for-byte as before (test it).
3. **Account export.** It gains the user's own rolls: rolls the user requested, in stories where the user is currently a member, each projected for the user's current role in that story. For stories the user is no longer a member of, follow whatever the export already does for the user's submissions in such stories (read the code and say what that is); if it includes them, include only what the user themselves supplied for each roll (story id, time, notation or check key and objective) and not the stored result of a hidden roll; if it omits them, omit the rolls too. Overrides the user made as a GM are included as their own data (roll id, time, new outcome, reason).
4. **Reads needed.** If the services offer no way to list one user's rolls across stories, add one read function to `dice.ts`, additive, that returns projected receipts (through the same projection, per story role) for an actor id, with the membership check per story; plus its tests. No change to any existing function, to the receipt shape or to error types. This is the only engine edit allowed outside the two export modules.
5. **Nothing model-specific.** No check key, model slug, grade or tier literal in export code; labels come from the receipt and the registry lists (`OUTCOMES`, `DIFFICULTIES` in `resolution-models.ts`) where a list is needed.
6. **Realtime.** Read from the local database by the Manager: no dice table is in a realtime publication (`supabase_realtime` holds `research_jobs` only). Nothing to change; do not add one.
7. **Size.** A story with many rolls must not make the export issue one query per roll: use the list function per turn (it is batched) and say how many queries a 50-chapter export makes.

## Scope
- **Do:** `apps/web/src/lib/engine/export.ts`, `export.test.ts`, `account-export.ts`, `account-export.test.ts`; the one additive read in `dice.ts` and `dice.test.ts` if decision 4 needs it; tick task 3.5 when done; the done note.
- **Do not touch:** any other engine file, `turns.ts`, `universes.ts`, the dice pages and components (a reviewer is reading them now), `database.types.ts`, migrations, specs other than the task tick, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`; from the repository root, `npx --no-install openspec validate dice-roll-system`. No database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] Story export rendered for an owner, a GM, a player and a spectator of the same story with one plain, one overridden and one hidden roll: assert the full text for the privileged roles and that the hidden roll's faces, total, target, grade and objective appear nowhere in the player's and spectator's output (search the whole rendered string for the planted values).
- [ ] The unchanged-output test of decision 2.
- [ ] Account export: own rolls only (a second member's rolls in the same story are absent), a hidden roll the user cannot see is absent or a marker as decided, a left story handled as decision 3 says, GM overrides present.
- [ ] Show once, for the story export's player case, that the test fails when the hidden branch is bypassed (temporary edit, restore, confirm restored).
- [ ] Full suite and typecheck pass (paste totals); spec validates.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3c-exports.md` from `~/.agents/templates/done-note.md`: files, how each decision was met, the answer to decision 2's download question and decision 3's left-story question with code locations, real check output, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Manager answer to the block (2026-11-22, 8:03 PM)
You were right to stop. The download rule of story exports does not change in this job. Instead, decision 2 is replaced:

**2 (replaced). A story export is a file every member of the story can list and download, so it is rendered for the least privileged reader, whoever requested it.** In the story export every roll is projected as a member with no special role would see it: a roll whose stored audience is GM-only is the marker "Hidden roll" plus its public events, for every requester including the owner and GMs; a roll visible to all members is shown in full. The dice section says in one line that hidden rolls are not included in exports. For this, add one additive, server-only read in `dice.ts` that lists a turn's rolls projected through the existing single projection for a non-privileged viewer, without taking an actor (the export job has already checked that the requester is a member); name it so its purpose is obvious, and test that it returns exactly what `listDiceRolls` returns for a spectator on a fixture with plain, overridden, hidden and hidden-overridden rolls. Use the batched read path, not one query per roll.

Consequences for the acceptance checks: the story export test renders once (there is no per-role variation any more) and asserts that the hidden roll's faces, total, target, grade and objective appear nowhere in the output, and that the output is identical whether an owner or a player requested it. The mutation check stays (bypass the hidden branch, the test fails, restore).

**3 (confirmed).** The account export already includes the user's submissions from stories they have left, so for such stories it includes, per roll the user requested, only what the user supplied (story id, time, notation, or check key and objective) and no stored result. For stories where the user is a member, rolls are projected for the user's current role, as written. The account export is downloaded only by the account's owner: confirm that by reading and say where; if it is not so, stop and report.

Also report, without fixing: does the existing story export already include anything that only owners and GMs may read (GM-only chapter flags or notes, private canon, GM-only rules)? Give the code location either way. That is a finding for the Manager, not part of this job.

General rule for the rest of this job: an additive read in `dice.ts` that goes through the existing projection is allowed; anything that changes who can download or list an export is a stop.

## Gate
None.
