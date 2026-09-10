## Context

`gm-world-authoring` added `apps/web/src/lib/engine/world-authoring.ts`: `arcPlanSchema` (`z.array(z.object({ name, summary, characters, kind, chaptersAway, current? })).max(20)`), `getArcPlan` / `setArcPlan` (owner/GM, merge `arc_plan` into opaque `turn_config`), `readArcPlan` (opaque accessor), and `currentArc(plan)` (the `current` entry, else nearest `chaptersAway`, else null). `buildTurnContext` (`turns.ts`) computes `arcDirection = currentArc(readArcPlan(turn_config))` and passes it to `assembleContext`, which renders one `## Story Direction (GM-authored)` block. The World tab UI is `world/arc-plan.tsx` (`<ArcPlanEditor>` client rows + hidden JSON field → `setArcPlanAction`; `<ArcPlanView>` read-only).

Adjacent patterns to reuse:
- **World Advisor** (`world-advisor.ts`): `askWorldAdvisor` runs a `role: 'researcher'` `callStructured` with a Zod schema, one retry, `usage_log` per attempt via `createUsageRecorder`, `createBudgetGuard`; on `StructuredOutputError` it records a `failed` row instead of throwing. The response is stored, then a separate `applyWorldAdvisorEdit` writes it only on explicit GM confirm. This is exactly the "AI proposes, GM approves" shape the arc drafting needs.
- **Chapter lifecycle** (`chapter-revision.ts` + `chapter-edit-panel.tsx`): a manual editor and an "edit with AI" instruction field side by side, the AI path calling `reviseChapterWithNarrator`.
- `researcher` is already in `CONFIGURABLE_TEXT_ROLES`, already routed to the local strict-schema model (`LOCAL_STRICT_SCHEMA_MODEL` / dolphin3) in `roles.ts`, and already the World Advisor's role — no new role, no `model_config` migration, no settings-UI change.

Constraints (CLAUDE.md): every model call declares a role and resolves from `model_config`; every AI structured output is Zod-parsed (one retry, then typed error); every model call writes `usage_log`; no genre/universe conditionals in engine code — the direction section renders from plain plan data.

## Goals / Non-Goals

**Goals:**
- Arc entries can express *parallel* (different `track`) and *sequential* (same `track`, or `startsAfter`) relationships, with a single-track no-`startsAfter` plan behaving exactly as today.
- The narrator's Story Direction section reflects *all* live arcs, labeled by track, when more than one runs concurrently.
- A GM can draft a whole arc plan from a seed, or revise the existing plan with an instruction, and always reviews a preview before anything is saved.
- Reuse the World Advisor's propose/approve plumbing and the chapter panel's manual/AI-edit split rather than new patterns.
- Zero migration.

**Non-Goals:**
- No auto-advancement: nothing marks an arc "resolved", flips `current`, or decrements `chaptersAway`. "Live" is computed from `startsAfter` + nearest-on-track, and `startsAfter` resolution is a GM signal (see D2), not an automatic story-state check.
- The AI drafts the *plan*, never runs it — the normal turn loop plays arcs out.
- Arc `characters` stay free text; no entity-id linkage.
- No new model role, no `model_config` change, no arc-plan versioning/history table.
- No streaming for the draft (it is a small JSON payload, not prose).

## Decisions

### D1. `track` + `startsAfter` as two optional string fields on the arc entry

`arcPlanSchema` entry gains:
- `track: z.string().trim().min(1).max(60).optional()` — rendered/treated as `"main"` when absent.
- `startsAfter: z.string().trim().min(1).max(120).optional()` — must equal the `name` of another entry in the same plan; enforced by a `.superRefine` on the array (also guards against self-reference and, for simplicity, against `startsAfter` cycles by requiring the referenced arc to appear earlier in the list).

*Alternative considered:* stable per-arc `id`s and `startsAfter` by id. Rejected for now — the plan is small, GM-authored, edited as a whole; names are already how a GM refers to arcs, and the editor can offer a dropdown of existing names so typos are unlikely. An `id` scheme is a clean later migration if arc references need to survive renames.

*Alternative considered:* a numeric `group` (parallel = same group, sequential = group order). Rejected — can't express "C starts partway through B", and the user explicitly picked the track + starts-after model.

### D2. `liveArcs(plan)` replaces `currentArc` for context; `currentArc` kept as a thin wrapper

