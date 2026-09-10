## 1. Schema — track + startsAfter

- [x] 1.1 `apps/web/src/lib/engine/world-authoring.ts`: extend the `arcPlanSchema` entry with `track: z.string().trim().min(1).max(60).optional()` and `startsAfter: z.string().trim().min(1).max(120).optional()`.
- [x] 1.2 Add an array-level `.superRefine` on `arcPlanSchema`: every non-empty `startsAfter` must equal the `name` of another entry that appears **earlier** in the list (rejects missing ref, self-ref, and forward/cyclic refs). Also reject an entry that sets both `current: true` and a `startsAfter` (Open Question resolved: an explicitly-current arc ignores `startsAfter`, so the combination is a contradiction).
- [x] 1.3 Unit tests in `world-authoring.test.ts`: schema accepts `track` + valid `startsAfter`; rejects a `startsAfter` naming a missing arc, a later arc, itself; rejects `current` + `startsAfter` together; a plan with neither field still parses unchanged.

## 2. Engine — liveArcs

- [x] 2.1 `world-authoring.ts`: add pure `liveArcs(plan: ArcPlan): ArcEntry[]` per design D2 — group by `track ?? 'main'`; an arc is eligible when `startsAfter` is empty or names an arc that is marked `current` (or is itself an earlier eligible arc that has been consumed as a predecessor); within each track the live arc is the first eligible non-`current` arc with the smallest `chaptersAway` (ties → list order); an arc marked `current` is always live; return the union across tracks in list order; `[]` for an empty plan.
- [x] 2.2 Replace `currentArc` body with `return liveArcs(plan)[0] ?? null;` (keep the export and signature for existing callers).
- [x] 2.3 Unit tests: single default-track plan with no `startsAfter` → `liveArcs` returns exactly what `currentArc` used to (one arc, nearest/`current`); two arcs on different tracks, both nearest on their track → both returned; an arc with `startsAfter` pointing at a non-`current` predecessor → omitted; same arc after the predecessor is marked `current` → included; `currentArc` still returns the first live arc.

## 3. Engine — AI drafting & revision

