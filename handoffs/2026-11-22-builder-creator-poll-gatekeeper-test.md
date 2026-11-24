# Handoff: one missing test for creator mode verification (task 4.2)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` task 4.2 (test gap only)

## Goal
Task 4.2 requires an app test showing that an action made by confirming a viewer poll goes through generation like any other action: the moderator and the Gatekeeper receive it with its proposal, and creator mode adds no model call. That test does not exist yet (`openspec/changes/creator-mode-and-viewer-polls/verification.md`, section 4, first bullet). Add it. Tests only: no production code changes.

## Read first
- `openspec/changes/creator-mode-and-viewer-polls/verification.md` and design.md section on confirmation (and the Manager amendments at its end)
- `apps/web/src/lib/engine/turns.ts`: the generation path from submissions through moderation and the Gatekeeper to the narrator, and `confirmCreatorPoll`
- `apps/web/src/lib/engine/turns.test.ts`: the existing generation tests and their mock state (how submissions, proposals, moderation and Gatekeeper calls are faked and counted), and the block "creator poll acceptance boundary"
- `apps/web/src/lib/engine/gatekeeper.test.ts` if the Gatekeeper's input is easier to assert there

## What to add
In `apps/web/src/lib/engine/turns.test.ts` (or a new sibling test file if the existing mock state cannot express it without disturbing other tests), using the real `generate` path with the existing mocks:
1. A turn whose only submission is poll-made (`source_creator_poll_id` set, content and proposals as the confirmation function writes them): the moderator is called with that content; the Gatekeeper is called for that action with its proposal; the ruling is saved and the narrator receives the action. Assert the arguments, not only that the mocks were called.
2. The same turn with the same submission but `source_creator_poll_id` null: record every model call (role and count). Then the poll-made version: the list of model calls (roles, order, count) is identical. This is the "no model call added" assertion.
3. A turn with one ordinary action and one poll-made action by different characters: both reach the Gatekeeper; nothing in the Gatekeeper's or narrator's input tells them apart except their content (the poll id is not sent to any model: assert the prompt or call arguments do not contain the poll id).
4. If moderation blocks the poll-made action, the turn reopens exactly as for an ordinary action and the poll-made submission is still not editable (the existing immutability rule); assert what the existing blocked-turn test asserts, for this submission.
If one of these cannot be expressed because production code prevents it (for example the poll id does reach a prompt), do not change production code: stop and report it as a finding.

## Scope
- **Do:** test files under `apps/web/src/lib/engine/` as described; append a short "Addendum" to `openspec/changes/creator-mode-and-viewer-polls/verification.md` naming the new tests (do not tick task 4.2; the Manager does); the done note.
- **Do not touch:** any non-test source, migrations, specs other than that addendum, `dice.ts`, `dice.test.ts`, `universes.test.ts`, `roles.ts`, `settings-actions.ts`, `database.types.ts`, the entity and world action files (other builders are editing those now: a failure located only there is theirs; report and continue), `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`. No database commands, no registry access, no build, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] The four cases exist and pass; for case 2 show once that the test fails if a fake extra model call is injected for poll-made actions (do this inside the test file's mock, not in production code; then remove it).
- [ ] Full suite and typecheck pass (paste totals).

## Return format
Write `handoffs/2026-11-22-done-creator-poll-gatekeeper-test.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
