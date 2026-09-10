## Context

`roles.ts` defines `MODEL_ROLES` (the full role table), `CONFIGURABLE_TEXT_ROLES` (the subset a GM picks a model for in Model Settings), `DEFAULT_MODELS` (quality-first fallbacks), `fastDefaultModelConfig()` (the balanced local/hosted seed for new stories), `LOCAL_MODEL_PRESET` (the fully-local seed), and `LOCAL_ROLE_IDENTITIES` (a `Record<ModelRole, string>` of task-identity preambles prepended for Ollama models). `modelConfigSchema` is built from `MODEL_ROLES`, so any role added there is automatically a valid `model_config` key. `model-settings.tsx` renders one `<RoleModelPicker>` per `CONFIGURABLE_TEXT_ROLES` entry, labelled from a local `ROLE_LABELS` map.

`arc-plan-structure-and-ai-drafting` added `draftArcPlan` / `reviseArcPlan` in `world-authoring.ts`; both funnel through `runArcPlannerCall`, which does one `callStructured({ role: 'researcher', ... schema: arcPlanSchema })`. On the NarutoLarp story `researcher` = `dolphin3-abliterated:8b` (Ollama); a full arc-plan JSON generation times out after 180 s there.

## Goals / Non-Goals

**Goals:**
- Arc planning has its own role so its model is set independently of `researcher` (World Advisor) and the strict-schema local roles.
- Out of the box (both `DEFAULT_MODELS` and `fastDefaultModelConfig`) and in the local preset, `arc_planner` resolves to a hosted model — the 180 s local timeout does not happen without a manual override.
- The live NarutoLarp story is fixed with no settings change (its `model_config` has no `arc_planner` key → hosted default).
- One call-site change; everything else is role-table plumbing.

**Non-Goals:**
- No change to arc planning's schema, prompt content, retry/validation, or preview-then-confirm flow.
- No change to any other role's model.
- No `model_config` data migration.
- Not making `arc_planner` a streaming or media role — it is a plain configurable text role.

## Decisions

### D1. `arc_planner` is a configurable text role with a hosted default

