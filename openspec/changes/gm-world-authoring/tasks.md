## 1. Database — direct canon edit RPC

- [x] 1.1 New migration `supabase/migrations/20260907000001_gm_canon_edit.sql`: `create function apply_gm_canon_edit(p_story_id uuid, p_user_id uuid, p_operations jsonb, p_note text) returns table(request_id uuid, before_ledger jsonb, after_ledger jsonb)`, `language plpgsql`, `security definer`, `set search_path = public, pg_temp`.
- [x] 1.2 In the function body, in one transaction: reject an empty-trimmed `p_note`; re-check `p_user_id` is `owner`/`gm` in `story_members` for `p_story_id`; validate `p_operations` (jsonb array, 1–10 elements, each `{op: 'set'|'remove', key: non-empty}`, `set` has `value`, keys unique) — reuse the loop from `apply_world_advisor_edit` (or extract a shared `_apply_ledger_operations(ledger jsonb, ops jsonb) returns jsonb`); `select world_ledger ... for update`, snapshot, apply, `update stories set world_ledger`.
- [x] 1.3 In the same function: `insert into world_advisor_requests (...)` with `question = p_note`, `answer = 'Direct GM canon edit.'`, `grounding = 'grounded'`, `proposed_patch = p_operations`, `status = 'applied'`, `requester_id`/`applied_by = p_user_id`, before/after snapshots, `applied_at = now()`; and `insert into canon_exceptions (story_id, rule_id, exception_note, created_by)` with `rule_id = 'gm_canon_edit'`, `exception_note = p_note`, null entity/capability scope. Return the new request id + snapshots.
- [x] 1.4 `revoke all on function apply_gm_canon_edit(uuid, uuid, jsonb, text) from public, anon, authenticated;` `grant execute ... to service_role;`
- [x] 1.5 Apply locally via `docker exec -i supabase_db_storyforge psql -U postgres -d postgres`; confirm no errors. Confirm `rls_coverage.sql` shows no new gap.

## 2. Database — types + test

- [x] 2.1 `apps/web/src/lib/supabase/database.types.ts`: add the `apply_gm_canon_edit` RPC signature (Args `{ p_story_id, p_user_id, p_operations: Json, p_note: string }`, Returns `{ request_id: string; before_ledger: Json; after_ledger: Json }[]`). `npm run typecheck` clean.
- [x] 2.2 New `supabase/tests/gm_canon_edit.sql` (transactional): a GM's `set` op adds the ledger key, writes an `applied` `world_advisor_requests` row with the note as `question`, and a `canon_exceptions` row with `rule_id = 'gm_canon_edit'` and the note; a non-member/player caller raises and writes nothing; an empty note raises; a 11-op array raises.

## 3. Engine — world-authoring module

- [x] 3.1 New `apps/web/src/lib/engine/world-authoring.ts`: `applyGmCanonEdit(storyId, userId, operations, note)` — `requireRole(['owner','gm'])`; parse `operations` through `z.array(worldLedgerOperationSchema).min(1).max(10)` + a unique-key refinement (reuse `worldLedgerOperationSchema` from `world-advisor-schema.ts`); parse `note` (`z.string().trim().min(1).max(500)`); call `apply_gm_canon_edit`; map the returned request via the existing `toRequest` shape and return a `WorldAdvisorRequest`.
- [x] 3.2 In the same module: `arcPlanSchema` = `z.array(z.object({ name: string trim 1–120, summary: string trim 1–2000, characters: z.array(string trim min 1).max(30).default([]), kind: z.enum(['downtime','plot']), chaptersAway: z.number().int().min(0).max(999), current: z.boolean().optional() })).max(20)`; export `ArcPlan` / `ArcEntry` types.
- [x] 3.3 `getArcPlan(storyId, userId)` — `assertMember`; read `stories.turn_config.arc_plan`; `arcPlanSchema.safeParse` → `[]` on failure/absent; never throws.
- [x] 3.4 `setArcPlan(storyId, userId, plan)` — `requireRole(['owner','gm'])`; `arcPlanSchema.parse(plan)`; merge `arc_plan` into `turn_config` (the `setChapterFormat` / `setTalkativeness` pattern in `mode-switching.ts`); no model call.
- [x] 3.5 `readArcPlan(turnConfig): ArcPlan` — opaque-jsonb accessor for `buildTurnContext`, `safeParse` → `[]`. `currentArc(plan): ArcEntry | null` — `current === true` entry, else smallest `chaptersAway`, else null.
- [x] 3.6 Unit tests: `arcPlanSchema` accepts a valid 2-arc plan and rejects a missing name / negative `chaptersAway`; `currentArc` picks the `current` entry, falls back to smallest distance, returns null for `[]`.

