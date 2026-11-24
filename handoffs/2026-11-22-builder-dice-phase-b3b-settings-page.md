# Handoff: dice Phase B part 3b-1: the dice settings on the story settings page

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.4

## Goal
An owner or GM can choose how their story resolves checks (or leave it off), edit that model's configuration, and choose who may see hidden rolls, on the existing story settings page. The services and the two server actions already exist and are reviewed; this job is the form and its wiring.

## Read first
- `openspec/changes/dice-roll-system/design.md` D1 (resolution configuration is independent, pinned data), D6, and the Manager amendments (item 4: existing stories stay on `none`; shipped presets; hidden results GM-only by default); `specs/dice-resolution/spec.md` requirements "Configured resolution dispatch" and "Visible audited overrides and visibility settings" (scenario "Visibility changes apply prospectively"); task 3.4 in `tasks.md`
- `apps/web/src/lib/engine/stories.ts`: `getStoryDiceSettings` (returns model, config, readOnly, hiddenAudience), `setStoryResolution`, `setStoryDiceHiddenAudience`; `apps/web/src/app/stories/[storyId]/settings-actions.ts`: `updateStoryResolutionAction` (an empty model field clears the setting; `none` is stored as a model) and `updateStoryDiceAudienceAction`, with their tests
- `apps/web/src/lib/engine/resolution-models.ts`: the registry (which models exist, how a config is validated, any shipped preset or default config, the runtime lists `DIFFICULTIES` and `OUTCOMES`)
- The page you add to: `apps/web/src/app/stories/[storyId]/settings/page.tsx` and the forms already on it (for example `model-settings.tsx`) for the pattern: server page loads, client form with `useActionState`, how saved state is shown
- `handoffs/2026-11-22-done-dice-phase-b2a-services-review.md` findings F2 and F8
- `apps/web/AGENTS.md` (Next.js 16); `CLAUDE.md` constraints 1 and 7

## Manager decisions (binding)
1. **Who sees what.** The server page decides from the member's role. Owner and GM: the editable section. Player and spectator: whatever the settings page already shows them of other story settings; if they can open the page, they see a read-only summary (the model's name and who can see hidden rolls) and no form; if the page is owner and GM only today, nothing changes for them. No control is ever the only protection: the actions and services already enforce roles.
2. **Pinned story.** When `readOnly` is true the model and its configuration are shown read-only with one sentence saying they come from the story's universe version and cannot be changed here. The hidden-roll audience stays editable for owner and GM (it is a story setting).
3. **Choosing a model.** The choices come from the registry at render time, plus one choice that means "not set" and submits an empty model (which clears the setting). No model slug, check key, stat name, tier or grade is written in the component (constraint 1). When the user picks a model, the configuration editor is prefilled with that model's shipped preset or default configuration if the registry exposes one at runtime; if it exists only inside a function or a test, add a minimal additive export in `resolution-models.ts` (a runtime value, no behaviour change), list it in the done note and continue.
4. **Editing the configuration.** A JSON text area is acceptable for this release, with the model's expected shape described next to it from registry data (field names and limits the registry can state; do not hand-write a description per model). Validation is the registry's, on the server, through the existing action; the form shows the action's safe message next to the field and keeps the user's text on error. A change is refused while a turn is in progress (the database decides): show that message as a normal state.
5. **Hidden-roll audience.** Two choices from a runtime list owned by the engine (find where the allowed values are defined; if they exist only as a type or inside a schema, add the same kind of additive export). A note under the control: the choice applies to rolls made from now on; rolls already made keep the audience they were made with.
6. **After saving, show what was saved.** After either action succeeds, the page reloads the settings from the server and the form shows the stored values, not the submitted ones (review finding F2: this setting is saved by a read, merge and write, so the stored value is the truth).
7. **Not in this job:** the chapter roll log (part 3b-2, after the turn panel fixes), exports, a visual check-catalog editor, anything in `dice.ts`, `stories.ts`, `settings-actions.ts` or the database.

## Scope
- **Do:** new `apps/web/src/app/stories/[storyId]/dice-settings.tsx` and a pure helper module with tests if the form has logic worth testing without a browser; the dice lines in `apps/web/src/app/stories/[storyId]/settings/page.tsx` (it carries other uncommitted work: add only what this needs); additive runtime exports in `resolution-models.ts` (and the engine file that owns the audience values) as described, with a test that the exported list and the schema agree; tick task 3.4 when done; the done note.
- **Do not touch:** `dice.ts`, `dice-actions.ts`, `dice-controls.tsx`, `dice-panel-data.ts`, the `components/dice-roll-*` files, `turn-panel.tsx`, the story `page.tsx` (another builder will be fixing review findings there), `export.ts`, `account-export.ts`, `settings-actions.ts`, `stories.ts` beyond an additive export, `roles.ts`, `model-settings.tsx`, migrations, `database.types.ts`, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`; from the repository root, `npx --no-install openspec validate dice-roll-system`. No database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps. Other builders are active: a failure located only in their files (dice turn panel files, export files) is theirs; rerun once, then report.

## Acceptance checks
- [ ] Static render tests: owner, GM, player or spectator (as decision 1 turns out), a pinned story, a story with no model set, a story with a model and config; the form's field names match what the two actions read.
- [ ] Choosing "not set" submits an empty model; the prefill comes from the registry; no model-specific literal in the new files (show the search you ran).
- [ ] The shown values after a successful save come from a fresh server read (test the helper or the page's data flow as far as it can be tested without a browser).
- [ ] Full suite and typecheck pass (paste totals); spec validates.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3b-settings-page.md` from `~/.agents/templates/done-note.md`: files, how each decision was met, any additive export made, real check output, what needs a browser look, anything not done as decided.

## If blocked
A missing additive runtime export is not a block. Stop only for something that would change existing behaviour or needs a file outside the scope; then write the question in the done note.

## Manager answer to the block (2026-11-22, 8:08 PM)
The distinction you found does not need to be shown, so no new read is needed. To a user, "not set" and the stored model `none` are the same thing: dice resolution is off. Decisions 3 and 6 are narrowed:
- The form offers exactly one "off" choice. Choosing it submits an empty model and an empty configuration, which clears the setting. The registry's own no-resolution entry is not offered as a second choice: leave it out using whatever the registry already provides to identify it; if nothing identifies it at runtime, add one additive exported constant for it in `resolution-models.ts` and use that (no literal in the component).
- A story whose effective model is the no-resolution model, whether stored as such or not set at all, shows "off" selected.
- "Show what was saved" means: after a successful save the form shows the effective settings returned by a fresh `getStoryDiceSettings` read (model, configuration, read-only flag, hidden-roll audience). That is the contract; nothing about the stored null is displayed.
- The page is owner and GM only today, as you found: decision 1's read-only summary for players does not apply; do not open the page to other roles.
Everything else stands. A further mismatch of this kind (the page needing a distinction the read does not expose) is resolved the same way: show the effective settings, list the simplification in the done note, continue.

## Gate
None.
