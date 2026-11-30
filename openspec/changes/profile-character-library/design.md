## Context

- `entityTypeSchema` has only `label` and `fields`. Nothing marks a type as character-like, and the engine defines no universal character fields.
- Universe versions are immutable and stories pin a version. `upgradeStoryUniverseVersion` is owner-initiated and never implicit. `publishSchemaEdit` mints versions through `publish_universe_version` or `save_universe_version`.
- The schema-derivation prompt already tells the model that every `character` type must include a `backstory` text field. `description` and `notes` are the keys the character generator uses.
- `createEntity` runs `assertMember`, validates against the pinned schema, then calls `create_entity_with_history`. It checks membership only, so a spectator can reach it today (a pre-existing gap this change does not fix).
- `entity_reference_images` (change `character-editor-presets-and-gm-rolls`, D4) holds image rows in the private `entity-reference-images` bucket, RLS by `is_story_member`. It has no visibility column, so every image row is readable by every story member.
- The vault importer's `buildVaultUniverseInput` still defaults to `buildNarutoLarpEntitySchema()` (chakra, jutsu, `gated_capability_ladder`), but the CLI guard in `parseVaultUniverseArgs` refuses a real run without `--schema-from-universe`, so the default is reachable only from code.
- A configured campaign importer already exists (`importConfiguredCampaign`, selected by `selectCampaignImporter`). A curated campaign import config carries a `universe` object (`entitySchema`, `progressionModel`, `progressionConfig`, `resolutionModel`, `resolutionConfig`), validated by `loadCampaignImportConfig` in `lib/import/campaign-import-config.ts` against the progression and resolution registries.
- Players do not self-claim entities in code: `assignEntity` in `lib/engine/entity-claims.ts` requires role `owner` or `gm` and throws `InsufficientRoleError` otherwise (`entity-claims.ts:83`).

## Goals / Non-Goals

Goals: universal base character fields in every universe, universe-specific fields from a curated config or a reviewed derivation, no Naruto leakage into new universes, a private per-user library, and snapshot copies in both directions. Non-goals are in `proposal.md`.

## Decisions

### D1. Base fields (engine constant)

`apps/web/src/lib/engine/base-fields.ts` exports `BASE_CHARACTER_FIELDS`, a record of existing primitives only, all `text`, all optional:

`description` (a key the character generator also uses), `appearance`, `personality`, `attitudes`, `ambitions`, `backstory` (the key the derivation prompt already requires), `notes`.

The name is `entities.name`. Reference images are image rows. No base field is universe-specific. A chakra-like field can never enter the constant, because the constant is shared by every universe. The same definitions feed a Zod validator (via `buildEntityDataValidator`) for library rows, so the library and the story agree on what a base field is.

`base-fields.ts` owns the `description` and `notes` key constants and `character-generator` imports them (its task 4.1) instead of defining its own. Where an entity type's field list has the key, the schema form alone renders and submits it and the generate panel shows no second textarea for it; where the type lacks it (the unpinned, no-schema path), the generator's reserved-key route carries it. This is one rule, never both, and it names no genre or universe (character-generator tasks 6.4 and 6.5).

### D2. Character-like detection (data, not a branch)

Add `character_like: z.boolean().optional()` to `entityTypeSchema`. It is a schema property, so detection is `type.character_like === true`.

- Derived schemas set it on character and NPC types. The derivation prompt is told to set it.
- Legacy stored schemas have no flag anywhere. For those, and only while no type in the schema carries a flag, the engine uses a fixed constant lookup `LEGACY_CHARACTER_TYPE_KEYS = ['character', 'npc']`. This is a data table consulted by key, the same dispatch-table style the project uses elsewhere, not a genre or universe condition.
- Once any type in a schema carries the flag, only flags are used. The lookup never overrides an explicit flag.
- The schema editor owns the transition (D3a): when the first flag is added to a schema, the editor writes `character_like: true` on every type the legacy lookup currently matches, so flagging `hero` does not silently strip base fields from an existing `character` type.

Rejected: matching a type by label or by presence of a `backstory` field (fragile), and a new migration to rewrite stored schemas (versions are immutable).

### D3. How existing universes get base fields: read-time merge (a)

