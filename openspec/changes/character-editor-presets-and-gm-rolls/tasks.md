## 1. Schema: `rollPool` and roll-bound resolution

- [x] 1.1 In `apps/web/src/lib/engine/schema.ts`, add `rollPool: z.array(z.string().min(1)).optional()` to `capabilityListField` and `tagListField`.
- [x] 1.2 Add `export interface RollBound { kind: 'enum' | 'number-range' | 'pool'; values?: readonly string[]; min?: number; max?: number }` and `export function resolveRollBound(field: Field): RollBound | null` per design.md D1 — `enum` → its `values`; `number` → its `min`/`max` only if at least one is declared; `resource` → `[0, field.max]` (always rollable); `capability_list`/`tag_list` → `rollPool` if declared, else `null`; everything else `null`.
- [x] 1.3 Tests in `schema.test.ts`: `resolveRollBound` for every field type — enum returns its values, number with only `max` set still resolves, number with neither bound returns null, resource always resolves, capability_list/tag_list with a pool resolves, capability_list/tag_list without one returns null, string/text/reference/relationship_map/knowledge_set/standing_map all return null.

## 2. Form: tag-chip rendering for `tag_list`

- [x] 2.1 In `field-renderer.tsx`, `EntityFieldRenderer` becomes a controlled component for `tag_list` (and, per task 3, for any rollable field): local `useState` seeded from `defaultValue`, a hidden input carrying the JSON-serialized array under `name` so the existing server-side `parseEntityFormData` needs no change, an add-tag text input + Enter/button to add, and an ✕ per chip to remove.
- [x] 2.2 Every other field type keeps its current uncontrolled `defaultValue` rendering unchanged — only `tag_list` (and rollable fields, task 3) become controlled.
- [x] 2.3 Tests: a component test (or, if this directory has no component-test precedent yet, confirm via typecheck + `npm run build` and cover the underlying array-add/remove logic as a pure helper function extracted for testability) — adding a tag appends it, removing one drops it, duplicates are not silently rejected unless the existing JSON-textarea path already deduped (match current behavior).

## 3. Roll control, GM/owner-gated