New pure `liveArcs(plan): ArcEntry[]`:
1. Group entries by effective track (`track ?? 'main'`).
2. An arc is **started-behind** if it is explicitly `current`, OR another arc names it in `startsAfter` and *that* arc is itself live or behind — i.e. `startsAfter` chains resolve left to right. Concretely: walk the list once; an arc is "past" if it is `current` or an earlier arc on any track has already been consumed as its predecessor. Keep it simple: an arc is **eligible** when its `startsAfter` is empty or the named arc is marked `current` or appears before it and is itself eligible-and-past.
3. Within each track, the live arc is the first eligible arc that is not itself marked `current` and has the smallest `chaptersAway` (ties → list order). An arc marked `current` is always live.
4. Return the union across tracks, in list order. Empty plan → `[]`.

`currentArc(plan)` becomes `liveArcs(plan)[0] ?? null` so any remaining single-arc callers keep working.

The precise "is the predecessor resolved?" question has no story-state signal (Non-goal: no auto-advancement). The pragmatic rule: `startsAfter` gates an arc **until the GM marks the predecessor `current` or removes the `startsAfter`**. This keeps `liveArcs` a pure function of the plan and makes the gate a visible GM control, consistent with how `current` already works.

### D3. `AssembleContextInput.arcDirection` → `arcDirections: ArcDirection[]`

`ArcDirection` gains `track: string`. `assembleContext` renders one `## Story Direction (GM-authored)` heading; under it, one block per arc (name, `(kind, track "<track>", ~N chapters away)`, summary, characters). When `arcDirections.length > 1`, a lead line: "These arcs are running in parallel — advance whichever the players' actions touch; do not force any to begin." When empty/absent, no section (unchanged). Still one `untrustedSections` block; still no branch on chapter format. `turn-modes.ts` campaign-tail wording: "If a Story Direction section is present, it may describe one or more concurrent arcs…".

`turns.ts`: `arcDirections = liveArcs(readArcPlan(turn_config)).map(toArcDirection)`.

### D4. AI drafting: `draftArcPlan` / `reviseArcPlan` in `world-authoring.ts`, preview-then-confirm in the UI, no new table