Chosen: (a), a pure idempotent `withBaseFields(schema)` applied inside `toUniverseVersion` (`lib/engine/universes.ts`), the single choke point behind `getUniverseVersion`, `getLatestUniverseVersion` and the returns of `createUniverse` and `publishUniverseVersion`. An exported `parseEntitySchemaWithBase` wraps parse plus merge for any caller that holds a raw column value. The merge is also applied on the write side, inside `createUniverse` and `publishUniverseVersion`, which covers these callers (the schema editor is a separate write-side caller, handled in D3a): `campaign-importer-configured.ts`, `research/publish.ts`, `vault-universe-import.ts` and `campaign-importer.ts`. The configured importer also merges before it validates entity data against the config schema. The merge is idempotent, so applying it on both sides is safe.

Reasons:
- Universe versions and `entity_history` are append-only. (a) rewrites nothing.
- Stories never upgrade implicitly. (b) would mint a version for every universe and force each owner to run an upgrade, or leave stories split, for a change that adds only optional text fields.
- (a) is idempotent and needs no data migration, so it also covers universes created before this change and in-flight research drafts.
- A GM who wants a stored copy can still publish a version through the schema editor. Newly produced schemas are stored already merged, so the two paths agree.

Rejected: (b) and (c), for the cost above.

**Deliberate exception to build plan section 2.4.** `STORYFORGE_BUILD_PLAN.md` (section 2.4) pins versions so that canon edits never retroactively affect a story. The read-time merge does change the effective schema of every pinned version. The change is additive, adds optional text only, and the stored field wins on a clash, so no stored data becomes invalid. But stories already in progress will now show these fields to the extractor and the generator, which may fill them. This is accepted as a deliberate exception.

**Every reader sees the merge.** The tradeoff accepted: stored schemas of old versions do not literally list the base fields, so any code that reads a raw `entity_schema` column must go through the merge. Two production reads bypass the loader today and both move to a new loader in `universes.ts` built on `toUniverseVersion` (`parseEntitySchemaWithBase` is not used at those two sites): `loadUniverseContext` in `lib/engine/turns.ts` (generation, extraction and validator context) and the schema parse in `lib/engine/dice.ts`. `memory-worker.ts` reads only `context_policy` and is unaffected. A test fails on any `.select(...)` naming `entity_schema` outside `universes.ts` (with `memory-worker.ts` allowed), so a new raw read cannot slip in.

### D3a. Schema editor

- **Saved versions store merged fields.** `publishSchemaEdit` (`schema-editing.ts:189-216`) reads through `getUniverseVersion`, runs `applySchemaEdits` and calls the save or publish RPC directly, so it applies `withBaseFields` to the result of `applySchemaEdits` before the RPC. That covers a type newly flagged `character_like` in the same edit, which the read-side merge would not have seen. The merge is idempotent and the version is a new append-only row.
- **Base keys are protected.** `remove_field` and `update_field` (`lib/engine/schema-editing.ts`) reject removing, renaming or retyping a base key on a character-like type. Label edits are allowed. Without this, a removal would reappear on the next read and a rename would leave the old key re-added beside the new one. `schemaEditWarnings` is taught the base keys.
- **`character_like` toggle.** The editor gets an operation to set or clear `character_like` on a type, so a type keyed other than `character` or `npc` can opt in. When the first flag is added to a schema, the editor also writes `character_like: true` on every type the legacy lookup currently matches (D2).

### D4. Key clashes

- **Newly derived schema:** base definitions win. A derived field with a base key is dropped. Same type: dropped silently. Different type: dropped and a merge note is recorded and shown in the preview output.
- **Stored schema at read time:** the stored field wins and is never overridden or rewritten, so no stored data is invalidated. A warning is recorded. The copy skips that key and reports it in both directions (library to story in D7, story to library in D8).
- Universe-specific keys that do not clash are untouched.
- **Update 2026-11-26 (Manager decision, slice 1A review):** when a newly derived, curated or copied schema defines a base key itself with the same type, its own label and required flag win (the field schema has no per-field description); the base definition only fills keys the schema lacks. A different-type clash still falls back to the base with a note. This applies to `createUniverse`, `publishUniverseVersion`, research publish and the importer (all use derived mode).
- **Update 2026-11-26 (task 1.3a allow-list):** the source-scan test allows `universes.ts` and `universe-version-loader.ts`, not `memory-worker.ts` as tasks.md 1.3a says. The loader module is the single reader of `entity_schema` (it is re-exported from `universes.ts`); `memory-worker.ts` does not select it. The scan now flags any column-list string literal naming `entity_schema` outside the allow-list, so `.select(CONST)` is caught.

