## Context

**World tab / advisor.** `world-advisor.ts` + `world_advisor_requests` + the `apply_world_advisor_edit(p_request_id, p_user_id)` RPC (migration `20260906000002`). The RPC: locks the request + story rows, re-checks owner/GM in `story_members`, applies the request's `proposed_patch` (top-level `set`/`remove`) to `stories.world_ledger`, snapshots `before_ledger`/`after_ledger`, marks the request `applied`. `world_advisor_requests` already has `requester_id`, `question`, `proposed_patch`, `status`, `applied_by`, `before_ledger`, `after_ledger`. The panel (`world-advisor-panel.tsx`) shows an ask form + a `RequestCard` list; a `RequestCard` with a patch and `isGM` shows "Apply to world ledger".

**Canon exceptions.** `canon_exceptions` (`rule_id`, nullable `entity_id`/`capability_id`, `exception_note`, `created_by`, `created_at`). `listCanonExceptions(storyId, userId)` reads them (member-gated); the Rules tab renders them. `insertCanonException` in `canon-exceptions.ts` is owner/GM-gated and requires a non-empty note.

**turn_config.** Opaque jsonb. `setChapterFormat` / `setTalkativeness` / `setPacing` in `mode-switching.ts` are the established pattern: `requireRole(['owner','gm'])`, read `turn_config`, spread one key in, write back. `buildTurnContext` reads keys via `readActiveMode` / `readPacing` / `readTalkativeness` (optional-key accessors). `assembleContext` renders sections from plain data.

Constraints: no model call in either new path; new persisted state gates through `story_members`; no engine branch on genre/universe/media type — the direction section renders from plain plan data, gated only on "a plan exists".

## Goals / Non-Goals

**Goals:**
- A GM writes a canon fact (ledger key + value + note) and it's live immediately, no AI, recorded in both audit views (World history + Rules canon-exceptions).
- A GM writes a story-trajectory arc plan; members read it; the current/next arc feeds the narrator so it knows the direction.
- Reuse the advisor's ledger-apply plumbing rather than a parallel one.
- Zero migration for the arc plan; one RPC change (or sibling RPC) for the direct edit.

**Non-Goals:**
- AI-generated arc plans; automatic arc advancement or chapter-count decrement.
- Any change to the advisor's AI-ask flow, schema, or approve step.
- Entity-id linkage for arc characters (free-text names).
- New world-ledger value validation beyond what the advisor's approved patch already does.

## Decisions

### D1. A sibling RPC `apply_gm_canon_edit`, not an overload of `apply_world_advisor_edit`

New `apply_gm_canon_edit(p_story_id uuid, p_user_id uuid, p_operations jsonb, p_note text)` — `security definer`, `execute` granted only to `service_role`, in the same migration style. In one transaction it:

1. Checks `p_note` is non-empty (trim) — else `raise exception`.
2. Re-checks `p_user_id` is `owner`/`gm` in `story_members` for `p_story_id` — else `raise exception` (the app also `requireRole`s first; this is the authoritative check, mirroring `apply_world_advisor_edit`).
3. Validates `p_operations`: a jsonb array, 1–10 elements, each `{op: 'set'|'remove', key: non-empty}`, `set` has a `value`, keys unique — the same shape the advisor patch is held to (reuse the loop body from `apply_world_advisor_edit`, or a shared `_apply_ledger_operations(ledger jsonb, ops jsonb) returns jsonb` helper).
4. `SELECT world_ledger ... FOR UPDATE`; `previous := ledger`; apply the operations.
5. `UPDATE stories SET world_ledger = ...`.
6. `INSERT INTO world_advisor_requests (story_id, requester_id, question, answer, grounding, proposed_patch, status, applied_by, before_ledger, after_ledger, applied_at)` with `question = p_note`, `answer = 'Direct GM canon edit.'`, `grounding = 'grounded'`, `proposed_patch = p_operations`, `status = 'applied'`, `applied_by = p_user_id`, the snapshots, `applied_at = now()`.
7. `INSERT INTO canon_exceptions (story_id, rule_id, entity_id, capability_id, exception_note, created_by)` with `rule_id = 'gm_canon_edit'`, nulls for scope, `exception_note = p_note`.
8. `RETURN` the new request row's id + before/after ledger.

*Alternative considered:* create an `answered` `world_advisor_requests` row from the app, then call the existing `apply_world_advisor_edit`. Rejected — two round-trips, a transient `answered` GM row that isn't really "pending approval", and no place in the existing RPC to write the `canon_exceptions` mirror. One purpose-built RPC is atomic and clearer.

