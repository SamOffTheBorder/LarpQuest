## Why

`character-generator` (apply-ready, not yet built) turns "describe a character" into filled schema fields — a real improvement, but it leaves three creation-time needs unmet: quick-pick controls for common physical/personality traits instead of typing prose into a text box, a way to attach a reference image to a character, and a mechanical way to *randomly* assign a value within a universe's declared bounds — a "roll" — restricted to the GM, since rolling is an authorial act a player should not perform on their own character. None of these need a new engine primitive; they need richer rendering of the schema primitives that already exist (`enum`, `tag_list`, `capability_list`, `number`, `resource`) and one new authorization rule.

## What Changes

- **Tag-chip rendering for `tag_list` and multi-select rendering for enum-backed presets.** `tag_list` currently renders as a raw JSON textarea (entity-schema spec's own documented shortcut, "better scoped as its own follow-up"). It gets a real add/remove chip UI. This is what "personality trait tags" and "easy buttons for hair/ethnicity/gender/age" resolve to concretely: a universe declares a `tag_list` (personality traits) or an `enum` (a fixed hair-color, ethnicity, or gender picklist) in its schema, and the form renders a pick-list instead of free text either way — no new field primitive, no new engine concept, purely richer rendering of what `schema.ts` already defines. Age is the same pattern one level down: a universe declares it as an `enum` (age brackets, e.g. "child"/"teen"/"adult"/"elder") or as a `number`/`resource` field with a `min`/`max`, and this change's number-field affordances (bounded roll, and — same as any other field — ordinary bounded input) apply to it exactly as they would to any other numeric field.

- **An optional `rollPool` on schema fields that support rolling.** `enum` already has a bounded set (`values`) — no schema change needed for it. `number` and `resource` roll uniformly within their existing `min`/`max` bounds — no schema change needed either. `tag_list` and `capability_list` gain an optional `rollPool: string[]` a universe may declare, so "roll a personality trait" or "roll an ability" has something bounded to draw from; a field with no `rollPool` and no natural bound (a bare `capability_list` with no pool) is simply not rollable, and the UI does not offer a roll control for it. This is additive to the existing field schema — a universe schema without any `rollPool` behaves exactly as it does today.

- **A "Roll" control per rollable field, visible only to the story's owner or GM.** Rolling picks uniformly at random from the field's bound (its `values`, its numeric range, or its declared `rollPool`) and fills the input — mechanical and free, no model call. A player member does not see the control at all; a non-GM submission that includes a roll marker is rejected the same way any unauthorized write is.

- **Reference image upload on a character entity.** Any story member can attach one or more reference images to an entity, stored the same way chapter illustrations already are (Supabase Storage, a `storage_path`, an owning row) rather than inventing new storage. Upload permission matches the story's existing entity-field-edit permission exactly (story membership — there is no claimed-entity ownership check on field edits today; see design.md D4), with delete additionally restricted to the uploader or owner/GM. Images are for reference only — nothing reads them as model input in this change; a later change can wire them into `illustrator` prompts.

- **Preset quick-fill for the common physical-trait fields, without inventing engine vocabulary.** Rather than the engine knowing what "height," "ethnicity," "gender," or "age" mean, a universe's schema is documented and, where useful, seeded (at universe-authoring time, not engine runtime) to declare these as `enum` fields (e.g. a closed gender or age-bracket list) or `number`/`resource` fields (e.g. age-in-years with a `min`/`max`) with sensible preset values or bounds. The `character-generator`'s generation prompt already fills any field the schema declares; this change's job is only the rendering (tag-chip / multi-select / roll control) and, for universes with no such fields yet, no behavior at all — an unpinned or thin schema simply has fewer quick-pick fields, exactly like today.

## Non-goals

- No new field primitive. `rollPool` is an optional property on the two existing primitives that need one; every other primitive rolls from its own existing bounds.
- No AI-assisted rolling. A roll is a uniform-random pick from a declared bound — no model call, no cost, no `usage_log` row. (An AI-assisted "propose a value in canon" affordance already exists as `character-generator`'s Generate/Regenerate; this is a deliberately different, mechanical action.)
- No reference-image analysis or generation. Upload and display only. Feeding a reference image into `illustrator` or a vision-capable `character` role call is out of scope here.
- No change to who can create or edit an entity in general — only the new roll control is GM-gated; ordinary field edits keep today's permission (any story member, or the controlling player for a claimed entity).
- No universe-authoring UI for declaring `rollPool` values in this change — a universe author sets it the same way they set any other schema field today (the universe-review JSON editing surface); a friendlier universe-schema editor is separate scope.

## Capabilities

### New Capabilities
- `entity-image-references`: uploading, storing, listing, and displaying reference images attached to an entity, via Supabase Storage.

### Modified Capabilities
- `entity-schema`: field schemas for `capability_list` and `tag_list` gain an optional `rollPool`; the dynamic form renderer gains tag-chip rendering for `tag_list` and a GM-only roll control for any field with a declared or inherent bound.
- `member-roles`: a new role-gated action — rolling a field value — restricted to the story's owner or GM, distinct from and in addition to the existing ordinary entity-edit permission.

## Impact

- **Code:**
  - `apps/web/src/lib/engine/schema.ts` — `capabilityListField`/`tagListField` gain optional `rollPool: z.array(z.string().min(1)).optional()`; a new small helper resolves a field's roll bound (`values` for enum, `min`/`max` for number/resource, `rollPool` for the two list types, `undefined`/not-rollable otherwise) so the UI and any server-side check share one source of truth.
  - `apps/web/src/app/stories/[storyId]/entities/entity-fields/field-renderer.tsx` — `tag_list` renders as an add/remove chip list instead of a JSON textarea; a roll button appears next to any field with a resolvable bound, gated by a `canRoll` prop threaded down from the page (computed once via `holdsRole`/`requireRole`, not re-derived per field).
  - `apps/web/src/app/stories/[storyId]/entities/entity-fields/edit-schema-entity-form.tsx` / `new-schema-entity-form.tsx` — thread the GM/owner check through to `EntityFieldRenderer`.
  - New: an `entity_reference_images` table (id, entity_id, story_id, storage_path, uploaded_by, created_at) with RLS gated through `story_members`, mirroring `chapter_images`' shape; a Supabase Storage bucket for the files.
  - New: `apps/web/src/lib/engine/entity-images.ts` (`server-only`) — upload/list/delete, membership-checked.
  - New: a small reference-image gallery/uploader component on the entity edit page.
  - `apps/web/src/lib/engine/membership.ts` — no new function needed; `holdsRole`/`requireRole` (already added for the scheduled-beats work) cover "is this user owner or GM."
- **Migration:** one new table + RLS policies + one storage bucket. No change to existing tables.
- **Ordering:** independent of `character-generator` (that change fills fields via a model; this change is about how fields render and who may randomize them) — either can land first, but the roll control and tag-chip rendering are more valuable once `character-generator`'s form-population also exists, since a GM will often generate first and roll/adjust specific fields after.
- **Docs:** `docs/docs/architecture/schema-system.md` gains the `rollPool` field, tag-chip rendering, and the GM-only roll rule; a new section documents reference images.