### D5. How a universe gets its schema

**Research pipeline (new universe from research):** the existing `schema_derivation` stage (`run-research-pipeline.ts`, role `researcher`) produces universe-specific fields. `buildSchemaDerivationPrompt` is extended to say the base keys already exist and must not be redefined, to set `character_like`, and to build its progression slug list from `registeredProgressionModels()`. `schemaDerivationResultSchema.progression_model` is refined against that registry: an unknown slug fails the parse, goes through rule 7's single retry with the error appended, then a typed error. The prompt's old `backstory` instruction (`prompts.ts:145-148`) is removed; it says the engine adds the base fields, which must not be redefined, and lists their keys from `BASE_CHARACTER_FIELDS`. The research review page computes merge notes from the draft's derived schema with the same pure merge function `publish.ts` uses and shows them in the schema section of `section-review.tsx`; nothing new is stored. Output is merged with `withBaseFields` and published through the existing path.

**Vault universe importer:** a real run takes exactly one schema source. Two together are refused, and none is refused with an error that lists the four flags.

- `--schema-from-universe <id>`: copy a stored universe's schema (exists today). The copy is merged.
- `--schema-from-config <path>`: read a campaign import config through `loadCampaignImportConfig`, which is already validated against the progression and resolution registries. Use only `config.universe`: `entitySchema`, `progressionModel`, `progressionConfig`, `resolutionModel` and `resolutionConfig`. Never read `storyDefaults` or `sources`, and import no chapters or characters. The universe name still comes from `--name`. This is how the Hunter x Hunter universe is built: world notes through the vault importer with its excludes, and the schema from the curated config.
- `--schema-from-file <path>`: read a schema file written by `--derive-out`, unchanged. Its shape is the config's `universe` object without `name`, plus `version: 1` (`entitySchema`, `progressionModel`, `progressionConfig`, `resolutionModel`, `resolutionConfig`), validated by the same Zod parts so it gets the same registry checks. `character_like` is accepted on a type in both the config and the file (task 1.2).
- `--base-fields-only`: one type, key `character`, label "Character", `character_like: true`, holding only the base fields; `progressionModel: "none"` (`DEFAULT_PROGRESSION_MODEL`) with `progressionConfig: {}`; `resolutionModel: "none"` with `resolutionConfig: {}` (the `none` resolution model's config is `z.object({}).strict()` in `resolution-models.ts`).

A dry run with `--schema-from-config`, `--schema-from-file` or `--base-fields-only` stays zero-env: local file reads only. The CLI no longer has a NarutoLarp default, and neither does `buildVaultUniverseInput`: the `buildNarutoLarpEntitySchema()`, `buildNarutoLarpProgressionConfig()` and `NARUTOLARP_PROGRESSION_MODEL` defaults are removed from it. `campaign-importer.ts` and `dry-run-report.ts` keep using the Naruto builder: they import the Naruto campaign, which is Naruto-specific by design, and they are not engine code.

**`--derive-preview` (universes with no curated config):** model derivation runs only under this flag, never inside a real run.

- It needs env and a model and takes `--model-preset local|hosted`. It writes no universe and no version. A hosted preset is a paid call and requires the owner's per-use approval; the local preset is free.
- It prints only type keys, field keys, labels and types, the progression slug and the merge notes. Never canon text and never field descriptions. That rule covers the printed preview only.
- **The call.** One schema-derivation model call: no earlier research stage runs and there is no web or network research. `DraftInput`: `name` from `--name`; `sourceText` the canon text the vault scan already reads, after the importer's existing Secret cut, truncated to the schema's 50,000-character limit; `canonCutoff` from the existing time-point flag if the CLI has one, omitted otherwise; `modelPreset` from `--model-preset`. `scoping` summarises the scan (entity types found and their counts); `entities` is the scanned entity names and types, without bodies; `progression` is an object saying it was not researched and should be inferred from the canon text. It is never `null`, because `null` makes the prompt claim the universe has no progression system.
- **Flag rules**, each refused with a message naming the flags: `--derive-preview` with any schema source flag; `--derive-preview` without `--dry-run`; `--derive-out` without `--derive-preview`. `--derive-preview` without `--derive-out` is allowed and prints the structure only.
- With `--derive-out <path>` it writes the file `--schema-from-file` reads, so the reviewed schema is the exact schema imported. The file renames `entity_schema`, `progression_model` and `progression_config` to `entitySchema`, `progressionModel` and `progressionConfig`, writes `resolutionModel: "none"` with `resolutionConfig: {}`, holds the schema after `withBaseFields`, and keeps full field definitions, descriptions included.
- The plain `--dry-run` keeps working with no env.
- Model call rules (for that one call): role `researcher`, resolved from the universe creation config (`localModelConfig()` for the local preset), `callStructured` with `schemaDerivationResultSchema` (one retry with the error appended, then `StructuredOutputError`), a `usage_log` row including calls that fail after tokens were billed, and `createBudgetGuard`. `usage_log.story_id` is nullable and `createUsageRecorder(null, ownerId)` has precedent (`research/publish.ts`, `vault-universe-import.ts`), so no story or universe id is needed.

### D6. Library tables (slice 2)

```
profile_characters(id uuid pk, user_id uuid not null references auth.users on delete cascade,
                   name text not null, data jsonb not null default '{}', created_at, updated_at)
profile_character_images(id uuid pk, character_id uuid not null references profile_characters on delete cascade,
                         user_id uuid not null references auth.users on delete cascade,
                         storage_path text not null, created_at)
```

- `data` holds base keys only, validated by the Zod validator from D1 on every write. Name is the column.
- **RLS departure, named:** policies are `user_id = (select auth.uid())` for select, insert, update and delete. The project rule gates RLS through `story_members`. A library character belongs to no story and must exist before and after any story, so there is no story to gate on. It is user-scoped data like `profiles` and `player_profile_settings`, and owner-only is stricter than any story-member policy. RLS is enabled in the creating migration (rule 5), and `supabase/tests/rls_coverage.sql` must list both tables as covered.
- **Path-bound image rows:** a library image's `storage_path` must start with `<user_id>/<character_id>/`. The `with check` on insert and update of `profile_character_images` ties the first two path segments to the row's `user_id` and `character_id`. This is needed because `storage_path` is user-written text and the slice 3 copy runs with the service role (D7).
- **Bucket:** private `profile-character-images`, path `<user_id>/<character_id>/<uuid>.<ext>`, png, jpeg and webp, 5 MB, no public access. Policies on `storage.objects` use `(storage.foldername(name))[1] = auth.uid()::text` for every operation: the owner reaches their own folder and nobody else does. (This differs from `profile-avatars` in `player-privacy-and-profiles` slice 9, which also lets co-members and moderators read.) Cleanup of storage objects on character delete is done by the server action, since cascade covers rows only.
- **Caps:** 50 characters per user, 8 images per character (decision 1), enforced in the server action and by a check trigger or count check inside the insert function.
- **Export and deletion:** the account data export includes library rows and image references (spec delta on `account-data-export`). Account deletion cascades the rows, and also removes the user's `profile-character-images/<user_id>/` folder from storage before the user is deleted (`lib/engine/account-deletion.ts`), because cascade removes rows only. Without it, private character images would outlive the account.
- No model call, so no role or `usage_log` row in this slice.

### D7. Library to story (slice 3)

Server action `useLibraryCharacterInStory(storyId, libraryCharacterId, targetType?)`:

1. `requireUser`, then require the user's role in the story to be `owner`, `gm` or `player`. A `spectator` is refused (`openspec/specs/member-roles` forbids a spectator modifying story data). This is stricter than the membership-only check in `createEntity`, which is a pre-existing gap and unchanged here.
2. Target type must be character-like per D2 on the story's pinned, merged schema. If the story has no universe, the free-form `character` type is used.
3. Read the library row through the user-scoped client (RLS decides). Build `data` from base keys that exist in the target type with the same type (D4 clash keys are skipped and reported).
4. Call `createEntity`, which validates against the pinned schema and calls `create_entity_with_history`, so an `entity_history` row is written (rule 3). Universe-specific fields are left blank. The user may then press Generate from `character-generator` to fill them. Library data is not sent to a model unless the user presses it.
5. **Control.** When the acting user's role is `player`, the action tries the claim through `assignEntity` in `entity-claims.ts` (the only claim path in code; the controller-edit effect is in `entities_update` in `supabase/migrations/20260820000003_entity_control_rls.sql`). `assignEntity` requires role `owner` or `gm` (`entity-claims.ts:83`), so for a player it throws `InsufficientRoleError` (`lib/engine/membership.ts`). The entity is already created. The action catches only `InsufficientRoleError`, does not roll back the entity or its `entity_history` row, and returns a "created unclaimed, ask the GM to assign it" notice. Any other error from `assignEntity` still fails the action. This change does not alter `assignEntity`, and `createEntity`'s optional `controlledBy` is not used to skip the rule. Owner and GM imports stay unclaimed.
6. Copy each image from `profile-character-images` to `entity-reference-images` (`story_id/entity_id/<uuid>.<ext>`) and insert `entity_reference_images` rows with the service-role client, because the storage policies of the two buckets cover different owners. Before any service-role read, the copy helper checks that each `storage_path` starts with `<auth.uid()>/<character_id>/` and refuses the image otherwise (the RLS `with check` in D6 is the second line of defence). A partial copy failure still creates the entity and reports which images failed.
7. The copy is a snapshot. No foreign key links the entity to the library row.

### D8. Story to library (slice 3)

Server action `saveCharacterToLibrary(storyId, entityId)`:

- Reads the entity and its reference images through the user-scoped client, so RLS decides what the user can read. Anything the user cannot already read is never copied. `entity_reference_images` has no visibility column today, so "readable images" means every image in the story; a future GM-only image flag must be honored here.
- Copies only base keys, name, and readable reference images. It never copies universe-specific keys, relationship, standing, knowledge or resource values, and never `entity_private_fields` content or any field whose schema visibility is not `table` (slice 4 of `player-privacy-and-profiles`, applied only once that slice ships; until then every field is table-visible and the copy is restricted to base keys anyway). Controller-visible fields are skipped (decision 3).
- Under "stored wins", a story type may hold a base key with a non-text type, which would fail the base validator for the whole save. Such a key is skipped and reported, as in D7.
- Enforces the library caps. Writes a `profile_characters` row and copies images into the user's bucket path.
- The save is a snapshot and does not alter the story entity or `entity_history`.

### D9. Relation to slice 6 of player-privacy

`player_profile_settings.appearance_description` stays a per-user default and keeps its own table and policy. When the library create form opens, it prefills `appearance` from that value if slice 6 has shipped. This is a one-time copy, not a link, and slice 6's text and "Fill from my profile" action are unchanged. If slice 6 has not shipped, the form starts blank.

### D10. Model calls

Only slice 1's `--derive-preview` and the existing research stage call a model (schema derivation), with the existing `researcher` role, a config resolved from `stories.model_config` or the universe creation config, `callStructured` with a Zod parse and one retry, and a `usage_log` row including calls that fail after tokens were billed (rules 6-8). A hosted preset is a paid call and needs the owner's per-use approval. The `character-generator` change names its drafting role differently from the `character_designer` role in `roles.ts`; this change uses neither, and slice 3 only points to that change for the optional Generate step.

### D11. Slices

1. Slice 1: no migration. Ships alone and unblocks Hunter x Hunter through `--schema-from-config`.
2. Slice 2: migration plus profile UI. Ships without slice 3 as a plain library.
3. Slice 3: no migration. Depends on slices 1 and 2.

## Risks / Trade-offs

- Read-time merge means raw reads of `entity_schema` bypass the base fields. Mitigation: merge inside `toUniverseVersion`, route the two known raw reads through it, and a test that fails on any new raw read.
- The merge changes the effective schema of in-flight stories (D3 exception). Mitigation: additive optional text only, stored field wins.
- A stored field with a base key and different type blocks that key in both copies. Mitigation: skipped and reported.
- A derivation call may produce a poor universe schema. Mitigation: `--derive-preview` prints structure for review and the reviewed file is the exact schema imported; `--base-fields-only` and `--schema-from-config` need no model.
- A hosted derivation preview costs money. Mitigation: it needs the owner's per-use approval; local is free.
- Two copies of image bytes (library and story). Accepted for snapshot semantics and simple RLS.
- Partial image-copy failures. Mitigation: entity still created, failures reported, retry available.
- Under today's claim code a player cannot self-claim, so a player's copy is created unclaimed and the player is told to ask the GM. Accepted: this change does not alter `assignEntity`. A later claiming change may let players claim entities they created.
