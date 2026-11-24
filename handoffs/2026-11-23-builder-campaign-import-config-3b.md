# Handoff: campaign import, job 3b: the Hunter x Hunter campaign's own import settings file

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` task 3.2 and the parts of 3.3 that need no importer wiring

## Goal
The importer now reads a settings file from a campaign folder (`storyforge-import.json`, schema in `apps/web/src/lib/import/campaign-import-config.ts`). This job writes that file for the owner's Hunter x Hunter campaign and a test that proves it is valid and says what the owner decided. It is the only file added to the campaign folder; nothing else there is edited. The wiring of the audience split and the entity parser into the importer is another job: do not touch importer code.

The job was cut small on purpose: one JSON file, one test file. Finish it completely.

## Read first
- `apps/web/src/lib/import/campaign-import-config.ts` (the schema, strict: every field name must match), `campaign-import-config` design decision 8 in `openspec/changes/campaign-import-config/design.md` (the approved values), `tasks.md` tasks 3.2 and 3.3
- `handoffs/2026-11-23-done-hxh-storyforge-readiness-plan.md` section 3 (the field table for the character sheet) and section 5 (world settings)
- `handoffs/2026-11-23-done-campaign-import-config-3a.md` (the configured parser's results on the three entity files: which headings are collectives)
- In `HunterXHunterLarp/` (read only): `README.md` (the audience table), `entities/characters/_TEMPLATE.md` (the sheet the fields come from), `rules/house-rules.md` and `rules/universe.md` (the four section headings named below)
- `apps/web/src/lib/engine/schema.ts` and `field-vocabulary.ts` (the field kinds an entity schema may use), `progression-models.ts`, `resolution-models.ts`, `turn-modes.ts`, `chapter-formats.ts` (the registered names), `apps/web/src/lib/import/universe-builder.ts` (how a rule section's stable id is made: `buildCampaignValidationRules` and the id builder)

## The values (decided by the Manager for the owner; do not change them, report any the schema cannot hold)
1. `version` 1. Universe name: `Hunter x Hunter LARP`.
2. **Entity schema:** types `character`, `faction`, `location`. `character` carries the sheet fields from the plan's section 3 table, every field optional, using only existing field kinds; `faction` and `location` carry an optional `description` text field and optional provenance fields the configured parser returns (`provenance`, `number`, `group_heading`, `source_path`), which `character` also gets. No numeric aura pool. No field for hidden weaknesses, breakthrough conditions or other GM-only facts.
3. **Progression:** `gated_capability_ladder`, cause tags `training`, `real-use`, `discovery`, `vow`, `breakthrough`. **Resolution:** `none` with an empty settings object.
4. `allowEmptyTranscript` true.
5. **Sources:** `exclude`: `obsidian/**`, `tools/**`, `visuals/_smoke-test/**`. `private`: `GM.md`, `threads/**`, `entities/npcs/original.md`. `publicArchive`: `canon-exceptions.md`, `STATE.md`, `rules/universe.md`, `rules/house-rules.md`. `privateLabels`: `Next, if nobody interferes`. `extraPublicRules`: `../gm-rules/UNIVERSAL_GM_RULES_v2.md` with id `universal-gm-rules-v2`. `entitySources`: `entities/locations.md` as `location`; `entities/factions.md` as `faction`; `entities/npcs/canon.md` as `character` with `collectiveHeadings` set to the five collective entries the 3a note lists as faction (`The Spiders (rank and file)`, `The Ten Dons and the Shadow Beasts`, `The surviving Ants: Meleoron, Ikalgo, Colt, Welfin and others`, `The Zodiacs as a body`, `The Kakin princes`).
   - If the schema's selector rules refuse a path form above (for example a `**` pattern on a path that does not exist yet such as `obsidian/_retired/**`), leave that entry out and say so. `obsidian/**` already covers the retired folder.
6. **Rule severity:** exactly four overrides to `log`, keyed by the stable section id the importer generates for these sections: in `rules/house-rules.md` the sections "Tags used in every world file", "Images" and "Check-in"; in `rules/universe.md` the section "Confidence report". Compute the ids with the importer's own id builder in the test and assert the JSON's keys equal them (do not hand-type ids without that assertion). No `block` entries.
7. **Story defaults:** title `Hunter x Hunter LARP`, chapter format `campaign`, combat pause `before_first_blow`, resource regeneration `none`.
8. No model names anywhere in the file.

## Scope
- **Do:** create `HunterXHunterLarp/storyforge-import.json`; create `apps/web/src/lib/import/campaign-config-hxh.test.ts`; the done note. Tick task 3.2 if fully done.
- **Do not touch:** any other file in `HunterXHunterLarp/`, any importer module, the scripts, engine code, the campaign's Obsidian vault. Other builders are editing `campaign-preflight.ts`, `campaign-importer.ts`, the scripts and `campaign-audience.ts` now. No new dependency.
- Checks from `apps/web`: your test file, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck` (two errors in `scripts/run-import.ts` and `scripts/dry-run-import.ts` belong to another builder working now: report, do not fix). Do not run either import script. No database, model, network, build or git steps.

## Acceptance checks
- [ ] The file parses with `campaignImportConfigSchema` (strict) and `loadCampaignImportConfig` finds it by default in the campaign folder; the extra rule source resolves to the real v2 file.
- [ ] The test asserts each value above (name, registered model names, cause tags, empty-transcript flag, every source list, the five collectives, the four severity keys computed from the real rule files, zero `block` values, story defaults) and that every `character` field is optional and uses a known field kind.
- [ ] Running the 3a configured parser on the three configured entity sources with this file's settings gives 25 locations, 17 faction entries from `factions.md` (16 numbered plus one sub-entry), and from `npcs/canon.md` 32 characters and 5 factions. (This runs on the raw files, so it checks counts and types only; the audience split is applied in the wiring job.)
- [ ] Import tests and typecheck output pasted as they are.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-3b.md` from `~/.agents/templates/done-note.md`: the file's content summarised section by section, the four severity ids with their section titles, any value the schema could not hold and what you did instead, real check output.

## If blocked
A value the schema refuses: leave it out, report it with the schema's message, continue with the rest.

## Gate
None.