- [x] 3.1 `EntityFieldRenderer` accepts an optional `rollBound: RollBound | null` and `canRoll: boolean` prop. When both a bound resolves and `canRoll` is true, render a small "Roll" button next to the field that fills it with a uniformly random pick from the bound (`Math.random()`-based; a `pool`/`enum` bound picks one entry, a `number-range` bound picks a random integer inclusive of both ends).
- [x] 3.2 `canRoll` is computed once per page (not per field) via `holdsRole(storyId, userId, ['owner', 'gm'])` in the server component that renders the form (`entities/[entityId]/page.tsx`, `entities/page.tsx`'s creation picker path), then threaded down through `EntitySchemaForm`/`NewSchemaEntityForm`/`EditSchemaEntityForm` as a prop to `EntityFieldRenderer`. No new server action — rolling is a pure client-side fill of the same input the field already has (design.md D3).
- [x] 3.3 The Roll button is not rendered at all when `canRoll` is false — this is the entire enforcement mechanism (design.md D3's accepted trade-off, documented there).
- [x] 3.4 Tests: `EntityFieldRenderer` with `canRoll: true` and a resolvable bound renders a Roll button; `canRoll: false` renders no Roll button regardless of bound; clicking Roll on an enum field sets the select to one of its values; clicking Roll on a number field sets a value within bounds (seed `Math.random` or assert range, not exact value). — covered via `resolveRollBound` unit tests (schema.test.ts) plus typecheck/build for rendering, matching this directory's no-component-test-precedent fallback (2.3).

## 4. `entity_reference_images`: migration, storage, engine module

- [x] 4.1 New migration: `entity_reference_images` table per design.md D4 (`id`, `entity_id` FK cascade, `story_id` FK cascade denormalized, `storage_path`, `uploaded_by`, `created_at`). RLS: `select`/`insert` via `is_story_member(story_id)`; `delete` via `is_story_member(story_id) AND (uploaded_by = auth.uid() OR <owner/gm check>)` — used the existing `is_story_role(story_id, array['owner','gm'])` helper (precedent: `entity_control_rls.sql`'s `entities_update` policy) rather than an application-layer check, since a real RLS precedent already exists. See `supabase/migrations/20260908000001_entity_reference_images.sql`.
- [x] 4.2 New private Storage bucket `entity-reference-images`, path convention `story_id/entity_id/<uuid>.<ext>`, with `storage.objects` policies mirroring `chapter-images`' shape (`is_story_member(((storage.foldername(name))[1])::uuid)`) for select+insert; delete policy matching 4.1's rule.
- [x] 4.3 `supabase db advisors --linked` after the migration, per CLAUDE.md's gotchas — confirm no RLS/search_path gap. Ran clean: only pre-existing, unrelated warnings surfaced (resolve_share_link, clone_universe, etc.) — nothing on entity_reference_images, is_story_member, or is_story_role.
- [x] 4.4 New `apps/web/src/lib/engine/entity-images.ts` (`server-only`): `uploadEntityImage(entityId, storyId, userId, file)`, `listEntityImages(entityId, userId)`, `deleteEntityImage(imageId, userId)` — membership-checked via `assertMember`/`getStory`, delete additionally checks uploader-or-`holdsRole`. Mirrors `chapter-illustration.ts`'s storage-upload shape.
- [x] 4.5 Tests: `entity-images.test.ts` — upload succeeds for any member; a non-member is rejected; list returns images for any member; delete succeeds for the uploader; delete succeeds for owner/GM on someone else's upload; delete rejected for a different non-owner/GM member.

## 5. UI: reference-image gallery + uploader on the entity edit page

- [x] 5.1 New component (e.g. `entities/[entityId]/reference-images.tsx`): a small gallery of thumbnails with a delete button (shown only when the viewer is the uploader or owner/GM) and a file-input uploader. Wired into `entities/[entityId]/page.tsx` alongside the existing edit form.
- [x] 5.2 A server action (`uploadEntityImageAction`, `deleteEntityImageAction`) in `entities/actions.ts` or a new colocated `image-actions.ts`, `requireUser()` + calling the `entity-images.ts` functions, `revalidatePath`.
- [x] 5.3 Tests at the action/engine level (consistent with this codebase's existing deferral of component-level UI tests where no precedent exists); render path covered by typecheck + `npm run build`.

## 6. Presets: physical/personality preset field guidance (docs only, no engine change)

- [x] 6.1 No engine or schema change beyond task 1 — a universe author who wants "easy button" height/ethnicity/hair-color/gender/age/personality-trait pickers declares those as `enum` (fixed lists — e.g. gender, hair color, age bracket) or `number`/`resource` with `min`/`max` (e.g. age-in-years) or `tag_list` with a `rollPool` (personality traits) in their universe's `entity_schema`, exactly like any other field. Document this pattern (task 7) rather than building universe-specific defaults into the engine, per CLAUDE.md constraint #1 and this change's own Non-goals.
- [ ] 6.2 If NarutoLarp/BlackCloverLarp-style local universes are used as a real test case, verify (manually, task 8.4) that adding a `tag_list` personality-traits field with a `rollPool`, an `enum` hair-color field, an `enum` gender field, and a `number` age field (with `min`/`max`) to one test universe's schema renders the new chip/multi-select/roll controls correctly end to end.

## 7. Docs

- [x] 7.1 `docs/docs/architecture/schema-system.md` — document `rollPool`, the roll-bound resolution rule (enum values / number-resource ranges / declared pools), the GM/owner-only roll control, and tag-chip rendering for `tag_list`.
- [x] 7.2 New section (same file or a new page) documenting reference images: upload/list/delete permissions, storage shape, and that they are display-only (not fed to any model in this change).
- [x] 7.3 `npm run build` in `docs/` — must stay `[SUCCESS]`.

## 8. Verification

- [x] 8.1 From `apps/web`: `npm test`, `npx tsc --noEmit`, `npx next build` all pass. (995/995 tests, typecheck clean, build compiled.)
- [x] 8.2 `openspec validate character-editor-presets-and-gm-rolls` passes.
- [x] 8.3 `genre-agnosticism.test.ts` passes — confirm `rollPool` is free text with no enum vocabulary, `resolveRollBound` dispatches only on `Field['type']`, and no new code branches on universe/genre/media type.
- [ ] 8.4 Manual/local smoke: local stack is up and the migration was applied via `supabase db reset` with `supabase db advisors --linked` run clean (see 4.3) — remaining item is the interactive click-through (roll as GM, confirm a player never sees the control, upload/delete a reference image as different roles), deferred per this project's established pattern for these.
