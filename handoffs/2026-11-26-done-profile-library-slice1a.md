# Done: profile character library, slice 1 part A

Builder: Claude Sonnet subagent. Date: 2026-11-26. Handoff: `handoffs/2026-11-26-builder-profile-library-slice1a.md`.
Tasks 1.1, 1.2, 1.3, 1.3a, 1.4 and 1.7 are ticked in `openspec/changes/profile-character-library/tasks.md`. Tasks 1.5, 1.6 and 1.8 were not touched, and neither were the forbidden vault-universe and import-reference-images files.
All paths below are under `apps/web/src`. Line numbers are approximate; the grep output in my session is the source.

## Per task

- 1.1: new `lib/engine/base-fields.ts` exports `BASE_DESCRIPTION_KEY`, `BASE_NOTES_KEY`, `BASE_CHARACTER_FIELDS` (7 optional text fields), `BASE_FIELD_KEYS`, `isBaseFieldKey`, `LEGACY_CHARACTER_TYPE_KEYS`, `schemaHasCharacterLikeFlag`, `isCharacterLike` (line 45), `withBaseFields` (line 86, modes `derived` and `stored`, returns `{schema, notes}`) and `parseEntitySchemaWithBase` (line 143). Test: `lib/engine/base-fields.test.ts`.
- 1.2: `character_like: z.boolean().optional()` added to `entityTypeSchema` in `lib/engine/schema.ts`, and to the strict per-type object in `lib/import/campaign-import-config.ts`. Tests are in `base-fields.test.ts` (old schema, flagged schema, flagged campaign config).
- 1.3: `lib/engine/universes.ts` applies `withBaseFields` on write in `createUniverse` and `publishUniverseVersion`. `toUniverseVersion` (stored-mode merge) and the single loader `loadMergedUniverseVersion` live in the new `lib/engine/universe-version-loader.ts`. They are re-exported from `universes.ts`. `turns.ts` (line 1629) and `dice.ts` (line 212) use the loader. `campaign-importer-configured.ts` (line 76) merges before the validator and `createUniverse`. Tests are in `universes.test.ts`, `campaign-importer-configured.test.ts` (no chakra) and the updated expectations.
- 1.3a: source-scan test in `base-fields.test.ts` (describe "single schema loader"). It fails on any `.select(...)` naming `entity_schema` outside `universes.ts` and `universe-version-loader.ts`. `database.types.ts` is skipped.
- 1.4: `lib/research/prompts.ts` has no backstory instruction, lists the base keys ("Do not define them"), requires `character_like`, and builds the slug list from `registeredProgressionModels()`. `lib/research/schemas.ts` refines `progression_model` against the registry. `lib/research/publish.ts` (line 74) merges. New `lib/research/merge-notes.ts` computes notes, shown in `app/universes/[draftId]/review/section-review.tsx`. Nothing new is stored. Tests: `lib/research/base-fields-research.test.ts` (including exactly 2 stubbed calls and then `StructuredOutputError`) and `publish.test.ts`.
- 1.7: `lib/engine/schema-editing.ts` rejects remove, rename and retype of a base key on a character-like type (`assertBaseFieldIntact`). Label edits are allowed. `schemaEditWarnings(operations, schema?)` knows the base keys. New op `set_character_like` pins the legacy matches on the first flag. `publishSchemaEdit` applies the stored-mode merge before the RPC. `schema-editor.tsx` describes the new op. Tests are in `schema-editing.test.ts` (10) and `schema-editing-publish.test.ts` (2, including newly flagged type stored with base fields).

## Checks (from `apps/web`)

- Targeted `npx vitest run` on the 7 changed or new test files (`base-fields`, `base-fields-research`, `campaign-importer-configured`, `universes`, `schema-editing`, `schema-editing-publish`, `research/publish`): 106 passed.
- Full `npx vitest run`: `Test Files 253 passed (253)`, `Tests 3439 passed | 3 skipped (3442)`.
- `npm run typecheck`: no errors, none in `vault-universe.ts`.
- Convention grep (genre, universe, media, chakra, naruto) on the new and changed engine and research files: only three comment hits (`schema-editing.ts:38` states the rule; `prompts.ts:12` and `:49` are generic prompt prose). No conditionals.
- Line endings (CRLF / LF-only lines): CRLF files kept CRLF: `base-fields.ts` 145/0, `universes.ts` 469/0, `universes.test.ts` 771/0, `universe-version-loader.ts` 95/0, `campaign-import-config.ts` 109/0, `research/schemas.ts` 177/0, `merge-notes.ts` 22/0. LF files kept LF: `schema.ts`, `turns.ts`, `dice.ts`, `schema-editing.ts` and its two tests, `campaign-importer-configured.ts` and its test, `prompts.ts`, `publish.ts`, `publish.test.ts`, `base-fields-research.test.ts`, `section-review.tsx`, `schema-editor.tsx`. `base-fields.test.ts` is new and is LF-only (0 CRLF, 161 LF).

## Deviations and caveats

- The single loader is in a light new module, `universe-version-loader.ts`, not in `universes.ts`. Importing `universes.ts` from `dice.ts` and `turns.ts` pulled in the gateway and env chain and broke `export.test.ts` and `dice.test.ts`. `universes.ts` re-exports it, and the 1.3a test allows both files.
- The read-error message changed from "Failed to read universe context" to "Failed to read universe version: ..." (`UniverseVersionReadError`, with `.code`).
- `schemaEditWarnings` takes an optional second `schema` argument. The `character_like` toggle is not wired into the editor UI. `schema-actions.ts` still calls `schemaEditWarnings(proposal.operations)` without a schema, so base-key warnings are not yet live there.
- Test gap: no test drives an old-version story through the turns or dice mocks and checks the validator and extraction context. Coverage is indirect: loader tests, the scan test, and the existing dice and turns tests passing through the loader. 1.3's test wording is only partly met.
- The full-run `cf-safety.test.ts` timeout seen earlier did not recur in two full runs, so I treat it as a load flake.

## For Part B and the owner

- `campaign-import-config` validates `characterSheets` field references against the unmerged `entitySchema`. A config cannot reference a base field (for example `description`) unless it declares it. This matters for task 1.6.
- Open question: wire the `character_like` toggle and the schema argument in `schema-actions.ts` in this slice or a later one?