- `draftArcPlan(storyId, userId, seed?: string): Promise<ArcPlan>` — `requireRole(['owner','gm'])`; gather canon (compressed), active entities, last ~5 chapters (GM-notes stripped), current plan; `callStructured({ role: 'researcher', modelConfig: story.modelConfig, schema: arcPlanSchema, systemPrompt: ARC_PLANNER_PROMPT, userPrompt, storyId }, { usage, budget })`; return `arcPlanSchema.parse(result.data)`. On `StructuredOutputError`, throw a typed `ArcPlanGenerationError` (the UI shows it; no persisted `failed` row — unlike the advisor there's no history list for drafts).
- `reviseArcPlan(storyId, userId, instruction: string): Promise<ArcPlan>` — same, but the prompt includes the existing plan as JSON and the instruction, and asks for the whole revised plan back.
- **No persistence in either.** They return a candidate `ArcPlan`. The client holds it in component state and shows it in the editor rows (populated but unsaved) with a banner "AI draft — review and Save arc plan to keep it, or discard". The existing `setArcPlanAction` is the confirm. This *is* the chapter panel's manual/AI split: AI fills the editor, the human saves.
- Server actions: `draftArcPlanAction(storyId, prev, formData)` reads `seed`; `reviseArcPlanAction` reads `instruction`. Both return `{ status, message?, plan?: ArcPlan }` (`ArcPlanDraftActionState` in `action-state.ts`). They do **not** `revalidatePath` (nothing persisted).
- `usage_log`: written by `callStructured` per attempt, as for every other model call. Budget guard: `createBudgetGuard(storyId, userId)` — a draft is charged like an advisor question.

*Alternative considered:* store the draft as a row (like `world_advisor_requests`) and confirm via an RPC. Rejected — there's no need for a durable history of rejected drafts, and "AI fills the editor, GM saves" is fewer moving parts and matches an existing pattern.

### D5. Editor UI

`<ArcPlanEditor>` rows gain a `track` text input (placeholder "main") and a `startsAfter` `<select>` populated from the other rows' names (option "— none —"). Serialization drops empty `track` / `startsAfter`. A small "AI" section above the rows: a seed textarea + "Draft with AI", and an instruction input + "Edit with AI"; either result calls `setRows(fromPlan(candidate))` and shows the review banner. `<ArcPlanView>` shows the `track` as a chip and "after: <arc>" when set, and groups or labels concurrent arcs.

### D6. Failure behavior

| Path | Behavior |
|---|---|
| `startsAfter` names a missing/later/self arc | `arcPlanSchema` refine fails → `setArcPlan` throws → stored plan unchanged (manual save and AI-confirm both) |
| `draftArcPlan` / `reviseArcPlan` model output unparseable after retry | `ArcPlanGenerationError` → UI error, `usage_log` rows exist, nothing persisted |
| Draft generated, GM never confirms | no write; navigating away discards component state |
| Non-owner/GM invokes draft/revise/confirm | `requireRole` throws in the engine; `setArcPlan` already guards confirm |
| Malformed AI plan that *does* parse but is nonsense | GM sees it in the editor and edits or discards before saving — the human review step is the safeguard |
| `liveArcs` on a malformed stored plan | `readArcPlan` already returns `[]` on parse failure → no direction section |

## Risks / Trade-offs

- **`startsAfter` "resolution" is a GM signal, not real story state** → Documented as a Non-goal; the gate lifts when the GM marks the predecessor `current` or clears `startsAfter`. Automating it needs an "arc resolved" concept that doesn't exist. Acceptable: the plan is a GM planning tool, edited as the story moves.
- **AI draft quality on the local strict-schema model (dolphin3)** → The output only has to be a *valid* arc plan; the GM reviews and edits every field before saving. A weak draft is a starting point, not a commitment. Same latitude as the World Advisor's suggestions.
- **Multi-arc direction section grows the prompt** → Bounded: `liveArcs` returns at most one arc per track, tracks are GM-created and few; each block is a name + one paragraph. Comparable to adding one more recent-chapter snippet.
- **Name-based `startsAfter` breaks on rename** → The editor's dropdown keeps them in sync during a session; a rename that orphans a reference fails the next save with a clear message. An `id` scheme is the clean fix if this bites.
- **Reverses a just-shipped Non-goal** → Intentional and user-requested; the "never persist without explicit GM confirm" guarantee from `gm-world-authoring` is preserved.

## Migration Plan

1. `world-authoring.ts`: extend `arcPlanSchema` (`track`, `startsAfter` + array refine); add `liveArcs`, keep `currentArc` as `liveArcs(...)[0] ?? null`; add `draftArcPlan`, `reviseArcPlan`, `ArcPlanGenerationError`, `ARC_PLANNER_PROMPT`.
2. `context.ts`: `arcDirection` → `arcDirections: ArcDirection[]` (+ `track`); render one block per arc with the concurrent-arcs lead line.
3. `turns.ts`: `liveArcs(readArcPlan(...))` → `arcDirections`.
4. `turn-modes.ts`: campaign-tail wording for one-or-more direction arcs.
5. `world/actions.ts` + `action-state.ts`: `draftArcPlanAction`, `reviseArcPlanAction`, `ArcPlanDraftActionState` (no revalidate).
6. `world/arc-plan.tsx`: `track` input, `startsAfter` select, AI draft/revise panel + review banner.
7. Tests: `world-authoring.test.ts` (schema `track`/`startsAfter`, refine rejects bad ref; `liveArcs` — single-track unchanged, two tracks both live, `startsAfter` gate); `context.test.ts` (multi-arc section, concurrent lead line, gated arc omitted). SQL: none.
8. Docs: `context-assembly.md`, `schema-system.md` (World tab: parallel arcs, AI drafting).
9. **Rollback:** revert the code; `track` / `startsAfter` keys on any stored `arc_plan` become ignored extra fields (the pre-change `arcPlanSchema` would need `.passthrough()` or a re-parse tolerating them — note: the current schema uses `z.object` without `.strict()`, so unknown keys are already dropped, not rejected; rollback is clean). No data migration.
10. Verify: `apps/web` `npm test` / `typecheck` / `build`; docs build; on the live NarutoLarp story — save a two-track plan and confirm both arcs show in a debug dump of the next turn's context; "Draft with AI" from a seed returns a plan into the editor without saving; "Edit with AI" revises it; Save persists.

## Open Questions

- **Should a `current` arc and a `startsAfter` on the same entry be mutually exclusive?** Leaning yes (an explicitly-current arc ignores `startsAfter`) — cheap refine, avoids a contradictory entry. Will settle in tasks.
- **Does the arc planner prompt get the *live* arcs or the whole plan for a revision?** The whole plan (the GM may be reorganizing future arcs). Draft-from-seed gets the whole existing plan too, as "here's what exists, extend/replace per the seed."