*Alternative considered:* extract `_apply_ledger_operations` and have both RPCs call it. Do this if the validation/apply loop is non-trivial to duplicate (it is ~15 lines) — tasks may choose either; the spec doesn't care.

### D2. `world-authoring.ts` (new engine module) wraps the RPC and the arc plan

- `applyGmCanonEdit(storyId, userId, operations, note)`: `requireRole(['owner','gm'])`; parse `operations` through an array of `worldLedgerOperationSchema` (reuse from `world-advisor-schema.ts`) + a `.max(10)` + dedupe check; parse `note` (non-empty, ≤ 500 chars); call `apply_gm_canon_edit`; return the resulting `WorldAdvisorRequest` (mapped via the existing `toRequest`, so the World history renders it identically to an approved advisor edit).
- `arcPlanSchema` (Zod): `z.array(z.object({ name: z.string().trim().min(1).max(120), summary: z.string().trim().min(1).max(2000), characters: z.array(z.string().trim().min(1)).max(30), kind: z.enum(['downtime','plot']), chaptersAway: z.number().int().min(0).max(999), current: z.boolean().optional() })).max(20)`.
- `getArcPlan(storyId, userId)`: `assertMember`; read `turn_config.arc_plan`, `arcPlanSchema.safeParse` → `[]` on failure/absent. Never throws.
- `setArcPlan(storyId, userId, plan)`: `requireRole(['owner','gm'])`; `arcPlanSchema.parse`; merge into `turn_config` (the `setChapterFormat` pattern); no model call.
- `readArcPlan(turnConfig): ArcPlan` — the opaque-jsonb accessor for `buildTurnContext`, alongside `readPacing` etc.
- `currentArc(plan): ArcEntry | null` — the entry with `current === true`, else the one with the smallest `chaptersAway`, else null.

### D3. UI: two owner/GM sections on the World tab, both read-only for players

`world/page.tsx` also loads `getArcPlan`. `world-advisor-panel.tsx` stays; two new sibling components:

