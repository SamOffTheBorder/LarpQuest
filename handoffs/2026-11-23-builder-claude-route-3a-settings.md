# Handoff: Claude subscription route, part 3a: model settings screen and the local deployment page

**From:** Manager  **To:** Builder (the same Codex session as part 3)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (settings half) and 2.5

## Goal
Part 3 was too large for one job. This is its first half and the one the owner needs tonight: in a story's model settings, pick a Claude subscription model and an effort level for any text role or tier, and apply "my Claude subscription for everything" with one click. Plus the local deployment docs section. Story creation is a separate job given to another builder: do not touch the files under `apps/web/src/app/stories/new/`, `premise*.ts`, `stories.ts` or `apps/web/src/lib/research/`.

## Binding decisions
From `handoffs/2026-11-23-builder-claude-route-3-screens-docs.md` (read it again): decisions **1** (picker), **2** (one-click preset in settings), **4** (wording and no hardcoded names), **5** (unavailable step beside the preset), **6** (the `local-deployment.md` section, including the sentence about memory search without an OpenRouter key from 6a), **6a (i)** (picker label), and the parts of **7** that test the picker and the preset action, including: a custom value `claude-code/sonnet@turbo` is refused by the server action with the parser's message.

## Scope
- **Do:** `apps/web/src/app/stories/[storyId]/role-model-picker.tsx`, `model-settings.tsx`, `settings-actions.ts`, `settings-actions.test.ts`, `settings/page.tsx` only if it must pass new props; a small pure helper file beside the picker if that makes the value composition testable; `docs/docs/architecture/local-deployment.md`; tick task 2.5 when the docs checks pass (2.4 stays open until the creation half is done); append a `## Round 2` section to `handoffs/2026-11-23-done-claude-route-3-screens-docs.md`.
- **Do not touch:** story creation and research files (named above), `gateway.ts`, `roles.ts` except an additive export the screen truly needs (say which), `turns.ts`, `apps/web/scripts/`, launchers, migrations, `package.json`, any `.env*` file.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`; from `docs`: `npm run build` with `NO_UPDATE_NOTIFIER=1`. One failure in `turns.test.ts` ("skips retrieval without a key…") may appear while another builder finishes `turns.ts`: report it, do not fix it.

## Acceptance checks
- [ ] Selecting model `opus` and effort `high` for the narrator stores `claude-code/opus@high` and nothing else changes; "Default" effort stores `claude-code/opus`; a stored subscription value is shown selected with its effort.
- [ ] The preset action, in both forms, sets `premise` and every configurable text role, leaves `embedder`, `illustrator`, `videographer` and the pass switches as they were, and is refused for a player.
- [ ] `claude-code/sonnet@turbo` as a custom value is refused server-side with the parser's message.
- [ ] Each new behaviour test shown failing before the change where there is a before; suite result, typecheck exit 0, docs build exit 0 (paste totals).

## Return format
The `## Round 2` section: what a person now sees and clicks, the doc statements with code locations, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
