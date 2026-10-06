## Context

Two independent gaps share one change because both are about the entity edit/creation form's rendering and permissions, not about a new engine capability:

1. `tag_list` and `capability_list` fields render as raw JSON textareas (`field-renderer.tsx`), and there is no way to randomize a value within a universe's declared bounds.
2. There is no way to attach a reference image to an entity — `chapter_images`/`chapter_videos` (`supabase/migrations/20260823000001_chapter_media.sql`) is the only Storage precedent in the codebase, and it is service-role-write-only (the generation worker writes, members only read) — reference images need the opposite: a member uploads directly.

`character-generator` (a separate, already-specced change) covers "describe a character, a model fills the schema fields." This change covers the two things that request does not touch: richer manual editing controls, and randomization.

## Goals / Non-Goals

**Goals:**
- One source of truth for "is this field rollable, and what is its bound" — shared by the UI (whether to show a Roll button) and the server (whether to accept a roll's resulting value as legitimate, and who may submit it).
- Extend `capability_list`/`tag_list` with an optional, universe-authored `rollPool` without adding a new field primitive or teaching the engine what any pool's contents mean.
- Reference images stored and served the same way every other binary asset in this codebase is (Supabase Storage + a row with a `storage_path`), with RLS that lets an authorized member insert directly rather than only a worker.

**Non-Goals:**
- No AI-assisted rolling — a roll is `Math.random()`-uniform over a declared bound, not a model call. Distinct from `character-generator`'s Generate/Regenerate, which stays model-assisted and un-gated by role (any story member with edit rights can Generate; only owner/GM can Roll).
- No new field primitive. `rollPool` is a property on the two list-shaped primitives; `enum`/`number`/`resource` roll from bounds they already declare.
- No image analysis, captioning, or use as model input in this change.

## Decisions

### D1: Roll-bound resolution is one function, and it is what both the UI and the server call
```ts
// schema.ts
export interface RollBound {
  kind: 'enum' | 'number-range' | 'pool';
  // enum/pool: a closed list to pick one (or, for tag_list, several) from.
  values?: readonly string[];
  // number-range: inclusive bounds to pick an integer from.
  min?: number;
  max?: number;
}

export function resolveRollBound(field: Field): RollBound | null
```
- `enum` → `{ kind: 'enum', values: field.values }`.
- `number` → `{ kind: 'number-range', min: field.min ?? 0, max: field.max ?? 100 }` (only when at least one bound is declared — a field with neither `min` nor `max` has nothing to roll within and is not rollable, matching "a bare `capability_list` with no pool is not rollable" from the proposal).
- `resource` → `{ kind: 'number-range', min: 0, max: field.max }` (always rollable — `resource.max` is required by the existing schema).
- `capability_list` / `tag_list` with a declared `rollPool` → `{ kind: 'pool', values: field.rollPool }`.
- Everything else (`string`, `text`, `relationship_map`, `knowledge_set`, `standing_map`, `reference`, or a list field with no `rollPool`) → `null`, not rollable.

**Alternative considered:** resolve the bound separately in the client component and in the server action. Rejected — the whole point of "the server must independently agree a rolled value is legitimate" (D3) is defeated if the two resolutions can drift; one function, imported by both, is the only way to guarantee they can't.

### D2: `rollPool` is authored the same way every other schema field is — no new authoring UI
A universe author sets `rollPool: string[]` on a `capability_list`/`tag_list` field exactly the way they set `values` on an `enum` today — through the existing universe-schema JSON surface. This change does not add a friendlier schema editor; that is separately-scoped work the proposal explicitly excludes.

### D3: Rolling is gated client-side only, by not rendering the control for a non-GM
The roll button computes a value client-side and fills the form input like any other edit — there is no separate "roll" server action and no `rolled: true` marker sent with the submission. `entities.ts` today enforces no entity-level ownership check on a field write at all (any story member may edit any entity's `data`, per D4's correction) — so a value a Roll button would have produced is never more or less privileged than a value a player types directly into the same input today. The only thing rolling could leak that typing doesn't is the *contents of a `rollPool`* to a player who shouldn't see it — closed by simply not rendering the control (and the pool it would draw from) for a non-GM, exactly like every other role-gated UI affordance in this codebase (e.g. the World tab's owner/GM-only sections).

**Alternative considered:** a dedicated `rollFieldAction(storyId, entityId, fieldKey)` server action, gated by `requireRole(['owner', 'gm'])`, that computes the random value server-side and returns it for the client to place in the (still-unsaved) form. Rejected for v1: the actual risk it closes — a non-GM learning a pool's contents, or submitting a value indistinguishable from a roll's output — is not meaningfully worse than the pre-existing, out-of-scope gap that any member can already write any value to any entity's fields (see D4). Revisit alongside a broader entity-edit permission tightening, not in isolation here.

### D4: Reference images: a new `entity_reference_images` table, member-insertable, mirroring `chapter_images`' shape otherwise
```sql
create table entity_reference_images (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references entities(id) on delete cascade,
  story_id uuid not null references stories(id) on delete cascade, -- denormalized, same precedent as chapter_images
  storage_path text not null,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
```
RLS: `select` and `insert` via `is_story_member(story_id)` — matching the actual permission entity field edits already have today. **Correction from an earlier draft of this design:** `updateEntityField` and its server action currently enforce *no* entity-level ownership check at all — any story member may edit any entity's `data`, claimed or not (confirmed by reading `entities.ts` and `edit-field-form.tsx`; there is no `controlledBy`/role check on the write path today, only story membership). Gating reference-image upload on "the controlling player, or owner/GM" would have been a stricter rule than the app enforces anywhere else for entity edits, invented for this feature alone. Upload therefore uses the same membership-only gate real entity edits use today; `delete` is the one place this change adds a real restriction (uploader or owner/GM), because delete has no existing precedent to match and a slightly stricter default there costs nothing.

Tightening entity-field edits generally (controlling-player-or-GM-only) is real, valuable, and completely out of scope here — it is a permissions change to an existing capability with its own spec and its own blast radius, not a reference-image concern.

Storage bucket `entity-reference-images`, private, path convention `story_id/entity_id/<uuid>.<ext>`, mirroring `chapter-images`' policy shape (`is_story_member(((storage.foldername(name))[1])::uuid)`).

**Alternative considered:** reuse the `chapter-images` bucket with a different path prefix. Rejected — a chapter image and a reference image have different lifecycles and cleanup rules (a reference image should survive chapter deletion; nothing today deletes `chapter-images` objects when their chapter is deleted, and adding a differently-shaped exception into that cleanup path is worse than a second bucket).

## Risks / Trade-offs

- **[Risk] D3's "gating is client-side only" means a network-savvy player can submit any value a field's schema would accept, roll-derived or not.** → Mitigation: this is not a new risk (see D3) — it is the status quo for every field on an entity a player controls. Called out explicitly rather than silently accepted, so a future change that needs a stronger guarantee (server-computed, audited rolls) can find this reasoning and the rejected alternative in one place.
- **[Risk] `rollPool` drift** — a universe schema's `rollPool` for a `capability_list` could list names that don't correspond to anything meaningful in that universe's canon, since nothing validates a pool entry against canon text. → Mitigation: out of scope; the same is already true of `enum.values` today, and universe-schema authoring correctness is that capability's own concern, not this change's.
- **[Trade-off] A separate bucket/table for reference images** costs one more migration and one more RLS surface to review, versus folding into an existing table. Accepted per D4 — lifecycle mismatch with `chapter_images` makes sharing worse than a second, small table.

## Migration Plan

One migration: `entity_reference_images` table + RLS policies + `entity-reference-images` storage bucket + its `storage.objects` policies. No changes to existing tables. Rollback: drop the table, drop the bucket (Supabase Storage buckets can be dropped independently of the migration that created them if a rollback is needed before any files are uploaded; once files exist, treat this the same as any other Storage rollback — out of scope for a schema-only rollback story).

## Open Questions

- Whether a rolled value should still pass through the field's ordinary write-time schema validation (`buildEntityDataValidator`) before save. Answer: yes, unconditionally — rolling only ever produces a value from within the field's own declared bound, so it always passes the same validator every other write already goes through; no special-case is needed or added.
