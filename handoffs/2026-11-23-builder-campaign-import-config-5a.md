# Handoff: campaign import, job 5a: configured character sheets (settings field, pure module, the campaign's mapping)

**From:** Manager  **To:** Builder (new Codex session)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` tasks 5.1 and 5.2

## Goal
The importer reads a settings file from a campaign folder (`storyforge-import.json`, schema in `apps/web/src/lib/import/campaign-import-config.ts`). Tonight the owner's Hunter x Hunter campaign gained four player character sheets. This job lets a settings file say how a campaign's character sheets become character entries: which folder, which file to skip, and which heading goes to which field. It is a section-to-field map, not a parser of the lines inside a section. One settings field, one new pure module with its tests, and the mapping for this campaign. No importer wiring: another job puts the result into the plan.

The job is cut small on purpose. Finish it completely.

## Read first
- `openspec/changes/campaign-import-config/specs/campaign-import/spec.md`: the requirement "Configured character sheets become character entities" and its six scenarios (this is the contract)
- `openspec/changes/campaign-import-config/design.md` decision 9 (the approved values for this campaign)
- `apps/web/src/lib/import/campaign-import-config.ts` (the strict schema you extend), `apps/web/src/lib/engine/schema.ts` (how an entity type's fields and kinds are declared)
- `apps/web/src/lib/import/entity-block-parser.ts`: `extractConfiguredEntityBlocks` and its result type `ConfiguredEntityBlock` (return sheet entities in a shape the same later code can consume; if that type cannot hold field values per key, define a small sibling type and say so)
- In `HunterXHunterLarp/` (read only, except the settings file): `entities/characters/_TEMPLATE.md`, `noah.md`, `vanitas.md`, `yuma.md`, `zyaire.md`, `storyforge-import.json`
- `apps/web/src/lib/import/campaign-config-hxh.test.ts` (the existing test of the settings file, which you extend)

## What to build
1. **Settings field** `sources.characterSheets`, optional, strict: `{ directory: exact relative path, exclude: file names (default empty), type: one of the entity types the configuration's schema declares, preambleField: optional field key, sections: [{ heading, field }] (at least one) }`. Validation at load, each failure naming its position: the type exists in `universe.entitySchema`; every `field` and the `preambleField` exist on that type with kind text or string; no heading appears twice ignoring case; no field is the target of two headings. Path rules as for the other selectors (no traversal, no backslash, no wildcard).
2. **A pure module** `apps/web/src/lib/import/character-sheet-sections.ts` exporting one function, for example `extractConfiguredCharacterSheets(publicSources, config)`, taking the public side of the audience partition (a path-to-Markdown record) and the `characterSheets` settings, and returning `{ entities, unmapped, issues }`:
   - one entity per Markdown file directly in the directory, not in `exclude`, sorted by path;
   - name: the text of the first level-one heading, trimmed; a sheet without one is an issue;
   - each level-two section's body (everything after its heading line up to the next level-two heading, trimmed of leading and trailing blank lines, otherwise byte-for-byte including deeper headings, lists and tables) goes to the field its heading maps to. A heading matches when it equals the mapped heading ignoring case, or starts with it followed by a space and an opening parenthesis. A heading typed inside a fenced code block is not a heading;
   - the text between the title and the first level-two heading goes to `preambleField` when one is set, and is dropped from the entity otherwise;
   - a level-two section with no mapping is not stored: it is returned in `unmapped` as sheet path and heading text;
   - an empty section yields no value for that field (not an empty string);
   - two sheets with the same name ignoring case are an issue naming both paths;
   - the entity records its source path and the configured type.
   No file reads in the module, no model calls, and no campaign, world or genre name anywhere in it.
3. **The campaign's mapping** in `HunterXHunterLarp/storyforge-import.json` (design decision 9): directory `entities/characters`, exclude `_TEMPLATE.md`, type `character`, preamble field `description`, and the twelve heading mappings listed there. Add four optional text fields to the character type: `hunter_standing` (label "Hunter Standing"), `nen_profile` ("Nen Profile"), `relationship_notes` ("Relationship Notes"), `table_secret` ("Secret the table knows"). Change nothing else in that file.
4. **Tests.** A new `character-sheet-sections.test.ts` with one test per spec scenario plus the fenced-heading case and the empty-section case. In `campaign-config-hxh.test.ts`: the settings file still parses; the mapping equals decision 9; running the module on the four real sheets (read from the folder, raw text is fine here since the audience split is applied in the wiring job) gives four entities named Noah, Vanitas, Yuma and Zyaire with no unmapped section and no issue; the template yields none. If a real sheet has a heading decision 9 does not list, do not invent a mapping: report it.

## Scope
- **Do:** `campaign-import-config.ts` (the new field and its validation only), new `character-sheet-sections.ts` and its test, `campaign-config-hxh.test.ts`, `HunterXHunterLarp/storyforge-import.json`, the done note.
- **Do not touch:** any other file in `HunterXHunterLarp/` (the owner is playing in that folder tonight), `campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `campaign-cli.ts`, `scripts/` (another builder is editing those now: failures there are reported, not fixed), `campaign-importer.ts`, `entity-sheet-parser.ts` (the legacy parser, unchanged), `campaign-audience.ts`, `entity-block-parser.ts`, engine code, migrations, `package.json`, any `.env*` file. No new dependency. Do not tick tasks.
- Checks from `apps/web`: your two test files, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`; `openspec validate campaign-import-config` from the root. No import run, database, model, network, build or git steps.

## Acceptance checks
- [ ] Every scenario of the requirement has a test, named after the scenario.
- [ ] Each load-time validation failure has a test showing the message and position.
- [ ] The four real sheets give four entities, zero unmapped sections, zero issues; print in the done note, per sheet, the field keys that received text and each value's length in characters (numbers only, no sheet text).
- [ ] A configuration without `characterSheets` loads and behaves as before (existing tests unedited).
- [ ] `grep -i -n "hunter\|nen\|naruto" apps/web/src/lib/import/character-sheet-sections.ts` prints nothing.
- [ ] Import tests, typecheck and validate output pasted as they are.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-5a.md` from `~/.agents/templates/done-note.md`: the settings field as implemented, the module's exported function and types (file and line), the per-sheet table, the exact diff summary of the settings file, real check output, anything not done.

## If blocked
A value the schema cannot hold, or a real sheet that does not fit the mapping: report it with the evidence and finish the rest.

## Gate
None.
