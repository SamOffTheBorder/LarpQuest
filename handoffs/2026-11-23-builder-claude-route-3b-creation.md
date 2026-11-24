# Handoff: Claude subscription route, part 3b: choosing the subscription when creating a story

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half)

## Goal
The engine can run a text role on the owner's Claude subscription when its model string is `claude-code/<model>[@<effort>]` (exports in `apps/web/src/lib/ai/roles.ts`: `claudeSubscriptionModelConfig`, `CLAUDE_CODE_MODELS`, `CLAUDE_CODE_EFFORTS`, `formatClaudeCodeModel`, `parseClaudeCodeModel`, `isClaudeCodeModel`). Story creation today offers two base presets, carried as a boolean `useLocalModelPreset` and, for the research pipeline, as `'local' | 'hosted'`. Add a third: "Claude subscription (this computer)", with a model choice ("Recommended mix" or one model) and an effort choice, so that the premise draft, the created story's `model_config` and every research stage run on the subscription. Another builder is changing the model settings screen at the same time: stay out of `apps/web/src/app/stories/[storyId]/`.

## Read first
- `openspec/changes/claude-subscription-route/design.md` (D1, D5) and the spec requirement "Choosing Claude subscription models and effort" (scenario "Preset at story creation")
- The inventory already made: `handoffs/2026-11-23-done-claude-route-3-screens-docs.md`, section "Preset inventory" (every place the preset travels, with lines)
- `apps/web/src/app/stories/new/premise-model-grid.tsx`, `intent-form.tsx`, `actions.ts`, `guided-actions.ts` and its test, `page.tsx`; `apps/web/src/lib/engine/premise-schema.ts`, `premise.ts`, `stories.ts`; `apps/web/src/lib/research/schemas.ts`, `pipeline.ts`, `model-preset.test.ts`; `apps/web/src/inngest/functions/run-research-pipeline.ts`, `rerun-research-stage.ts`
- `apps/web/AGENTS.md` (Next.js 16)

## Manager decisions (binding)
1. **One new optional value travels beside the existing ones:** a subscription choice `{ model?: string; effort?: effort }` (absent model means the recommended mix). Existing fields keep their names, types and meaning, so every stored premise draft and research draft stays valid: `useLocalModelPreset` stays a boolean; the research preset gains a third value `'claude'` only if its stored form is validated by a Zod schema in code (`research/schemas.ts`) and not by a database enum or check constraint. Look at the migrations for the column that stores it: if the database constrains the value, stop and report instead of adding a migration, and implement the rest.
2. **Precedence:** subscription preset chosen means it is the base; per-role overrides still apply on top; choosing it and the local preset together is refused with a plain message.
3. **Where it resolves:** one small pure function (in `roles.ts` or beside the research preset code) maps the stored preset value plus the optional subscription choice to a `ModelConfig`; premise drafting, story creation and both research entry points call it. No second list of role names anywhere.
4. **Validation on the server:** the model must be one of `CLAUDE_CODE_MODELS` or absent; the effort one of `CLAUDE_CODE_EFFORTS` or absent; anything else is refused by the action, not only by the browser.
5. **Screen:** in the model section of story creation, a third base option with the two controls, wording as in the settings screen: "Claude subscription (this computer)", "Model", "Effort", and one help line saying the Claude Code program must be installed and signed in on this computer and StoryForge started with the launcher. The guided "one sentence" start offers it wherever it offers local or hosted today. No model names typed into the screen files: lists come from the exports.
6. **Unchanged:** local and hosted behaviour for new and stored drafts, byte for byte in the configs they produce (pin with tests that compare against the current output before you change the code).

## Scope
- **Do:** the files in "Read first" and their tests; an additive helper export in `roles.ts` if needed (say which); the done note. Do not tick task 2.4 (the Manager does when both halves are accepted).
- **Do not touch:** `apps/web/src/app/stories/[storyId]/` (another builder), `gateway.ts`, `turns.ts`, `apps/web/scripts/`, docs, launchers, migrations, `package.json`, any `.env*` file. No new dependency.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`. Failures in files other agents are editing (`turns.test.ts`, settings tests) are reported, not fixed. No network or model call, no database commands, no build, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] A story created with the subscription preset (recommended mix, and one model with one effort) has a subscription `model_config` for `premise` and every configurable text role, with media roles and embedder untouched; its premise draft was requested with that config; its research stages resolve subscription models, on first run and on a stage re-run.
- [ ] Stored drafts with `'local'` and `'hosted'` and no subscription choice resolve exactly as before (pinned).
- [ ] An invalid model or effort is refused by the server action; the subscription and local presets together are refused.
- [ ] Each new behaviour test shown failing before the change where there is a before; suite result and typecheck exit 0 (paste totals).

## Return format
Write `handoffs/2026-11-23-done-claude-route-3b-creation.md` from `~/.agents/templates/done-note.md`: what a person sees and clicks, how the value travels (file and line for each hop), how stored drafts stay valid, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the others, and write the question in the done note. Do not widen scope.

## Gate
None.
