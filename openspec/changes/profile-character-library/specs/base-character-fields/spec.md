## ADDED Requirements

### Requirement: Universal base character fields

The engine SHALL define one constant set of base character fields, using only existing field primitives, all optional: `description`, `appearance`, `personality`, `attitudes`, `ambitions`, `backstory` and `notes`, each of primitive `text`. The base set MUST NOT contain any field that is specific to a universe, genre or progression model, such as chakra, abilities or resources. The entity name is the entity's `name` column and reference images are image rows, so neither is a data field.

#### Scenario: Base set has no universe-specific field
- **WHEN** the base field constant is inspected
- **THEN** every field is of primitive `text`, and none is named for a resource, capability or progression concept

#### Scenario: Existing keys reused
- **WHEN** a schema already requires `backstory`, or the character generator uses `description` and `notes`
- **THEN** the base set uses those same keys, `base-fields.ts` owns the `description` and `notes` constants, and no second key or constant exists for the same meaning

### Requirement: Character-like detection is data-driven

An entity type SHALL be treated as character-like when its schema definition carries `character_like: true`. If no entity type in a schema carries the flag, the engine MUST fall back to a fixed constant lookup of conventional type keys (`character`, `npc`). Once any type in the schema carries the flag, only flags SHALL be used. Engine code MUST NOT branch on genre, universe or media type to decide this.

#### Scenario: Flagged type receives base fields
- **WHEN** a schema has an entity type with `character_like: true`
- **THEN** that type receives the base fields and unflagged types do not

#### Scenario: Legacy schema without flags
- **WHEN** a stored schema has types `character` and `location` and no flags
- **THEN** `character` is treated as character-like and `location` is not

#### Scenario: Flag overrides the legacy lookup
- **WHEN** a schema flags a type `hero` and also has an unflagged type `character`
- **THEN** only `hero` is character-like

### Requirement: Merge into every universe schema, read side and write side

The engine SHALL merge the base fields into every character-like type through a pure, idempotent function applied inside `toUniverseVersion`, so that every reader of a universe version sees them, and inside `createUniverse` and `publishUniverseVersion`, so that every caller stores merged schemas. Merging MUST NOT create a universe version, write to `entity_history`, or modify any stored version, entity or history row. No production code outside `universes.ts` SHALL select the raw `entity_schema` column, with `universe-version-loader.ts` (the single loader module, re-exported from `universes.ts`) allowed.

#### Scenario: Existing universe gains base fields without a new version
- **WHEN** a story pinned to an older version that lacks `appearance` is opened
- **THEN** the schema the story sees includes `appearance` on its character-like types and no new universe version exists

#### Scenario: Merge is idempotent
- **WHEN** the merge is applied twice to the same schema
- **THEN** the result equals the result of applying it once

#### Scenario: Configured importer stores base fields
- **WHEN** a universe is created from a curated campaign import config with no chakra fields
- **THEN** the stored schema contains the base fields on its character-like types and no chakra field

#### Scenario: No raw schema read outside the loader
- **WHEN** the test scans production code for `.select(...)` calls naming `entity_schema`
- **THEN** it finds none outside `universes.ts`, apart from `universe-version-loader.ts`

### Requirement: Key clashes

When a base key clashes with a field in a newly derived schema, the base definition SHALL win, the derived duplicate SHALL be dropped, and a different-type clash MUST be recorded as a merge note shown in the preview output. When a stored schema already defines a base key with a different type, the stored field SHALL win, nothing stored SHALL be rewritten, and a warning MUST be recorded.

#### Scenario: Derived duplicate of the same type
- **WHEN** a derivation returns an `appearance` text field
- **THEN** the base definition is kept and no note is recorded

#### Scenario: Derived clash of a different type
- **WHEN** a derivation returns `appearance` as an enum
- **THEN** the enum field is dropped and a merge note names the key and both types

#### Scenario: Stored clash
- **WHEN** a stored version defines `appearance` as an enum
- **THEN** the stored field is kept, a warning is recorded, and no stored data becomes invalid

