## 1. Role table

- [x] 1.1 `apps/web/src/lib/ai/roles.ts`: add `'arc_planner'` to `MODEL_ROLES` and to `CONFIGURABLE_TEXT_ROLES`.
- [x] 1.2 `DEFAULT_MODELS.arc_planner`: a hosted structured-output model already verified live in this file — use `'anthropic/claude-haiku-4.5'` (matches `validator`/`extractor`/`summarizer`/`moderator`). Add a one-line comment: arc planning is a low-frequency GM authoring action, compact JSON, does not need the `researcher` tier.
- [x] 1.3 `fastDefaultModelConfig()`: add `arc_planner: 'anthropic/claude-haiku-4.5'` (hosted — not a `FAST_LOCAL_*` id) with a short comment that a full arc-plan generation is too heavy for the 8B local strict model.
- [x] 1.4 `LOCAL_MODEL_PRESET`: add `arc_planner: 'anthropic/claude-haiku-4.5'` after the `validator`/`gatekeeper`/`researcher` strict overrides, with a comment: the one configurable text role the fully-local preset leaves hosted, because it is a single large one-shot JSON generation (the call that was timing out at 180 s); a GM can still override it to an Ollama model.
- [x] 1.5 `LOCAL_ROLE_IDENTITIES.arc_planner`: `'You are StoryForge\'s campaign arc planner. Sketch where the story is heading as structured arcs; return only the requested JSON, never prose or chapter text, and never invent established canon.'`
- [x] 1.6 `npm run typecheck` — confirm the two `Record<ModelRole, …>` maps (`DEFAULT_MODELS`, `LOCAL_ROLE_IDENTITIES`) both compile with the new key and nothing else broke.

## 2. Call site

- [x] 2.1 `apps/web/src/lib/engine/world-authoring.ts` `runArcPlannerCall`: change `role: 'researcher'` to `role: 'arc_planner'`.
- [x] 2.2 Update the surrounding comment / module doc that said arc planning uses `researcher` — now `arc_planner`, hosted by default, configurable per story.

## 3. Settings UI

- [x] 3.1 `apps/web/src/app/stories/[storyId]/model-settings.tsx`: add `arc_planner: 'Arc planner'` to `ROLE_LABELS`. Confirm `<RoleModelPicker>` needs nothing else (it iterates `CONFIGURABLE_TEXT_ROLES` and reads the label map).

## 4. Tests

- [x] 4.1 `apps/web/src/lib/ai/roles.test.ts`: add a test that `resolveModel('arc_planner', {})` returns the hosted default (contains `anthropic/` / not `ollama/`); that `fastDefaultModelConfig().arc_planner` is hosted; and that `localModelConfig().arc_planner` is hosted (the one configurable text role the local preset does not send to Ollama).
- [x] 4.2 `roles.test.ts`: check the existing assertions that iterate `CONFIGURABLE_TEXT_ROLES` (e.g. the "every configurable role resolves under the local preset" style checks). If any assert every entry is an `ollama/` id, special-case `arc_planner`. The `validator`/`gatekeeper`/`researcher` → `dolphin3` test is unaffected — leave it.
- [x] 4.3 `apps/web/src/lib/engine/world-authoring.test.ts`: update the drafting tests to assert `hoisted.lastCall?.role === 'arc_planner'` (was `'researcher'`).
- [x] 4.4 `npm test` — full suite green.

## 5. Docs & verification

- [x] 5.1 `docs/docs/architecture/schema-system.md`: in the World-tab arc-plan AI note, name the role — the draft/edit calls use the `arc_planner` role, hosted by default, configurable per story in Model Settings.
- [x] 5.2 `docs/docs/architecture/local-deployment.md`: note that `arc_planner` is the one configurable text role the local preset keeps on a hosted model — a full arc-plan JSON generation is too heavy for the 8B strict model (it was timing out); override it per story if a fully-local arc planner is wanted. `npm run build` in `docs/` clean.
- [x] 5.3 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [ ] 5.4 Manual check on the live local NarutoLarp story: "Draft with AI" on the arc plan now completes (its `model_config` has no `arc_planner` key, so it uses the hosted default) with no settings change; a `usage_log` row is written for the call naming role `arc_planner`.
- [x] 5.5 `openspec validate arc-planner-model-role` passes; apply and archive after `arc-plan-structure-and-ai-drafting`.
