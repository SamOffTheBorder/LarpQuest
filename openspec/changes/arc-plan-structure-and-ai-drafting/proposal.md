## Why

The `gm-world-authoring` arc plan is a flat ordered list: every arc is implicitly sequential, distinguished only by a GM's "~N chapters away" guess. Real campaigns run arcs in parallel (a main plot plus a character's side thread) and in explicit dependency ("the recovery arc starts once the war arc resolves"), and the GM currently has no way to express either. Separately, `gm-world-authoring` deliberately made the plan GM-authored only; GMs have since asked to hand a rough plan to the model and get it fleshed out, the same propose-then-approve way the World Advisor already suggests ledger facts.

## What Changes

- **Arc structure.** Each arc entry gains an optional `track` (a short label, default `"main"`) and an optional `startsAfter` (the name of another arc that must resolve first). Arcs on the same track are a sequence; arcs on different tracks with overlapping distance run in parallel; `startsAfter` expresses a cross-track dependency. The arc-plan editor gets a track field per row and a "starts after" picker.
- **The narrator's Story Direction section becomes multi-arc.** Instead of one "current arc", `assembleContext` receives the set of *live* arcs — every arc whose `startsAfter` is satisfied (or empty) that is the nearest unstarted arc on its track — and renders each with its track so the narrator knows which are concurrent. A single-track plan with no `startsAfter` behaves exactly as today.
- **AI arc drafting, as an approved proposal.** A GM action "Draft with AI" takes an optional seed prompt, calls the model (role `researcher`) with the story's canon / entities / recent chapters / existing plan, and returns a complete candidate arc plan validated against the arc-plan schema. It is shown as a preview and written only when the GM confirms — nothing is saved on generation. Mirrors `askWorldAdvisor` → `applyWorldAdvisorEdit`.
- **AI plan revision, in place.** Alongside the manual row editor, an "Edit with AI" action takes a free-text instruction ("add a downtime arc after the war", "push everything back three chapters", "split the border arc into two") and returns a revised candidate plan as the same kind of preview-then-confirm proposal. This matches the manual-edit / AI-edit split the chapter lifecycle already has.
- **BREAKING (spec-level, within an unshipped capability):** reverses the `gm-world-authoring` Non-goal "no AI-generated arc plan; GM writes it." The plan is still never changed without an explicit GM confirm.

Non-goals (unchanged from `gm-world-authoring`): nothing auto-advances the `current`/live arc or decrements `chaptersAway`; the AI does not run the arc (it drafts the plan, the normal turn loop plays it out); arc `characters` stay free text, not entity links.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `world-authoring`: the arc plan gains `track` + `startsAfter` structure; a new requirement for AI-drafted / AI-revised arc plans as GM-approved proposals (reversing the prior AI Non-goal).
- `context-assembly`: the Story Direction section is derived from the set of live arcs (multi-track), not a single current arc.

## Impact

- **Migration:** none. `track` / `startsAfter` ride the existing `turn_config.arc_plan` jsonb; the AI draft is transient until confirmed, then saved through the existing `setArcPlan`.
- **Engine:** `apps/web/src/lib/engine/world-authoring.ts` — `arcPlanSchema` gains two optional fields; `currentArc` is replaced/augmented by `liveArcs(plan)`; new `draftArcPlan(storyId, userId, seed)` and `reviseArcPlan(storyId, userId, instruction)` (model call, `researcher` role, Zod-validated, one retry then typed error, `usage_log` per call).
- **Context:** `apps/web/src/lib/engine/context.ts` `AssembleContextInput.arcDirection` becomes `arcDirections?: ArcDirection[]`; `turns.ts` maps `liveArcs(...)`. `turn-modes.ts` campaign tail wording adjusts for "one or more" direction arcs.
- **Server actions / UI:** `world/actions.ts` gains `draftArcPlanAction` / `reviseArcPlanAction`; `world/action-state.ts` a proposal state; `arc-plan.tsx` gains the track + starts-after inputs and a "Draft with AI" / "Edit with AI" panel with a preview-and-confirm step.
- **Docs:** `context-assembly.md` (multi-arc direction), `schema-system.md` (the World tab section — track / parallel arcs, AI drafting).
- **Ordering:** stacks on `gm-world-authoring` (modifies the `world-authoring` capability it introduces); apply and archive after it.