Add it to `MODEL_ROLES` and `CONFIGURABLE_TEXT_ROLES`. `DEFAULT_MODELS.arc_planner` and `fastDefaultModelConfig().arc_planner` both point at a mid-tier hosted structured-output model. Candidate: `anthropic/claude-haiku-4.5` — already the verified-live default for `validator` / `extractor` / `summarizer` / `moderator`, good at compact JSON, cheap, and a full arc plan is a small payload. (`researcher`'s own `DEFAULT_MODELS` value is `claude-opus-4.1`; arc planning does not need that tier.) Tasks may pick a different hosted id, but it MUST be one already verified live in `DEFAULT_MODELS` to avoid a fresh availability check.

*Alternative considered:* default `arc_planner` to the same value as `researcher` and let the local presets diverge. Rejected — the point is that the *default* path is hosted; a story on `defaultModelConfig()` should not inherit opus for this.

### D2. The local preset routes `arc_planner` hosted, with a comment

`LOCAL_MODEL_PRESET` currently maps every `CONFIGURABLE_TEXT_ROLES` entry to a local model, overriding three to the strict-schema local model. `arc_planner` is the first entry that should NOT be local by default: it is a single large one-shot JSON generation, not the short strict-schema calls `dolphin3` handles per turn, and it is exactly the call that timed out. Set `LOCAL_MODEL_PRESET.arc_planner` to the hosted default (same id as D1), with a comment explaining why it is the one configurable text role the local preset leaves hosted. `fastDefaultModelConfig()` likewise sets `arc_planner` to the hosted id rather than a `FAST_LOCAL_*` one.

A GM running fully local and willing to wait can still override `arc_planner` to an Ollama model in Model Settings — the role is configurable; only its default changes.

*Consequence for `roles.test.ts`:* the "every `CONFIGURABLE_TEXT_ROLES` role resolves to a local model under `localModelConfig()`" style assertions (if any iterate the whole set expecting `ollama/`) must special-case `arc_planner`. Check the exact assertions when implementing; the fully-local test that lists `validator`/`gatekeeper`/`researcher` as `dolphin3` is unaffected.

### D3. `LOCAL_ROLE_IDENTITIES.arc_planner`

`LOCAL_ROLE_IDENTITIES` is `Record<ModelRole, string>` — a new role needs an entry or the type breaks. Add one even though the default model is hosted (the identity is only prepended when a GM overrides to an Ollama model): e.g. *"You are StoryForge's campaign arc planner. Sketch where the story is heading as structured arcs; return only the requested JSON, never prose or chapter text, and never invent established canon."*

### D4. `world-authoring.ts` switches the role string

`runArcPlannerCall`: `role: 'researcher'` → `role: 'arc_planner'`. The nearby comment about "role `researcher` (already local strict-schema)" updates to name `arc_planner` and its hosted default. `world-authoring.test.ts` asserts `hoisted.lastCall?.role === 'arc_planner'`.

### D5. UI label

`model-settings.tsx` `ROLE_LABELS` gains `arc_planner: 'Arc planner'`. `<RoleModelPicker>` needs nothing else — it iterates `CONFIGURABLE_TEXT_ROLES` and reads the label map.

## Risks / Trade-offs

- **[A story on `defaultModelConfig()` / `fastDefaultModelConfig()` now makes a hosted arc-planner call the GM might expect to be local]** → It is a GM-triggered authoring action behind a button, cost-guarded and `usage_log`-recorded like every other call, and the default is a cheap model. The alternative (local by default) is the bug being fixed. A fully-local GM overrides one role.
- **[New role means every `Record<ModelRole, …>` in `roles.ts` needs an entry]** → `DEFAULT_MODELS` and `LOCAL_ROLE_IDENTITIES` are the two; TypeScript fails the build if either is missed, so this is caught, not silent.
- **[`roles.test.ts` iteration assertions may over-generalize about `CONFIGURABLE_TEXT_ROLES`]** → Read them during implementation; adjust the one(s) that assume every configurable role is local under the local preset.
- **[Chose `claude-haiku-4.5` without a fresh live check]** → It is already an active `DEFAULT_MODELS` id verified 2026-08-13; no new id is introduced.

## Migration Plan

1. `roles.ts`: add `arc_planner` to `MODEL_ROLES`, `CONFIGURABLE_TEXT_ROLES`, `DEFAULT_MODELS` (hosted), `fastDefaultModelConfig()` (hosted), `LOCAL_MODEL_PRESET` (hosted, with comment), `LOCAL_ROLE_IDENTITIES`.
2. `world-authoring.ts`: `runArcPlannerCall` role `'researcher'` → `'arc_planner'`; update the comment.
3. `model-settings.tsx`: `ROLE_LABELS.arc_planner = 'Arc planner'`.
4. `roles.test.ts`: add/adjust — `arc_planner` resolves; its default is hosted (not `ollama/`); `fastDefaultModelConfig().arc_planner` is hosted; existing iteration assertions still pass.
5. `world-authoring.test.ts`: assert the draft/revise call uses `arc_planner`.
6. Docs: `schema-system.md` (arc-plan AI note names the role + hosted default), `local-deployment.md` (why `arc_planner` stays hosted in the local preset).
7. Verify: `apps/web` `npm test` / `typecheck` / `build`; docs build. On the live NarutoLarp story, "Draft with AI" now completes (hosted default) with no settings change.
8. **Rollback:** revert the six edits. Any `model_config` row that had an `arc_planner` key keeps it harmlessly (unknown-but-optional; `modelConfigSchema` would reject it only if `MODEL_ROLES` no longer lists it — so on rollback, such rows would fail `.strict()`; acceptable since the feature is new and no production story sets it explicitly, but note it).

## Open Questions

- **`claude-haiku-4.5` vs a free OpenRouter model as the default?** Leaning Haiku for JSON reliability on a GM-facing authoring action; a `:free` model is a false economy if it fails the schema and burns the retry. Settle in tasks.