- [x] 3.1 `world-authoring.ts`: add `ArcPlanGenerationError extends Error`. Add `ARC_PLANNER_PROMPT` (system prompt): a senior-GM planner that returns ONLY a JSON array matching the arc-plan schema; explain `track` (parallel threads), `startsAfter` (a dependency on another arc by name), `kind`, and that `chaptersAway` is an estimate; forbid prose, chapter text, and any change to canon.
- [x] 3.2 `draftArcPlan(storyId, userId, seed?: string): Promise<ArcPlan>` — `requireRole(['owner','gm'])`; load story (`getStory`), active entities (`listEntities`, filter `status === 'active'`), last ~5 chapters (`listChapters`, `stripGmNotes` each), the current plan (`getArcPlan`); build the user prompt (canon summary/rules-only if a universe is pinned, entities, recent chapters, existing plan JSON, the seed or "no seed — propose a fresh 2–4 arc plan"); `callStructured({ role: 'researcher', modelConfig: story.modelConfig, schema: arcPlanSchema, systemPrompt: ARC_PLANNER_PROMPT, userPrompt, storyId }, { apiKey: (await resolveStoryApiKey(storyId)).key, usage: createUsageRecorder(storyId, userId), budget: createBudgetGuard(storyId, userId) })`; return `arcPlanSchema.parse(result.data)`; on `StructuredOutputError` throw `ArcPlanGenerationError`.
- [x] 3.3 `reviseArcPlan(storyId, userId, instruction: string): Promise<ArcPlan>` — same shape; require a non-empty trimmed `instruction` (≤ 1000 chars); user prompt includes the **whole** current plan as JSON plus the instruction and asks for the entire revised plan back; same `callStructured` call and error handling.
- [x] 3.4 Neither function writes anything — no `setArcPlan`, no `world_advisor_requests` row, no `revalidatePath`. Confirm by reading the code back.
- [x] 3.5 Unit tests (mock `@/lib/ai/gateway`'s `callStructured`): `draftArcPlan` returns the parsed plan on success; throws `ArcPlanGenerationError` when `callStructured` throws `StructuredOutputError`; `reviseArcPlan` rejects an empty instruction before any model call; both call `requireRole` (assert a player is rejected).

## 4. Context assembly — multi-arc direction

- [x] 4.1 `apps/web/src/lib/engine/context.ts`: rename `AssembleContextInput.arcDirection` to `arcDirections?: readonly ArcDirection[]` where `ArcDirection = { name; summary; characters: readonly string[]; kind: 'downtime'|'plot'; chaptersAway: number; track: string }`.
- [x] 4.2 In the turn section: when `arcDirections` is non-empty, render one `## Story Direction (GM-authored)` heading, then one block per arc — `Arc: <name>  (<kind>, track "<track>", ~<n> chapters away)`, the summary, `Characters involved: …`. When `length > 1`, prepend a line: "These arcs run in parallel — advance whichever the players' actions touch; do not force any to begin this turn." Keep the existing "context, not an instruction" tail. One `untrustedSections` block; no branch on chapter format.
- [x] 4.3 `apps/web/src/lib/engine/turns.ts`: `buildTurnContext` computes `arcDirections = liveArcs(readArcPlan(story.turn_config)).map((arc) => ({ ...arc, track: arc.track ?? 'main', characters: arc.characters }))` and passes it.
- [x] 4.4 `apps/web/src/lib/engine/turn-modes.ts`: adjust the campaign structural-tail line added in `gm-world-authoring` to read "…a Story Direction section (one or more concurrent arcs)…".
- [x] 4.5 `context.test.ts`: the section renders one block for a single live arc (with its track); renders two blocks + the parallel lead line for two live arcs on different tracks; omits an arc gated by `startsAfter`; omits the whole section when `arcDirections` is empty/undefined.

## 5. Server actions

- [x] 5.1 `apps/web/src/app/stories/[storyId]/world/action-state.ts`: add `ArcPlanDraftActionState = { status: 'idle'|'error'|'success'; message?: string; plan?: ArcPlan }` + `initialArcPlanDraftState`.
- [x] 5.2 `apps/web/src/app/stories/[storyId]/world/actions.ts` (still `'use server'`, async-only): `draftArcPlanAction(storyId, prev, formData)` — `requireUser`; read optional `seed`; call `draftArcPlan`; return `{ status: 'success', plan }` or `{ status: 'error', message }`. No `revalidatePath`.
- [x] 5.3 `reviseArcPlanAction(storyId, prev, formData)` — `requireUser`; read `instruction` (string, required); call `reviseArcPlan`; typed state; no `revalidatePath`.

## 6. UI — editor

- [x] 6.1 `apps/web/src/app/stories/[storyId]/world/arc-plan.tsx`: `DraftArc` gains `track: string` and `startsAfter: string`; `toDraft` / `emptyDraft` / `serialize` updated (serialize omits empty `track` and empty `startsAfter`; `track` trimmed).
- [x] 6.2 Each editor row: a `track` text `<Input>` (placeholder "main") and a `startsAfter` `<select>` whose options are "— none —" plus the `name` of every *other* row; disable the option for the row's own name.
- [x] 6.3 Add an "AI" panel above the rows: a `seed` `<Textarea>` + "Draft with AI" button (bound `draftArcPlanAction` via `useActionState`), and an `instruction` `<Input>` + "Edit with AI" button (bound `reviseArcPlanAction`). On a `success` state, `setRows(plan.map(toDraft))` and show a banner: "AI draft loaded — review the arcs and press Save arc plan to keep it, or Discard." Discard restores the last-saved `plan` prop.
- [x] 6.4 `<ArcPlanView>` (read-only): show the `track` as a chip when not `"main"`, and "after: <arc>" when `startsAfter` is set; when two shown arcs share neither track nor a dependency chain, they read as concurrent (a short "runs alongside …" note is enough — no need for a swimlane layout).
- [x] 6.5 `world/page.tsx`: no change needed beyond passing the same `plan` prop (the editor already receives it); confirm `<ArcPlanEditor>`/`<ArcPlanView>` still wired for `isGM` / everyone.

## 6b. "Main characters" wording (folded-in follow-up)

- [x] 6b.1 `arc-plan.tsx`: label the row's characters `<Input>` "Main characters" with placeholder "The characters this arc centers on — comma-separated"; the editor card description says "its summary and its main characters".
- [x] 6b.2 `<ArcPlanView>`: prefix the character chips with a "Main characters:" label.
- [x] 6b.3 `context.ts`: the rendered arc line reads `Main characters: …` (was `Characters involved: …`); `context.test.ts` assertion updated.
- [x] 6b.4 `ARC_PLANNER_PROMPT` (`world-authoring.ts`): the `characters` bullet reads "the arc's main characters — the ones it centers on, not everyone who appears".
- [x] 6b.5 `specs/world-authoring` + `specs/context-assembly` deltas: "characters" → "main characters" / "main-character list" throughout.

## 8. Parallel arcs — every active arc is live (folded-in follow-up)

- [x] 8.1 `world-authoring.ts` `arcEntrySchema`: rename `current` → `active` (optional boolean). Drop the `current` + `startsAfter` mutual-exclusion refine; keep the `startsAfter` self-/forward-/missing-reference validation. Comment `track` as an organisational label only and `startsAfter` as advisory.
- [x] 8.2 `liveArcs(plan)`: replace the per-track selection with `plan.filter((arc) => arc.active === true)` (list order). `currentArc` stays `liveArcs(plan)[0] ?? null`. Export `DEFAULT_TRACK` for the UI.
- [x] 8.3 `ARC_PLANNER_PROMPT`: document `active` (multiple arcs run in parallel — story arcs and character arcs), `track` as an organisational label, `startsAfter` as a planning hint.
- [x] 8.4 `arc-plan.tsx`: `DraftArc.current` → `active`; `toDraft`/`emptyDraft`/`serialize` updated; the shared `name="current-arc"` radio → a per-row `<input type="checkbox">` "Active now" with `toggleActive(index)`. Editor card description rewritten for "every arc you mark Active now runs in parallel".
- [x] 8.5 `<ArcPlanView>`: an "active now" / "planned" badge per arc, planned arcs dimmed; the multi-track note replaced with an "{n} arcs running in parallel" note keyed on the active count.
- [x] 8.6 `context.test.ts` / `world-authoring.test.ts`: retarget the `liveArcs` and schema tests — every `active` arc is live regardless of track; `active` + unmet `startsAfter` still live; nothing active → `[]`; two active arcs on one track both live. `current` → `active` in fixtures.
- [x] 8.7 `specs/world-authoring` + `specs/context-assembly`: rewrite the "feeds the narrator" requirement + scenarios for "every active arc, no per-track winnowing, startsAfter advisory".
- [x] 8.8 Docs: `context-assembly.md` (`liveArcs` = `filter(active)`), `schema-system.md` World-tab arc-plan bullet (Active now checkbox, track/startsAfter as labels/hints).

## 7. Docs & verification

- [x] 7.1 `docs/docs/architecture/context-assembly.md`: update the Story Direction subsection — it now renders every *live* arc (nearest not-yet-started arc per track, plus any `current`), each labeled with its track, with a parallel-arcs lead line when more than one is live; `startsAfter` gates an arc until the GM marks its predecessor current.
- [x] 7.2 `docs/docs/architecture/schema-system.md` (The World tab section): document `track` (parallel threads) and `startsAfter` (a dependency by arc name), and the "Draft with AI" / "Edit with AI" panel — AI fills the editor, the GM reviews and Saves; nothing persists on generation. `npm run build` in `docs/` clean.
- [x] 7.3 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [ ] 7.4 Manual check on the live local NarutoLarp story: save a plan with two arcs on different tracks and small distances → a debug dump (baseline page or a log) of the next turn's context shows both under one Story Direction heading with the parallel lead line; add a third arc with `startsAfter` the first → it does not appear until the first is marked current; "Draft with AI" from a seed loads arcs into the editor without saving; "Edit with AI" with an instruction revises them; Save persists.
- [x] 7.5 `openspec validate arc-plan-structure-and-ai-drafting` passes; apply and `openspec archive` **after** `gm-world-authoring` is archived.
