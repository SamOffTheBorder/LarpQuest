# Handoff: campaign import, wiring part 1: the configured plan and the dry run (no writes)

**From:** Manager  **To:** Builder (the same Codex session that built job 1)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` tasks 2.2 (plan half), 2.4 (report half), 3.3, 3.4

## Goal
Three pieces now exist beside your preflight: the audience split (`campaign-audience.ts`, `splitCampaignAudience(sources, config)`), the configured entity parser (`entity-block-parser.ts`, `extractConfiguredEntityBlocks(markdown, sourcePath, options)`) and the Hunter x Hunter settings file (`HunterXHunterLarp/storyforge-import.json`, with its test `campaign-config-hxh.test.ts`). This job connects them inside the preflight so that a configured dry run prints the complete, player-safe manifest of what an import would write. It still writes nothing: the real import's configured path stays refused until the next job. One job, one outcome: `dry-run-import.ts ../../HunterXHunterLarp` exits 0 and its output can be handed to the Manager for approval.

## Read first
- Your done note (rounds 1 to 3), `handoffs/2026-11-23-done-campaign-import-config-2a.md` (both rounds, if round 2 is there: the audience builder is finishing gap fixes in `campaign-audience.ts` right now; its function signature will not change), `handoffs/2026-11-23-done-campaign-import-config-3a.md`, `handoffs/2026-11-23-done-campaign-import-config-3b.md`
- `openspec/changes/campaign-import-config/tasks.md` section 2 (tasks 2.2, 2.4 and the canary matrix) and section 3 (3.3, 3.4)

## What to build, in this order
1. **The partition in the plan.** `composeConfiguredAudience` calls `splitCampaignAudience` on the selected Markdown sources. The plan gains the partition and `audienceReady: true`. Everything below reads only `partition.publicSources` and `partition.privateDocuments`, never the raw contents. Make the raw `contents` unreachable from the configured plan's public builders (a separate field name such as `rawSelected`, used only by the splitter and the digests).
2. **A configured sink plan**, pure data, built from the partition:
   - `publicRuleFiles`: the public side of the rule files (the folder's rules directory) plus the extra public rule sources, each with its id; `rules`: the validation rule entries with severities after overrides, with subtotals for campaign files and for extra sources;
   - `publicCanonSources`: what would be given to public canon compression (rule files and the public side of the canon-exceptions file, which this campaign marks public);
   - `privateDocuments`: the private pieces grouped by source path, in order, for the private universe store;
   - `entities`: `extractConfiguredEntityBlocks` run on the public side of each configured entity source, with name, type, provenance fields and description; a private-path entity source yields none;
   - `archiveSources`: the public side of every selected Markdown source that is not wholly private (including the `publicArchive` paths, which today's archive filter would drop only for mentioning a private file's name); a wholly private file contributes nothing;
   - `assets`: selected images not under an excluded or private path, as paths and sizes; private images listed by path only with a note that they are not stored;
   - counts for each of the above.
3. **Chapters:** parsed from the public side of the transcript with your configured parser.
4. **The dry run prints the manifest** for a configured campaign and exits 0 when there is no error: configuration summary; counts per sink; the full entity list as name, type and source path; the rule list as id and severity with the two subtotals; public archive paths; asset paths; private documents as source path with piece count and line count only (never their text, never their headings); excluded paths; diagnostics (unmatched selectors, entries needing approval from the parser). Nothing from the private side except paths and numbers may reach standard output. A flag `--manifest-json <file>` also writes the same manifest as JSON.
5. **The real import stays refused** for a configured campaign (your gate in `campaign-cli.ts` stands). Do not touch `campaign-importer.ts` write code in this job.
6. **Run it** (this one command is allowed, it reads files and prints): from `apps/web`, `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts ../../HunterXHunterLarp --manifest-json ../../handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.json > ../../handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.txt 2>&1`, and record the exit code. If it needs the network or a database to start, stop and report instead (it must not).

## Scope
- **Do:** `campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `scripts/dry-run-import.ts`, `campaign-cli.ts` (the new flag only), `universe-builder.ts` (only to reuse its rule-building on public text), tests beside them (`campaign-audience-sinks.test.ts` for the plan), the two evidence files, a `## Wiring part 1` section appended to your done note. Tick 3.3 and 3.4 only if fully met.
- **Do not touch:** `campaign-audience.ts` and its test (another builder), `entity-block-parser.ts`, `campaign-importer.ts`, `campaign-supplemental.ts`, `public-archive.ts`, `private-content.ts`, `scripts/run-import.ts`, the campaign folder, `apps/web/src/lib/ai/` (the bridge test file there is being edited by another builder: its typecheck errors are reported, not fixed), engine code, migrations, `package.json`, any `.env*` file. No new dependency.
- Checks from `apps/web`: new and changed tests, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`; `openspec validate campaign-import-config` from the root. No real import, database, model, network, build or git steps.

## Acceptance checks
- [ ] A plan-level canary test: a small configured campaign in a temporary folder with one distinct secret word in each of: a whole private file, a private heading section inside an entity entry, a private list item in a rule file, a private table row, a configured-label line, an excluded file, a private image path. Assert every secret is absent from `publicRuleFiles`, `rules` (ids and text), `publicCanonSources`, `entities` (names, descriptions, provenance), `archiveSources`, `assets`, the formatted dry-run text and the manifest JSON; and that each non-excluded secret is present in `privateDocuments`.
- [ ] The no-configuration dry run and all existing import tests are unchanged and pass unedited.
- [ ] The real-campaign run of item 6 exits 0, reports 0 chapters and 0 character sheets, 25 locations, 17 faction entries from the factions file, 32 characters and 5 factions from the source-characters file (79 entities), the four `log` rules among the campaign's rule sections with no `block`, the extra rule source's sections counted apart, no path under `obsidian/`, `tools/` or `visuals/_smoke-test/` anywhere, and `GM.md`, `threads/…` and `entities/npcs/original.md` only in the private list. Paste the counts section of the output in the done note.
- [ ] A test that greps the two evidence files for the campaign's private markers: no line contains `GM-private:` or `Next, if nobody interferes:`.
- [ ] Import tests, typecheck and validate output pasted as they are.

## Return format
The `## Wiring part 1` section: what the plan now holds (types, file and line), the dry run's counts section, the exit code, the exact functions the write-path job will call to get each sink's payload, anything not done.

## If blocked
If the audience module's tests are failing when you run the import tests, report them and continue: they belong to its builder. If its output makes one of the acceptance counts impossible, report the numbers you get and why.

## Gate
None for this job. The Manager approves the manifest before any import.
