# Handoff: campaign import, wiring part 1: finish an interrupted job (the dry-run manifest, no writes)

**From:** Manager  **To:** Builder (new Codex session)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` tasks 2.2 (plan half), 2.4 (report half), 3.3, 3.4

## Goal
Another builder was doing this job and was cut off by a usage limit two minutes in, at 01:17, with edits half made. You finish it. The job connects the audience split, the configured entity parser and the campaign's settings file inside the preflight, so that a configured dry run prints a complete, player-safe manifest of what an import would write. It writes nothing to any database, and the real import's configured path stays refused.

## Where the interrupted job left things (verified by the Manager at 01:20)
- `apps/web/src/lib/import/campaign-preflight.ts` now calls `splitCampaignAudience` and builds `configuredSinks` (type `ConfiguredSinkPlan` in `campaign-plan-types.ts`); `dry-run-report.ts` and `scripts/dry-run-import.ts` print a manifest. `npm run typecheck` exits 0.
- From `apps/web`, `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts ../../HunterXHunterLarp` exits 0 and prints: chapters 1, characterSheets 4, entities 79 (25 locations, 22 factions, 32 characters), campaignRules 49, extraRules 13, publicArchiveSources 27, publicAssets 5, privateDocuments 55, then the entity, rule, archive, asset, private-document (path, pieces, lines), needs-approval, skipped and diagnostics lists.
- One test fails because it still asserts the old stub: `campaign-preflight-config.test.ts` line 12 expects `audienceReady` false and `composeConfiguredAudience` to throw `configured_audience_not_ready`. Update that test to the new behaviour (the plan is ready; the real import is still refused by `assertCampaignWriteReady`).
- Not done: the `--manifest-json` flag, the canary test, the evidence files, the done note. Nothing the interrupted job wrote has been reviewed: read its code before building on it and fix what is wrong.

## The campaign folder changed tonight
The original brief expected 0 chapters and 0 character sheets. The owner has since played chapter 1 and written four character sheets (`entities/characters/noah.md`, `vanitas.md`, `yuma.md`, `zyaire.md`). So the real run now reports 1 chapter and 4 sheets. Another builder is adding a configured character-sheet module right now (`sources.characterSheets` in `campaign-import-config.ts`, a new file `character-sheet-sections.ts`, the settings file and `campaign-config-hxh.test.ts`): do not touch those files. In this job the sheets are only counted and listed by path under a heading that says they are found and not yet turned into entries; a later job puts them in the plan. If `campaign-config-hxh.test.ts` fails while you work, it is that builder's: report, do not fix.

## Read first
- `handoffs/2026-11-23-builder-campaign-import-config-2b1.md` (the original brief: items 1 to 6 say what the plan and the manifest must hold; the acceptance counts for chapters and sheets are replaced by this file)
- `handoffs/2026-11-23-done-campaign-import-config-1.md` (rounds 1 to 3), `handoffs/2026-11-23-done-campaign-import-config-2a.md` (both rounds), `-3a.md`, `-3b.md`
- `openspec/changes/campaign-import-config/tasks.md` section 2 (the canary matrix) and design decisions 2 and 3

## What to do
1. Review the interrupted code in `campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `scripts/dry-run-import.ts`, `campaign-cli.ts` against items 1 to 4 of the original brief. Points the Manager already sees: (a) the configured plan's `contents` must hold public text only and the raw selected text must not be reachable from the plan's public builders; (b) `archiveSources` must leave out wholly private files and include the `publicArchive` paths; (c) the manifest must never print private text or private headings, only paths and numbers; (d) the count labelled "factions: 22" is 17 from the factions file plus 5 collectives from the source-characters file: print the per-source breakdown so the numbers can be checked.
2. Add `--manifest-json <file>`: the same manifest as JSON (arrays of names, types, paths, ids, severities and counts; private documents as path, piece count and line count only).
3. Print the chapter list as number and title, and the character sheets as paths under "Character sheets found (not yet imported as entries)".
4. Write the plan-level canary test `campaign-audience-sinks.test.ts` (acceptance check 1).
5. Run the real dry run and save the evidence (command in the original brief, item 6), and record the exit code.

## Scope
- **Do:** `campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `scripts/dry-run-import.ts`, `campaign-cli.ts` (the new flag only), `universe-builder.ts` (only to reuse its rule-building on public text), the tests beside them, `handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.txt` and `.json`, and a new done note.
- **Do not touch:** `campaign-audience.ts`, `entity-block-parser.ts`, `campaign-import-config.ts`, `character-sheet-sections.ts`, `campaign-config-hxh.test.ts`, `campaign-importer.ts`, `campaign-supplemental.ts`, `public-archive.ts`, `private-content.ts`, `scripts/run-import.ts`, anything in `HunterXHunterLarp/`, `apps/web/src/lib/ai/`, engine code, migrations, `package.json`, any `.env*` file. No new dependency. Do not tick tasks: list in the note which of 2.2, 2.4, 3.3, 3.4 you believe are now met and which are not.
- Checks from `apps/web`: new and changed tests, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`; `openspec validate campaign-import-config` from the root. The dry-run command above is allowed (it reads files and prints). No real import, database, model, network, build or git steps.

## Acceptance checks
- [ ] A plan-level canary test: a small configured campaign in a temporary folder with one distinct secret word in each of: a whole private file, a private heading section inside an entity entry, a private list item in a rule file, a private table row, a configured-label line, an excluded file, a private image path. Every secret is absent from `publicRuleFiles`, `rules` (ids and text), `publicCanonSources`, `entities` (names, descriptions, provenance), `archiveSources`, `assets`, the plan's `contents`, the formatted dry-run text and the manifest JSON; each non-excluded secret is present in the private documents.
- [ ] The no-configuration dry run and all existing import tests pass, with only the one stale assertion changed.
- [ ] The real-campaign run exits 0 and reports: 1 chapter (number 1 with its title), 4 character sheets by path, 25 locations, 17 faction entries from the factions file, 32 characters and 5 factions from the source-characters file (79 entries), 49 campaign rule sections of which exactly 4 are `log` and none `block`, the extra rule source's 13 sections counted apart, no path under `obsidian/`, `tools/` or `visuals/_smoke-test/` in any list except the excluded diagnostics, and `GM.md`, `threads/...` and `entities/npcs/original.md` only in the private list. If a number differs, report the number you get and why; do not bend the code to hit it.
- [ ] A test that reads the two evidence files and asserts no line contains `GM-private:` or `Next, if nobody interferes:`.
- [ ] Import tests, typecheck and validate output pasted as they are.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-2b1.md` from `~/.agents/templates/done-note.md`: what you found wrong in the interrupted code and what you changed (file and line); what the plan now holds; the counts section of the dry run; the exit code; the exact functions and fields the write-path job will read to get each sink's payload; anything not done.

## If blocked
If the audience module's own tests fail, report them and continue: they belong to its builder. A real leak you find in the manifest is a finding, not a blocker: fix it if it is in your files, report it if it is in the splitter.

## Gate
None for this job. The Manager approves the manifest before any import.
