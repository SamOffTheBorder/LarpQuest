## Why

The owner asked on 2026-11-25 for two things:

1. Players can keep characters on their profile (attitudes, personality, ambitions, looks, images) and reuse them in later stories, without anything specific to a universe, such as chakra.
2. Every story and universe has default character and NPC fields, and universe-specific fields are added on top as the universe is generated.

Today neither exists:

- Every character sheet's fields come only from the universe's `entity_schema`. The engine defines no universal character fields. A universe that forgets to derive `backstory` or `appearance` has none.
- The vault universe importer (`apps/web/src/lib/import/vault-universe-import.ts`) still holds a NarutoLarp default in `buildVaultUniverseInput`: `buildNarutoLarpEntitySchema()` and the `gated_capability_ladder` progression model. The CLI guard in `parseVaultUniverseArgs` (`lib/import/vault-universe.ts`) already refuses a real run without `--schema-from-universe`, so the default is reachable only by calling `buildVaultUniverseInput` from code. But the CLI then has no way to build a new universe (such as Hunter x Hunter) except by copying an existing universe's schema, which would carry `chakra_profile`, `chakra_budget`, `chakra_pool` and `jutsu` along.
- A player who writes a good character in one story must retype it in the next. The only profile data today is the planned private `appearance_description` in `player-privacy-and-profiles` slice 6.

## What Changes

Three independently shippable slices, in order. Slice 1 is needed soon: it unblocks the Hunter x Hunter universe.

1. **Base fields, schema merge, importer schema sources and fallback removal** (no migration).
   - A single engine constant `BASE_CHARACTER_FIELDS` defines the universal data fields: `description`, `appearance`, `personality`, `attitudes`, `ambitions`, `backstory`, `notes`, all `text`. The name is the entity's own `name` column. Reference images are image rows, not a data field.
   - A new optional entity-type property `character_like: true` marks the types that receive them. Detection is data, never a branch on genre or universe.
   - A pure, idempotent `withBaseFields(schema)` merges the base fields into every character-like type. It runs inside `toUniverseVersion` when a version is read (existing universes get the fields without a new version, and every reader sees them), and on the write side inside `createUniverse` and `publishUniverseVersion` (configured importer, research publish, vault importer, legacy campaign importer), and in the schema editor's `publishSchemaEdit`.
   - The vault universe importer takes exactly one schema source on a real run: `--schema-from-universe <id>`, `--schema-from-config <path>` (the `universe` object of a campaign import config), `--schema-from-file <path>` (a reviewed schema written by `--derive-preview`) or `--base-fields-only`. Two sources together and no source are both refused.
   - Model derivation is for universes with no curated config and runs only under a separate `--derive-preview` flag. It never writes a universe or version and prints only structure, never canon text.
   - The schema-derivation prompt is told the base fields exist and must not be redefined, and its progression slug list comes from the progression registry.
   - The NarutoLarp default is removed from `buildVaultUniverseInput`.
   - The schema editor protects base keys and gains a `character_like` toggle.
2. **Profile character library** (migration). User-owned `profile_characters` and `profile_character_images` tables, a private `profile-character-images` bucket, RLS by `auth.uid()`, a profile page to create, edit and delete library characters, and removal of a deleted account's image folder.
3. **Moving characters between library and story** (no migration). "Use in this story" copies base fields and images into a new story entity and into `entity_reference_images`. "Save to my library" copies base fields and readable reference images out of a story character, never universe-specific fields and never private sheet sections.

Build-plan phase: all eight phases are archived. This is Phase 8 (Polish) work, extending the Phase 2 entity schema and the Phase 3 schema-derivation stage. It pulls nothing forward from an unfinished phase.

## Capabilities

### New Capabilities

- `base-character-fields`: the universal field set, the `character_like` marker, the merge into every universe's schema (read side and write side), key-clash handling, the vault importer's schema sources, preview derivation for universes without a curated config, removal of the NarutoLarp default, and the schema editor guards.
- `profile-character-library`: the user-owned library, its images, owner-only RLS, path-bound image rows, and the two copy operations.
- `account-deletion`: removal of a deleted user's library image folder from storage.

### Modified Capabilities

- `entity-schema`: an entity type gains the optional `character_like` marker, and every reader of a story's schema sees the base fields.
- `research-pipeline`: the schema-derivation stage is told about the base fields, its progression slug is checked against the registry, and its output is merged.
- `account-data-export`: the export includes the user's library characters.

