# Handoff: dice Phase B part 3a: roll actions, turn panel controls and the roll log component

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` tasks 3.1, 3.2 and the component half of 3.3

## Goal
Put dice on the story page's turn panel: a GM can run a configured check or a free roll, a player can make a free roll, everyone allowed sees the turn's roll log, and a GM can override a graded outcome with a public reason. The server code already exists and is reviewed; this job is the server actions, the controls and the log display. The chapter reader, the settings page and exports are separate jobs.

## Read first
- `openspec/changes/dice-roll-system/design.md` D6 (manual and free requests, overrides, reveal) and the Manager amendments at its end; `specs/dice-resolution/spec.md`, requirements "Authorized manual and free requests", "Visible audited overrides and visibility settings", "Readable and accessible reveal"; tasks 3.1 to 3.3 in `tasks.md`
- `handoffs/2026-11-22-done-dice-phase-b2a-services.md`, section "Public function signatures and next-page calls" (the contract you build on), and `handoffs/2026-11-22-done-dice-phase-b2a-services-review.md` findings F5 and F7
- `apps/web/src/lib/engine/dice.ts` (types `DiceReceipt`, the request shapes, `DiceServiceError` and its kinds), `resolution-models.ts` (what a check catalog and the difficulty tiers look like), `stories.ts` (`getStoryDiceSettings`)
- The story page as it is: `apps/web/src/app/stories/[storyId]/page.tsx`, `turn-panel.tsx`, and how the creator panel was added today as the pattern for a panel with server actions, a server-side data loader, an explicit client projection and tests without a browser: `creator-actions.ts`, `creator-panel-data.ts`, `creator-use-action.ts`, `creator-render.test.ts`, `creator-view.test.ts`
- `apps/web/src/lib/rate-limit.ts` (policy table and `assertWithinRateLimit`)
- `apps/web/AGENTS.md` and the Next.js docs under `apps/web/node_modules/next/dist/docs/` where a framework behaviour matters; `CLAUDE.md` constraints 1 and 7

## Manager decisions (binding)
1. **Actions** in new `dice-actions.ts`: one each for a free roll, a configured check and an override. The acting user is `requireUser()` only; any actor, seed, faces, outcome, target or modifier field in the form is ignored and never read. Inputs are parsed with a Zod schema before a service is called. Errors: map each `DiceServiceError` kind to a fixed message; unexpected errors become one generic message; no database text, faces or another member's data in any returned state.
2. **One request id per intended roll.** The browser creates a UUID when a roll form is first shown (or after a definite result) and sends it with the request. After a transport failure or an unknown outcome the same id is sent again, so the server returns the stored roll and never a second one; a new id is created only after a definite success or a definite refusal. Put this in one small client helper with a pure core you can test.
3. **Rate limit.** Add one policy `dice_request` (60 per minute, key `actorId:storyId`, `failClosed: false`) checked at the top of all three actions, before any service call. The database's own limit of 20 rolls per actor per turn stays the real bound; show its refusal as a normal message.
4. **Who sees which control**, decided on the server from the member's role and the turn's status, never from a client flag:
   - owner or GM, turn open: configured check form (only when the story's effective resolution model is not `none` and its catalog has at least one check) and a free roll form that may target any entity;
   - player, turn open: a free roll form with notation and, optionally, one of the characters they control on this turn;
   - spectator: no form;
   - override control: owner or GM only, on a graded roll, while the turn is open or failed;
   - every member allowed to read the story sees the log.
   The actions enforce the same rules by calling the services, which enforce them again; a control hidden in the page is never the only protection. Tests call each action directly as each role.
5. **Configured check form.** Check keys, their labels, the difficulty tiers and anything else model-specific come from the story's dice settings and the registry at render time. No check key, model slug, stat name or tier list is written into a component or action (constraint 1). Fields: target entity, check, difficulty, objective (1 to 200 characters), optional attachment to one submission of the current turn, hidden yes or no. A free roll is never offered as a way to decide an action and has no objective.
6. **Override.** Fields: new outcome (from the registry's grade list), reason (1 to 500 characters, shown to every member, with a visible note saying so, especially on a hidden roll). The form sends the roll's current `overrideHead`. A `conflict` result is not shown as an error: the page says the roll changed and reloads the log (review finding F5).
7. **Roll log component**, new `apps/web/src/components/dice-roll-log.tsx`, taking already-projected receipts as props (it never fetches and never calls an action that rolls). Narrow on `DiceReceipt.kind`. A full receipt shows notation, each face, each modifier with its source and contribution, total or hit count, target, the original grade and, when overridden, the effective grade next to it with every override's reason. A hidden projection shows only "Hidden roll" and its public events. Put all text building in a pure module beside it (for example `dice-roll-view.ts`) and test that module; test the component by static rendering as the creator screens do. No new dependency.
8. **Reveal.** A roll that arrives as the result of the viewer's own action in this page session animates its stored faces for about 500 ms, with CSS only; rolls already present when the page loads do not animate; nothing is ever displayed that is not the stored face values; the result is available to assistive technology immediately through a polite live region with the final text; `prefers-reduced-motion` shows the final state at once. Reloading the page never sends a roll request.
9. **Data loading.** The server page loads the open turn's rolls with `listDiceRolls(storyId, userId, turnId)` and the settings with `getStoryDiceSettings`, and passes only what the components render. After an action succeeds the page refreshes its data the way the creator panel does. No realtime subscription.
10. **Existing controls.** The existing entity-field Roll controls stay as they are and visibly separate from the new forms; do not merge, rename or remove them.
11. **Not in this job:** the chapter reader wiring and the settings page (part 3b), exports (part 3c), anything in the turn generation path, the warning about editing a submission that has an attached check (it belongs to Phase C with the lock rule), any change to `dice.ts`, `stories.ts` or the database.

## Scope
- **Do:** new `apps/web/src/app/stories/[storyId]/dice-actions.ts` and test, `dice-controls.tsx`, a data loader and client helper files beside them with tests as needed; new `apps/web/src/components/dice-roll-log.tsx`, its pure view module and tests; the dice lines in `turn-panel.tsx` and `page.tsx` (both carry other uncommitted work: add only what this needs); the one policy in `rate-limit.ts` and its test; tick tasks 3.1 and 3.2 when done (leave 3.3 unticked and say what of it is done); the done note.
- **Do not touch:** `apps/web/src/lib/engine/` (another builder is editing `dice.ts`, `dice.test.ts` and `universes.test.ts` for small review follow-ups that change no signature: if one of your tests fails only because of an edit in progress there, rerun once, then report), `settings-actions.ts`, `database.types.ts`, `roles.ts`, the model pickers, the entity and world action files, creator files, migrations, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`; from the repository root, `npx --no-install openspec validate dice-roll-system`. No database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] Each action, called directly as owner, GM, player, spectator and non-member: allowed and refused cases, with the arguments the service receives asserted (actor from the session, no client-supplied result field passed on).
- [ ] Request id helper: same id after an unknown outcome, new id after success and after refusal.
- [ ] Log: full, overridden and hidden receipts for each role; a planted protected field in a hidden projection's input never appears in the output; reduced-motion and live-region text asserted on the rendered markup.
- [ ] No check key, model slug or tier literal in the new files (show the search you ran).
- [ ] Show once, for the role check in one action and for the hidden branch of the log, that the test fails when the rule is removed (then restore).
- [ ] Full suite and typecheck pass (paste totals); spec validates.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3a-turn-panel.md` from `~/.agents/templates/done-note.md`: files, how each decision was met, real check output, what needs a browser look (list it concretely), anything not done as decided, and what part 3b (chapter reader and settings page) can reuse.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Manager answer to the block (2026-11-22, 7:54 PM)
You were right to stop. The scope is widened by exactly this much:
- In `apps/web/src/lib/engine/resolution-models.ts`, add a runtime list of the outcome grades (an exported `as const` tuple) and derive the existing `Outcome` type from it, so the type and the list cannot drift. If the difficulty tiers have the same problem (a type with no runtime list), do the same for them. No other change in that file: no behaviour, no function signature, no grade or tier added, removed or reordered. Add one test that the list and the grading functions agree (every grade a model can return is in the list).
- In `apps/web/src/lib/engine/dice.ts`, the private schemas that currently repeat those values may import the new lists instead (a pure substitution). Nothing else in `dice.ts`. The other builder's work there is finished; the file is free.
- The override selector and the difficulty selector take their choices from those lists, through the settings loader, not from literals in a component.
Everything else in the brief stands. If you hit another missing export of the same kind (a value the page needs that exists only as a type or as a private constant in the engine), make the same minimal additive export, list it in the done note, and continue; stop only for something that would change behaviour.

## Gate
None.
