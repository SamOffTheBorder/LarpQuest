# Handoff: campaign import, job 3a: recognising configured entity headings

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` task 3.1

## Goal
The entity parser recognises the heading shapes of one older campaign. A campaign with a configuration file lists its entity source files and their type, and its entries are headed differently: numbered second-level headings with a provenance tag, and tagged third-level people. This job adds a configured mode to the parser, as one pure change with tests. The existing mode must not change: an older campaign's import depends on it. Wiring the mode into the importer is a later job.

The job was cut small on purpose: one module, its test file. Finish it completely.

## Read first
- `openspec/changes/campaign-import-config/design.md` (the entity decisions) and `specs/campaign-import/spec.md` (the heading requirements); `tasks.md` task 3.1
- `apps/web/src/lib/import/entity-block-parser.ts` and its test; `campaign-import-config.ts` (`sources.entitySources`: `path`, `type`, `collectiveHeadings`)
- The real shapes, read only, in `HunterXHunterLarp/entities/`: `locations.md` (25 entries like ``## 1. Whale Island `[C]` `` plus sections that are not entries), `factions.md` (16 entries like ``## 1. The Hunter Association `[C]` `` and a sub-entry ``### 1a. Internal factions `[C?]` ``), `npcs/canon.md` (group sections like `## 1. Hunter Association and examiners` that are not entities, people like `### Isaac Netero [C]`, paired entries like `### Silva and Zeno Zoldyck [C]`, collective entries like `### The Spiders (rank and file) [C]`, and fourth-level `#### GM-private: …` sub-sections)

## What to build
A configured mode of the parser (an options argument, or a second exported function in the same file; the no-options call keeps today's behaviour byte for byte):
1. **Input:** the Markdown of one entity source that has already been through the audience split (so it holds public text only: you do not filter private text, but a fourth-level or deeper heading inside an entry belongs to that entry's body), plus that source's configured `type` and `collectiveHeadings`.
2. **An entry is:** a second-level heading that starts with a number and carries a provenance tag (`[C]`, `[C?]`, `[O]`, `[F]`, with or without backticks), or a third-level heading that carries a provenance tag. A second-level heading with a number and no tag is a group section, not an entity: its tagged third-level children are the entities. A heading with no tag is not an entity and is reported as skipped with a reason.
3. **Name:** the heading with the leading number, the tag, backticks and surrounding bold marks removed, trimmed. A parenthetical that is part of the name stays (`The Milsy Wetlands (Swindlers' Swamp)`).
4. **Type:** the source's configured type, always. The exception is only by data: a heading whose cleaned name is in that source's `collectiveHeadings` gets type `faction`. No inference from "The", plurals or any word list in this mode.
5. **Provenance kept in the data:** the tag (`C`, `C?`, `O`, `F`), the original number if any, the group section heading above it if any, and the source path, returned as fields on the block so the importer can store them in the entity's data.
6. **Body:** everything under the entry up to the next entry or group heading, as the description, unchanged.
7. **Reported, not guessed:** numbered sub-entries such as `### 1a. Internal factions` (return them as entries of the source's type with their number, and list them in a `needsApproval` array with the reason "sub-entry"); paired names (`A and B`) are one entry and listed in `needsApproval` with the reason "paired"; duplicate cleaned names within a source are an error.
8. No campaign name, universe name or genre in the module.

## Scope
- **Do:** `apps/web/src/lib/import/entity-block-parser.ts`, `entity-block-parser.test.ts` (add cases; do not edit existing ones); the done note.
- **Do not touch:** anything else, in particular `campaign-preflight.ts`, `campaign-importer.ts`, `campaign-audience.ts` (other builders), the scripts and the campaign folder. No new dependency. Do not tick tasks.
- Checks from `apps/web`: the parser test file, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`. No import run, database, model, network, build or git steps. Failures in files other agents are editing are reported, not fixed.

## Acceptance checks
- [ ] Every existing parser test passes unedited.
- [ ] Unit tests for each rule 2 to 7 with small inline Markdown.
- [ ] Tests that read the three real files (read only) in configured mode and assert: `locations.md` as `location` gives exactly the 25 numbered entries, names cleaned, and reports the other sections as skipped; `factions.md` as `faction` gives the 16 numbered entries plus the sub-entries, the sub-entries listed for approval; `npcs/canon.md` as `character` with `collectiveHeadings` set in the test to the collective entries you find gives every tagged person as `character` and the collectives as `faction`, no group section as an entity, and the paired entries listed for approval. Put the three resulting name lists in the done note (names and types only: these are public headings).
- [ ] Import tests and typecheck output pasted as they are.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-3a.md` from `~/.agents/templates/done-note.md`: the function signature and returned fields with file and line, the three name lists with counts, the `needsApproval` lists, every skipped heading with its reason, real check output.

## If blocked
A heading shape in the real files that the rules do not cover: skip it with a reason, list it in the done note, and continue.

## Gate
None.
