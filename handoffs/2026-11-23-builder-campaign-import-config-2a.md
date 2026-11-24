# Handoff: campaign import, job 2a: the audience split as one pure module

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` task 2.1 (and the tests of 2.5 that need no other module)

## Goal
A campaign folder mixes text players may read with text only the GM may read. The importer must split every selected Markdown source once into a public part and the exact private remainder, and every later step (rules, canon, entities, archive) will use only that result. This job builds that split as one pure, fully tested module. Wiring it into the importer is a later job: do not touch the importer.

The job was cut small on purpose: one new module, one test file. Finish it completely.

## Read first
- `openspec/changes/campaign-import-config/design.md` (the audience decisions) and `specs/campaign-import/spec.md` (the audience requirements and scenarios); `tasks.md` section 2: task 2.1 and the "Canary acceptance matrix"
- `apps/web/src/lib/import/campaign-import-config.ts` (`CampaignImportConfig`: `sources.exclude`, `sources.private`, `sources.publicArchive`, `sources.privateLabels`; `matchesCampaignSelector`), `campaign-plan-types.ts` (`SourcePartition`: your output type), `private-content.ts` (the existing marker filter: read it, leave its exports and behaviour unchanged)
- How the campaign marks private text, as written today: `HunterXHunterLarp/README.md` (the audience table), and in `HunterXHunterLarp/`: `entities/factions.md` lines 1 to 60 (bold-label list items `- **GM-private:** …` and `- **Next, if nobody interferes:** …`, and prose that only mentions the labels at lines 3 and 11), `entities/npcs/canon.md` lines 60 to 70 (a fourth-level heading `#### GM-private: Pariston` inside a public entry), `rules/nen.md` from line 405 and `rules/progression.md` from line 160 (a final second-level `## GM-private` section) and `rules/progression.md` line 57 (a table row that mentions the label), `threads/clocks.md` lines 1 to 10 (a whole private file with a banner). Read only: do not edit the campaign folder.
- `HunterXHunterLarp/tools/build-vault.py`: the campaign's own player-vault builder already strips the same markers; read how it decides, as a second opinion on the grammar. Do not import or run it.

## What to build
`apps/web/src/lib/import/campaign-audience.ts` exporting one function (name it as the design does, or `splitCampaignAudience`) that takes the selected sources (`Record<path, markdown>`) and the configuration and returns a `SourcePartition`:
1. **Order:** excluded paths are dropped from both sides; a path matching `sources.private` goes whole to the private side (the whole file, not only its banner); every other file is split by structure.
2. **Structural rule:** private text is text under a private label, where the labels are the built-in `GM-private` and each `sources.privateLabels` entry, matched case-insensitively at the start of: a heading of any depth (private until the next heading of the same or a shallower depth), a list item (the item with its continuation lines and nested items), a paragraph or blockquote that starts with the bolded or plain label followed by a colon, and a table row whose first non-empty cell or any cell starts with the label. A sentence that merely mentions a label in running prose is public and stays whole.
3. **Tables:** a private data row is removed and the header, separator and other rows stay. If the header row itself is private, the whole table goes private.
4. **Code:** text inside fenced code blocks and inline code is never a marker and never a heading.
5. **The private side is exact:** each removed piece is kept verbatim with its source path, the nearest public heading above it as `section`, and its order in the file. Public text plus private pieces account for every line of the file (a test checks this by line count on real campaign files).
6. No campaign name, universe name or genre anywhere in the module. Only the labels and paths the configuration gives, plus the one built-in label.

## Scope
- **Do:** `apps/web/src/lib/import/campaign-audience.ts`, `campaign-audience.test.ts`; `campaign-plan-types.ts` only to add an optional field your output truly needs (say which); the done note.
- **Do not touch:** `campaign-preflight.ts` (another builder is working there now: its `composeConfiguredAudience` stays a stub until the wiring job), `campaign-importer.ts`, `universe-builder.ts`, `public-archive.ts`, `private-content.ts`, the scripts, `entity-block-parser.ts` (another builder), the campaign folder, anything outside `apps/web/src/lib/import/`. No new dependency (the project already has `marked`; use it only if the existing filter does). Do not tick tasks.
- Checks from `apps/web`: your test file, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`. No import run, database, model, network, build or git steps. Failures in files other agents are editing are reported, not fixed.

## Acceptance checks
- [ ] One test per row of the canary matrix that concerns the split itself (whole-file path with banner; private heading at depth 2 and depth 4 with a following public section; labelled paragraph; list item with continuation and nested item; table data row and private header; an added label from `privateLabels`; blockquote; label inside a code fence and inline code; a prose sentence that mentions the label; an excluded path). Each uses a distinct secret word and asserts it is absent from every public source and present exactly once on the private side, and that the named public neighbour text is still present.
- [ ] Tests that read the real campaign files named above (read only) and assert: nothing after a private label survives on the public side of `factions.md`; the four prose mentions stay public; `progression.md`'s ladder table keeps its other rows; `threads/clocks.md` and `entities/npcs/original.md` are wholly private under the campaign's intended configuration (build that configuration object in the test; the real configuration file is another job); public lines plus private lines equal the file's lines.
- [ ] Import tests and typecheck output pasted as they are.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-2a.md` from `~/.agents/templates/done-note.md`: the exported function and types with file and line, the exact grammar you implemented (one line per rule), anything in the real files the grammar cannot classify with certainty (quote the line numbers, not the text), real check output.

## If blocked
A marker form in the real files that the rules above do not cover: classify it private, list it in the done note, and continue.

## Gate
None.