### Requirement: Vault importer schema sources

On a real run the vault universe importer SHALL take exactly one schema source: `--schema-from-universe <id>`, `--schema-from-config <path>`, `--schema-from-file <path>` or `--base-fields-only`. Two sources together MUST be refused. A real run with none MUST be refused with an error that lists the four flags. `--schema-from-config` SHALL read a campaign import config through `loadCampaignImportConfig` and use only `config.universe` (`entitySchema`, `progressionModel`, `progressionConfig`, `resolutionModel`, `resolutionConfig`); it MUST NOT read `storyDefaults` or `sources` and MUST import no chapters or characters. `--schema-from-file` SHALL read a schema file written by `--derive-out`, unchanged, and validate it with the same Zod parts and registry checks. `--base-fields-only` SHALL produce one type with key `character` and label "Character", flagged `character_like: true`, holding only the base fields, with progression model `none` and config `{}` and resolution model `none` and config `{}`. A campaign import config and a schema file SHALL accept `character_like` on an entity type. The universe name SHALL come from `--name`. A dry run with `--schema-from-config`, `--schema-from-file` or `--base-fields-only` MUST need no env and perform local file reads only.

#### Scenario: Each source accepted
- **WHEN** a real run is given exactly one of the four flags
- **THEN** its arguments parse and the schema comes from that source, merged with the base fields

#### Scenario: No source refused
- **WHEN** a real run is given none of the four flags
- **THEN** it is refused and the error lists all four flags

#### Scenario: Two sources refused
- **WHEN** a real run is given `--schema-from-config` and `--base-fields-only`
- **THEN** it is refused and nothing is written

#### Scenario: Config source reads only the universe object
- **WHEN** `--schema-from-config` names a campaign import config
- **THEN** only the `universe` object is used, no chapters or characters are imported, and the universe name is the `--name` value

#### Scenario: Base-only universe publishes
- **WHEN** the importer runs with `--base-fields-only`
- **THEN** no schema-derivation call is made, the schema contains only the base fields, and the progression model is `none`

#### Scenario: Zero-env dry run
- **WHEN** a dry run is given `--schema-from-file` and no env is set
- **THEN** it completes using only local file reads

#### Scenario: Flagged type parses from config and file
- **WHEN** a campaign import config or a schema file carries `character_like: true` on a type keyed `hero`
- **THEN** it parses and the flag is kept

### Requirement: Preview derivation for universes without a curated config

Model derivation of a universe schema SHALL run only under `--derive-preview` and MUST NOT run inside a real import. It SHALL make one schema-derivation model call, with no earlier research stage and no web or network research, from a `DraftInput` built from the vault scan (the already Secret-cut canon text truncated to 50,000 characters, plus `--name`, `--model-preset` and the existing time-point flag when the CLI has one), a scan summary, and a `progression` input that is an object saying progression was not researched, never `null`. It SHALL need env and a model, take `--model-preset local|hosted`, and write no universe and no version. It MUST print only type keys, field keys, labels, field types, the progression slug and the merge notes, never canon text and never field descriptions; that rule covers the printed preview only. A hosted preset is a paid call and MUST require the owner's per-use approval. The call SHALL use role `researcher`, a Zod parse with one retry then a typed error, a budget guard, and a `usage_log` row including calls that fail after tokens were billed. With `--derive-out <path>` it SHALL write the schema file read by `--schema-from-file`: `entitySchema`, `progressionModel` and `progressionConfig` renamed from the derivation result, `resolutionModel: "none"` with `resolutionConfig: {}`, `version: 1`, the schema after the base-field merge, and full field definitions including descriptions. `--derive-preview` combined with a schema source flag, `--derive-preview` without `--dry-run`, and `--derive-out` without `--derive-preview` MUST each be refused with a message naming the flags; `--derive-preview` without `--derive-out` SHALL be allowed and print the structure only. The plain `--dry-run` MUST keep working with no env.