Each is added as `## ADDED Requirements` under its capability name. No existing requirement text is replaced.

## Impact

- **Migration (slice 2 only):** `profile_characters`, `profile_character_images`, the `profile-character-images` bucket and its `storage.objects` policies. RLS in the same file (rule 5). Slice 1 and slice 3 need no migration: slice 1 stores nothing new, and slice 3 reuses `create_entity_with_history` and `entity_reference_images`.
- **Code areas:** `lib/engine/schema.ts`, new `lib/engine/base-fields.ts`, `lib/engine/universes.ts` (`toUniverseVersion`, `createUniverse`, `publishUniverseVersion`), `lib/engine/turns.ts` (`loadUniverseContext`), `lib/engine/dice.ts`, `lib/engine/schema-editing.ts`, `lib/research/prompts.ts` and `schemas.ts`, `lib/import/vault-universe-import.ts`, `lib/import/vault-universe.ts` and its test, `universe-builder.ts`, `scripts/run-universe-from-vault.ts`, `lib/engine/account-deletion.ts`, new `lib/profile/characters.ts`, `settings/profile` UI, the entity page and new-character form.
- **Model roles touched:** `researcher` (schema derivation, already used by that stage), now also in `--derive-preview`. No new role. No new model call in the library slices.
- **Overlaps:** `player-privacy-and-profiles` (slice 4 private sections, slice 6 appearance, slice 9 avatars, account export), `character-generator` (Generate button, reserved `description` and `notes` keys), `character-editor-presets-and-gm-rolls` (`entity_reference_images`). This change reuses their tables and keys and does not rewrite them.
- **Dependencies:** no new npm packages.

## Non-goals

- Sharing library characters between users, a public gallery or a marketplace. The library is private to its owner.
- Linking a story character to a library character after copying. Both copies are snapshots.
- Syncing a story character's later changes back to the library.
- Copying universe-specific values (chakra, abilities, resources, relationships, standing, knowledge) in either direction.
- Rewriting stored universe versions, entities or `entity_history`. Universe versions and history stay append-only.
- A migration that publishes a new version for every existing universe (rejected in design D3).
- Making base fields required. They are all optional.
- Genre, universe or media-type conditionals in engine code.
- Generating library characters with a model. The character generator can fill a story character after import (D8); a library-side Generate button is a follow-up.
- Changing who may create characters through `createEntity`. The library actions add their own role check (D7) and do not alter `createEntity`.
- Story creation. The default Hunter x Hunter story holds only the world state from before chapter 1, and its time point and open start are chosen when the story is created. This change builds the universe schema path and nothing about creating that story.

## Decisions (2026-11-26)

The owner asked the Manager to settle open questions without them unless needed. These are the Manager's decisions, recorded as decided.

1. **Library caps.** 50 characters per user, 8 images per character, 5 MB per image (png, jpeg, webp).
2. **Key clash between a stored field and a base key.** The stored field wins. The copy skips that key and reports it, in both directions (library to story and story to library).
3. **Controller-visible fields.** Skipped on save to library.
4. **How a universe gets its schema at import.** The vault importer takes exactly one of `--schema-from-universe`, `--schema-from-config`, `--schema-from-file` or `--base-fields-only` (design D5). The Hunter x Hunter universe is built from world notes through the vault importer with its excludes, and the schema from the curated config through `--schema-from-config`. Model derivation is a separate `--derive-preview` step for universes with no curated config.
5. **Who controls a library character used in a story.** For a player the action tries the claim through `assignEntity`, which today refuses a player with `InsufficientRoleError`; the action catches only that, keeps the created entity, and tells the player it was created unclaimed and to ask the GM. This change does not alter `assignEntity`; a later claiming change may let players claim entities they created. Owner and GM imports stay unclaimed (design D7).
6. **Progression slugs.** The derivation result is checked against the progression registry, and `none` is the base-only model.
7. **Image paths.** A library image's `storage_path` must start with `<user_id>/<character_id>/`, enforced by RLS and again by the copy helper.
8. **Round 3 (2026-11-26).** `turns.ts` and `dice.ts` read the schema through a new `universes.ts` loader; the schema editor applies the merge itself; config and file sources accept `character_like`; `--derive-out` writes the config `universe` shape with `resolutionModel: "none"`; `base-fields.ts` owns the `description` and `notes` constants and `character-generator` imports them (design D1).
