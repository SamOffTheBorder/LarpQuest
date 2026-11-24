# Handoff: Claude subscription route, story creation, round 4 (one behaviour settled)

**From:** Manager  **To:** Builder (the same Codex session as rounds 1 to 3)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half), round 4

## Goal
The re-review confirmed both earlier findings fixed and raised one new one: on the ordinary story form (no research draft in the address), a model choice made under "More options" now survives closing and reopening the section, where before round 3 it was reset. The Manager's round 3 brief said the ordinary form must behave exactly as before. That standard is revised here, and one gap it exposes is closed.

## Manager decision (binding; it replaces "exactly as today" in round 3, decision 1)
A model choice the person has made is never silently dropped.
1. Keeping the choice across closing and reopening "More options" stays, with or without a research draft.
2. On the ordinary form, once the person has changed anything in the model section (base preset, subscription model or effort), closing the section submits their current base preset and subscription choice as hidden fields, the same way the draft path does. Before round 3 a closed section submitted nothing, so a person who picked the subscription and then closed the section got the hosted default: that is the gap.
3. A form whose model section was never opened or changed, with no research draft, submits no preset fields: exactly today's default. That case must stay byte for byte the same.
4. Per-role and per-tier overrides chosen in the open section: say in the done note what happens to them when the section is closed (kept and submitted, or dropped). If they are dropped, do not change that in this round: report it.

## Scope
- **Do:** `apps/web/src/app/stories/new/intent-form.tsx`, `premise-model-grid.tsx`, their tests (`page.test.ts` or a new test beside them); a `## Round 4` section appended to `handoffs/2026-11-23-done-claude-route-3b-creation.md`.
- **Do not touch:** anything else. Do not tick tasks.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`. No network, model, database, build, dev server or git steps.

## Acceptance checks
- [ ] Ordinary form, untouched: the rendered closed form has no preset fields (pin it against the markup, not only by field names).
- [ ] Ordinary form: choose the subscription with one model and one effort, close the section: the submitted fields carry that choice; reopen: the controls show it. Shown failing before the change (paste the line) for the submitted-fields half.
- [ ] Draft path: the round 3 tests still pass unchanged.
- [ ] Suite and typecheck totals pasted as they are.

## Return format
The `## Round 4` section: what changed (file and line), test names, the answer to decision 4, real check output.

## If blocked
Write the question in the done note and stop.

## Gate
None.