- **`<CanonFactForm>`** (owner/GM only): op select (`set`/`remove`), key input, value textarea (JSON — parsed client-side to a friendly error, or sent as a string if not valid JSON, matching how the advisor's `value` is `z.unknown()`), a required note input, "Apply canon fact" button → `applyGmCanonEditAction`. On success it revalidates and the applied edit shows in the request history below.
- **`<ArcPlanEditor>`** (owner/GM): an ordered list of arc rows (name, summary, characters as comma-separated, kind toggle, `chaptersAway` number, a "current" radio across rows), add/remove/reorder, "Save arc plan" → `setArcPlanAction`. **`<ArcPlanView>`** (all members): the same data rendered read-only — arc name, kind badge, "~N chapters away", summary, character chips.

`page.tsx` passes `isGM`; the editor components render their read-only variant when `!isGM`.

### D4. `assembleContext` renders the story-direction section

`AssembleContextInput` gains `arcDirection?: { name; summary; characters: string[]; kind: 'downtime'|'plot'; chaptersAway: number } | null`. `buildTurnContext` computes it as `currentArc(readArcPlan(turn_config))` mapped to that shape (or null). In `assembleContext`, in the turn section, when `arcDirection` is set, render:

```
## Story Direction (GM-authored)
Current/next arc: <name>  (<kind>, ~<chaptersAway> chapters away)
<summary>
Characters involved: <characters joined by ", ">

This is where the GM intends the story to head. It is context, not an
instruction — do not force this arc to begin this turn; follow the players'
actions and the rulings above.
```

Pure, one `untrustedSections` block (the summary is GM-authored but treated as untrusted-at-one-remove like tone directives). No branch on chapter format — the section renders whenever `arcDirection` is non-null; the `campaign` tail in `turn-modes.ts` simply mentions "see the Story Direction section" in its open-threads guidance.

### D5. Failure behavior

| Path | Behavior |
|---|---|
| `applyGmCanonEdit` by a non-owner/GM | `requireRole` throws (app), and `apply_gm_canon_edit` re-checks and `raise exception` — no ledger, request, or canon-exception row |
| Empty note | rejected in the engine (Zod) and in the RPC — no state |
| Invalid operations (dup key, >10, empty key, bad op) | rejected in the engine and the RPC — no state |
| `apply_gm_canon_edit` DB error | transaction rolls back — nothing partial; typed error to the GM |
| `setArcPlan` by a non-owner/GM | `requireRole` throws — stored plan unchanged |
| Malformed arc plan (missing name/summary, negative `chaptersAway`) | `arcPlanSchema.parse` throws — stored plan unchanged |
| `getArcPlan` on malformed `turn_config.arc_plan` | `safeParse` → `[]`; World tab shows empty state; turn generation unaffected |
| `readArcPlan` in `buildTurnContext` on malformed data | `[]` → `currentArc` null → no direction section |

No model call in any new path → no timeout / invalid-output / retry semantics. New persisted state: the `canon_exceptions` row (existing RLS, member-read / service-write) and the `turn_config.arc_plan` key (rides `stories` RLS; owner/GM write enforced in `setArcPlan`).

## Risks / Trade-offs

- **[A GM canon edit can write any JSON value under any key, including one the narrator misreads]** → Same latitude the advisor's approved patch already has. The note + the World history + the Rules-tab canon-exception entry make every edit visible and attributable. A malformed ledger is a GM footgun, not a security issue.
- **[The arc plan's "~N chapters away" goes stale — nothing decrements it]** → Explicit Non-goal. It is a GM's planning estimate; the GM edits it as the story moves. The narrator is told it is approximate.
- **[Two audit trails for a canon edit (World history + canon-exceptions) can drift]** → They are written in one transaction by `apply_gm_canon_edit`; they cannot partially apply. They show the same event from two angles (ledger diff vs. "GM changed canon"), which is the intent.
- **[`turn_config` accumulates keys: `active_mode`, `pacing`, `talkativeness`, `chapter_format`, media flags, now `arc_plan`]** → It is the established home for per-story generation config; one more key is consistent. If it grows unwieldy a dedicated `story_settings` table is a future refactor, not this change.
- **[Arc characters are free text, so a typo'd name means nothing to the narrator]** → Accepted per Non-goals; a GM plans in names and may reference not-yet-created characters. The narrator gets the names as written, same as any prose reference.

## Migration Plan

1. New migration `20260907000001_gm_canon_edit.sql`: `CREATE FUNCTION apply_gm_canon_edit(p_story_id uuid, p_user_id uuid, p_operations jsonb, p_note text) RETURNS TABLE(request_id uuid, before_ledger jsonb, after_ledger jsonb)`, `security definer`, `search_path = public, pg_temp`; `REVOKE ALL ... FROM public, anon, authenticated`; `GRANT EXECUTE ... TO service_role`. Optionally a `_apply_ledger_operations(jsonb, jsonb) RETURNS jsonb` helper shared with a `CREATE OR REPLACE` of `apply_world_advisor_edit`. No table or column change.
2. `database.types.ts`: add the `apply_gm_canon_edit` RPC signature.
3. New `apps/web/src/lib/engine/world-authoring.ts`: `applyGmCanonEdit`, `arcPlanSchema` + `ArcPlan`/`ArcEntry` types, `getArcPlan`, `setArcPlan`, `readArcPlan`, `currentArc`.
4. `world/actions.ts` (still `'use server'`, only async fns): `applyGmCanonEditAction`, `setArcPlanAction`. Any shared state/type → `world/action-state.ts` (already the split home).
5. `world/page.tsx` + panel components: `<CanonFactForm>`, `<ArcPlanEditor>` / `<ArcPlanView>`.
6. `context.ts` + `turns.ts`: `arcDirection` input + `buildTurnContext` wiring; `assembleContext` renders the section.
7. `turn-modes.ts`: the `campaign` tail's open-threads guidance references the Story Direction section when present.
8. Docs: `context-assembly.md` (the direction section), `validation-gatekeeping.md` (the `gm_canon_edit` exception), a World-tab note.
9. **Rollback:** drop the RPC; revert the engine/UI/context additions. `turn_config.arc_plan` on any story becomes an ignored key. `canon_exceptions` `gm_canon_edit` rows and the `applied` `world_advisor_requests` rows they produced are valid historical records — harmless if the feature is reverted.
10. Verify: `apps/web` `npm test` / `typecheck` / `build`; docs build; on the live NarutoLarp story — a GM sets a ledger key with a note (no model call), it appears in the World history and on the Rules tab as `gm_canon_edit`; a GM saves a 2-arc plan, a player sees it read-only, and a debug log of the next turn's assembled context contains the Story Direction section for the current arc.

## Open Questions

- **Should the arc plan's "current" arc auto-advance when a chapter that matches it publishes?** Out of scope (Non-goal); a heuristic here is a separate feature. For now the GM flips the `current` flag.
- **A dedicated `story_settings` table** to unclutter `turn_config` — a broader refactor; noted, not part of this.
