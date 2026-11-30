# Done: profile-character-library spec, round 3 fixes

Builder: Claude Sonnet. Date 2026-11-26. Spec text only; no code, build, git, network or model calls. Edits were applied by a script that converts CRLF to LF, replaces exact strings (asserting each matched once) and writes the original line ending back. Line numbers below are by section or task id (files are short; grep the id).

## Fixes

- **A.** `tasks.md` 1.3: `turns.ts` (`loadUniverseContext`, ~1630) and `dice.ts` (~211) use a new loader in `universes.ts` built on `toUniverseVersion`; the `parseEntitySchemaWithBase` option is removed for those sites. 1.3a unchanged. `design.md` D3 "Every reader sees the merge" matches.
- **B.** `tasks.md` 1.7: `publishSchemaEdit` (~189-216) applies `withBaseFields` to the `applySchemaEdits` result before the RPC, plus the newly-flagged-type test. `design.md` D3 (the "covers every caller" claim replaced by an explicit caller list and a pointer to D3a), D3a "Saved versions store merged fields" bullet. `proposal.md` write-side sentence (same claim removed, `publishSchemaEdit` added). `specs/base-character-fields` schema editor requirement plus scenario "Newly flagged type stored with base fields".
- **C.** `tasks.md` 1.2: `character_like: z.boolean()` optional in the strict per-type object of `campaign-import-config.ts` (~27-35), with flagged-config and flagged-file parse tests. Spec scenario "Flagged type parses from config and file" and the `--base-fields-only` requirement text.
- **D.** `tasks.md` 1.5 and 1.6, `design.md` D5 (`--schema-from-file` and `--derive-out` bullets), spec requirements "Vault importer schema sources" and "Preview derivation". The file renames to `entitySchema`, `progressionModel`, `progressionConfig`; writes `resolutionModel: "none"` with `resolutionConfig: {}` (the `none` config is `noneConfigSchema = z.object({}).strict()` in `resolution-models.ts`); holds the merged schema with full descriptions; the structure-only rule is stated as printed-preview only. `--schema-from-file` reads it unchanged. Scenarios "Reviewed schema is the imported schema" (now "parses unchanged") and "Derive file has full definitions".
- **E.** `specs/profile-character-library/spec.md` "Use a library character in a story": "Player copy claimed" removed; "Player claim refused" rewritten (entity and history row remain, nothing rolled back, notice returned); new scenario "Other claim error fails the action". Real error class: `InsufficientRoleError` (`apps/web/src/lib/engine/membership.ts:123`). Also `tasks.md` 3.1, `design.md` D7 step 5 and Risks, `proposal.md` decision 5. All say this change does not alter `assignEntity` and a later claiming change may let players claim.
- **F.** `tasks.md` 1.1 (`base-fields.ts` owns both constants), `design.md` D1 (wrong "assumed to be" sentence replaced; also the two "reserved" mentions), spec scenario "Existing keys reused". `character-generator/tasks.md` 4.1 (imports from `lib/engine/base-fields.ts`, creates it with only those constants if missing), 6.4 and 6.5 (reserved-key route only when the type's field list lacks the key; one rule, never both). Conflicting text also fixed in `character-generator/specs/character-generation/spec.md` (requirement "Freeform intent reaches the model" and scenario "Notes persist on the character").
- **G.** `--base-fields-only` shape: `tasks.md` 1.6, `design.md` D5, spec. `--derive-preview` call inputs (one call, `DraftInput` fields, `scoping`, `entities`, non-null `progression`): `tasks.md` 1.5, `design.md` D5 "The call" bullet, spec requirement "Preview derivation" plus scenario "Progression input is not null". Flag rules and one scenario each (source flag, no dry run, derive-out without preview, preview without derive-out allowed): `tasks.md` 1.6, `design.md` D5, spec. Merge notes on the review page in `section-review.tsx`: `tasks.md` 1.4, `design.md` D4, `specs/research-pipeline`.
- **H.** Scenario "Base-only universe publishes" now says "no schema-derivation call is made".
- **I.** `tasks.md` 1.4, `design.md` D4 and `specs/research-pipeline` (requirement and scenario): the `backstory` instruction at `prompts.ts:145-148` is removed; the prompt says the engine adds the base fields, they must not be redefined, and lists keys from `BASE_CHARACTER_FIELDS`.
- **J.** "Caps enforced" split into "Character cap enforced" (50, refused with a message) and "Image cap skips extras" (more than 8: save succeeds, extras skipped and reported). `tasks.md` 3.3 test wording matches.
- **Trivia.** `tasks.md` 1.6 says "reusing the existing `--model-preset`"; 2.4 names the `player-privacy-and-profiles` change for slice 6. `proposal.md` gained a Decisions item 8 recording round 3.

## Checks

```
openspec validate profile-character-library  -> Change 'profile-character-library' is valid
openspec validate character-generator        -> Change 'character-generator' is valid
```

Every scenario heading in the change specs is `#### Scenario:` (grep for other levels found none). Every requirement still carries SHALL or MUST and at least one scenario (validate passes; the new text uses SHALL/MUST).

Line endings (CR, LF, bare LF): all `profile-character-library` files are CRLF with 0 bare LF (design 153/153/0, proposal 81/81/0, tasks 34/34/0, base-character-fields spec 185/185/0, profile-character-library spec 153/153/0, research-pipeline spec 33/33/0; the unchanged account-data-export, account-deletion and entity-schema specs also 0 bare LF). `character-generator/tasks.md` (CR 0, LF 48) and `character-generator/specs/character-generation/spec.md` (CR 0, LF 84) are LF, unchanged in style.

## Pre-existing gap (listed, not fixed)

`assignEntity` is owner/GM only (`apps/web/src/lib/engine/entity-claims.ts:83`), while the `entity-claiming` spec allows players to claim.

## Skipped or unsettled

- The CLI's time-point flag name was not confirmed; the spec says "from the existing time-point flag if the CLI has one, omitted otherwise".
- I did not re-read the whole of each edited file after the script; the checks are validate, heading grep and byte counts. Opus review should confirm the wording of D4 and D5 reads cleanly.
- `specs/entity-schema/spec.md` was not changed and was not re-checked for the `backstory` or "every caller" wording.