## 4. Server actions

- [x] 4.1 `apps/web/src/app/stories/[storyId]/world/actions.ts` (still `'use server'`, async-only): `applyGmCanonEditAction(storyId, prevState, formData)` — `requireUser`; read `op`, `key`, `value` (JSON.parse with a fallback to string), `note`; call `applyGmCanonEdit`; `revalidatePath` the world page; typed state. Shared state/type → `world/action-state.ts`.
- [x] 4.2 `setArcPlanAction(storyId, prevState, formData)` — `requireUser`; parse the arc-plan JSON payload from the form; call `setArcPlan`; `revalidatePath`; typed state.

## 5. UI — World tab

- [x] 5.1 New `<CanonFactForm>` (owner/GM only): `op` select (`set`/`remove`), key input, value textarea (hidden/ignored for `remove`), required note input, "Apply canon fact" → `applyGmCanonEditAction`. Client-side JSON-parse the value with a friendly error; send a string when it is not valid JSON. On success the applied edit appears in the existing request history.
- [x] 5.2 New `<ArcPlanEditor>` (owner/GM): ordered arc rows (name, summary, characters comma-separated, `kind` toggle, `chaptersAway` number, a "current" radio across rows), add / remove / move-up-down, "Save arc plan" → `setArcPlanAction` (serialize rows to JSON).
- [x] 5.3 New `<ArcPlanView>` (all members): the arc plan rendered read-only — arc name, `kind` badge, "~N chapters away", summary, character chips; empty-state line when the plan is empty.
- [x] 5.4 `world/page.tsx`: also `getArcPlan`; render `<CanonFactForm>` + `<ArcPlanEditor>` for `isGM`, `<ArcPlanView>` for everyone. Keep `<WorldAdvisorPanel>` unchanged.

## 6. Narrator context

- [x] 6.1 `apps/web/src/lib/engine/context.ts`: `AssembleContextInput` gains `arcDirection?: { name: string; summary: string; characters: string[]; kind: 'downtime' | 'plot'; chaptersAway: number } | null`. In the turn section, when set, render a `## Story Direction (GM-authored)` block with the arc name + kind + `~N chapters away`, the summary, the character list, and an explicit "context, not an instruction — do not force this arc to begin this turn" line. Pure; no branch on chapter format.
- [x] 6.2 `apps/web/src/lib/engine/turns.ts`: `buildTurnContext` computes `arcDirection` = `currentArc(readArcPlan(turn_config))` mapped to that shape (or null) and passes it into `assembleContext`.
- [x] 6.3 `apps/web/src/lib/engine/turn-modes.ts`: in the `campaign` structural tail's open-threads guidance, add a line referencing the Story Direction section when present (no new branch — the tail already gates on `chapterFormat`).
- [x] 6.4 `context.test.ts`: assembled context contains the Story Direction section when `arcDirection` is set and omits it when null.

## 7. Docs & verification

- [x] 7.1 `docs/docs/architecture/context-assembly.md`: add the GM-authored Story Direction section (rendered from the arc plan's current arc, context-only). `docs/docs/architecture/validation-gatekeeping.md`: note the `gm_canon_edit` canon-exception row (a direct GM canon edit, no flag/verdict, its note is the reason). Mention the World tab's GM-direct canon authoring + arc plan somewhere in `schema-system.md` or a World-tab note. `npm run build` in `docs/` clean.
- [x] 7.2 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [ ] 7.3 Manual check on the live local NarutoLarp story: as GM, set a ledger key with a note on the World tab — no model call, it appears in the World request history as an applied edit and on the Rules tab as a `gm_canon_edit` canon exception with the note; save a 2-arc plan and confirm a player view shows it read-only; a debug log (or the baseline page) of the next turn's assembled context contains the Story Direction section for the current arc.
- [x] 7.4 `openspec validate gm-world-authoring` passes; run `openspec archive gm-world-authoring` after merge.