#### Scenario: Preview prints structure only
- **WHEN** `--derive-preview` completes
- **THEN** the output lists type keys, field keys, labels, types, the progression slug and merge notes, and contains no canon text or field description

#### Scenario: Preview writes nothing to the database
- **WHEN** `--derive-preview` runs, with or without `--derive-out`
- **THEN** no universe and no universe version is written, and only a `usage_log` row is recorded

#### Scenario: Derivation failure
- **WHEN** the derivation output fails Zod parsing twice
- **THEN** a typed error is raised and no schema file is written

#### Scenario: Reviewed schema is the imported schema
- **WHEN** the schema file written by `--derive-out` is passed to `--schema-from-file`
- **THEN** the file parses unchanged and the imported schema equals the file's schema merged with the base fields

#### Scenario: Derive file has full definitions
- **WHEN** `--derive-out` writes a file for a derivation whose fields have descriptions
- **THEN** the file keeps the descriptions and the printed preview does not show them

#### Scenario: Preview with a schema source refused
- **WHEN** `--derive-preview` is given with any of the four schema source flags
- **THEN** it is refused with a message naming `--derive-preview` and the source flag

#### Scenario: Preview without dry run refused
- **WHEN** `--derive-preview` is given without `--dry-run`
- **THEN** it is refused with a message naming both flags

#### Scenario: Derive-out without preview refused
- **WHEN** `--derive-out` is given without `--derive-preview`
- **THEN** it is refused with a message naming both flags

#### Scenario: Preview without derive-out allowed
- **WHEN** `--derive-preview` is given without `--derive-out`
- **THEN** it runs and prints the structure only

#### Scenario: Progression input is not null
- **WHEN** the derivation prompt is built for a preview
- **THEN** its progression input is an object saying progression was not researched, so the prompt does not claim the universe has no progression system

#### Scenario: Plain dry run stays zero-env
- **WHEN** `--dry-run` is run with no env and no model
- **THEN** it completes and makes no model call

### Requirement: No NarutoLarp default in the vault importer

The vault universe importer, including `buildVaultUniverseInput`, MUST NOT default to the NarutoLarp entity schema, progression model or progression config, and the CLI MUST have no such fallback. Every schema source, including a copied universe schema, MUST receive the base-field merge.

#### Scenario: New universe has no chakra
- **WHEN** a universe is imported with `--schema-from-config` for a config that defines no chakra fields
- **THEN** the resulting schema has no `chakra_profile`, `chakra_budget`, `chakra_pool` or `jutsu`

#### Scenario: Copied schema is merged
- **WHEN** `--schema-from-universe` names a universe whose schema lacks the base fields
- **THEN** the new universe's schema includes them

### Requirement: Schema editor protects base fields

The schema editor MUST reject removing, renaming or retyping a base key on a character-like type and SHALL allow label edits only. The editor SHALL provide a `character_like` toggle on each entity type. When the first flag is added to a schema, the editor MUST also write `character_like: true` on every type the legacy lookup currently matches. `publishSchemaEdit` SHALL apply the base-field merge to the result of the edits before it saves or publishes, so saved versions store the merged base fields.

#### Scenario: Base key removal refused
- **WHEN** an edit removes `appearance` from a character-like type
- **THEN** the edit is rejected

#### Scenario: Base key rename or retype refused
- **WHEN** an edit renames `ambitions` or changes `backstory` to an enum
- **THEN** the edit is rejected

#### Scenario: Label edit allowed
- **WHEN** an edit changes the label of `personality`
- **THEN** the edit is accepted

#### Scenario: Toggle opts a type in
- **WHEN** a type keyed `hero` in a legacy schema is toggled to character-like
- **THEN** the saved version flags `hero` and also flags `character`, the type the legacy lookup matched

#### Scenario: Saved version stores merged fields
- **WHEN** an edited version is published
- **THEN** its stored `entity_schema` lists the base fields on each character-like type

#### Scenario: Newly flagged type stored with base fields
- **WHEN** one edit flags a type `character_like` and is published
- **THEN** that type is stored with the base fields in the same version
