# Handoff: campaign import, job 5b: finish two cut-off jobs and put character sheets in the plan (no writes)

**From:** Manager  **To:** Builder (Gravity lane)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (this is the StoryForge / LarpQuest project, not MTO)  **Task id:** `campaign-import-config` tasks 5.1, 5.2, 5.3, and the leftovers of 2.2, 2.4, 3.3, 3.4

## Goal
StoryForge has a campaign importer in `apps/web/src/lib/import/`. A change in progress (`openspec/changes/campaign-import-config/`) lets a campaign folder carry a settings file, `storyforge-import.json`, so the importer can bring in the owner's Hunter x Hunter campaign without showing GM-only text to players. Two Codex builder jobs were cut off by a usage limit at 01:25 with their work most of the way done and no report written. You finish both and add one step: the campaign's four character sheets become entries in the import plan and in the dry-run manifest. Nothing in this job writes to a database, calls a model or uses the network.

## State of the tree (verified by the Manager at 01:27)
- `npm run typecheck` from `apps/web` exits 0.
- `npx vitest run src/lib/import` from `apps/web`: 230 pass, 3 fail.
  - `campaign-config-hxh.test.ts` "extracts the four configured sheets and excludes the template": the test expects the name `Yuma`; the real sheet's title is `Yuma Idris Calder`. The Manager's brief was wrong, the code is right: fix the expectation.
  - `campaign-audience-sinks.test.ts`: two failures at the time, at least one because an evidence file did not exist yet. The Manager has since created both evidence files (see below). Re-run and fix what still fails.
- Cut-off job A (`handoffs/2026-11-23-builder-campaign-import-config-5a.md`) left: the settings field `sources.characterSheets` with validation in `campaign-import-config.ts`; the pure module `character-sheet-sections.ts` (`extractConfiguredCharacterSheets(publicSources, settings)` returning `{ entities, unmapped, issues }`); the mapping and four new optional text fields in `HunterXHunterLarp/storyforge-import.json`; additions to `campaign-config-hxh.test.ts`. Missing: the module's own test file, tests of the load-time validation, the report.
- Cut-off job B (`handoffs/2026-11-23-builder-campaign-import-config-2b1-finish.md`) left: the configured sink plan in `campaign-preflight.ts` (`configuredSinks`, type `ConfiguredSinkPlan` in `campaign-plan-types.ts`), the manifest printing in `dry-run-report.ts`, the `--manifest-json` flag in `campaign-cli.ts` and `scripts/dry-run-import.ts`, and a first `campaign-audience-sinks.test.ts`. Missing: a check that the canary test covers every sink in that brief's first acceptance check, the report.
- The Manager ran the dry run at 01:26: exit 0; 1 chapter, 4 character sheets (listed as found, not yet entries), 79 entries (25 locations, 22 factions, 32 characters), 49 campaign rules with 4 `log` and no `block`, 13 extra rules, 27 public archive sources, 5 public images, 55 private pieces from 9 files. Evidence: `handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.txt` and `.json`. Neither contains `GM-private:` or `Next, if nobody interferes:`.
- None of the cut-off code has been reviewed. Read it before building on it and fix what is wrong.

## Read first
- The two cut-off briefs named above (each says exactly what its job must deliver and its acceptance checks)
- `openspec/changes/campaign-import-config/specs/campaign-import/spec.md`: requirement "Configured character sheets become character entities" (six scenarios) and "One audience partition before every sink"; `design.md` decisions 2, 3 and 9; `tasks.md` section 2 (the canary matrix) and section 5
- `apps/web/src/lib/import/campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `character-sheet-sections.ts`, `campaign-import-config.ts`, `campaign-audience-sinks.test.ts`, `campaign-config-hxh.test.ts`
- `CLAUDE.md` at the project root (the project's rules; the one that matters most here: no branch on a campaign, world or genre name in engine or importer code)

## What to do
1. **Finish job A.** Write `apps/web/src/lib/import/character-sheet-sections.test.ts`: one test per scenario of the requirement, named after the scenario, plus a heading inside a fenced code block (not a heading), an empty section (no value, not an empty string), a sheet with no level-one heading (an issue), and CRLF line endings. Add tests for each load-time validation failure of `sources.characterSheets` (unknown type; a mapped field or the preamble field missing from the type or not text or string; the same heading twice ignoring case; one field targeted by two headings; a path with traversal or a wildcard), each asserting the message names the position. Fix the `Yuma Idris Calder` expectation. If the module or the validation is wrong against the spec, fix it and say what was wrong.
2. **Finish job B.** Check `campaign-audience-sinks.test.ts` against the first acceptance check of the 2b1-finish brief (seven kinds of secret; absent from every public sink, from the plan's `contents`, from the formatted dry-run text and from the manifest JSON; each non-excluded secret present in the private documents) and add what is missing. Check points (a) to (d) under "What to do" item 1 of that brief against the code.
3. **Sheets in the plan (task 5.3).** In `campaign-preflight.ts`, when the settings have `characterSheets`, run `extractConfiguredCharacterSheets` on `partition.publicSources` only. Any issue fails preflight with a message naming the paths (never sheet text). The plan's `configuredSinks` gains the sheet entities (name, type, source path, data) and the unmapped list. The configured plan must stop passing sheets to the legacy parser: `characterSheets` in the counts becomes the number of sheet entities, and the configured `contents.characterSheets` must be empty so no later code can hand them to `parseCharacterSheet` (the legacy path with no settings file stays exactly as it is). An entry name that appears both among the sheet entities and among the entities from `entitySources`, ignoring case, fails preflight naming both paths.
4. **Manifest.** The dry run lists sheet entities as name, type, source path and the field keys that received text (keys only, no text), replaces the "found, not yet imported" list, and lists unmapped sections as sheet path and heading under "Needs approval". The manifest JSON holds the same. Entity totals include the sheet entities and say how many came from sheets.
5. **Canary.** Extend the canary test: a private marker inside a sheet section; the secret is absent from the sheet entity's data and present in the private documents.
6. **Evidence.** From `apps/web` run `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts ../../HunterXHunterLarp --manifest-json ../../handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.json > ../../handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.txt 2>&1` and record the exit code. If your sandbox cannot run it, say so and leave the existing evidence files alone: the Manager will run it.

## Scope
- **Do:** in `apps/web/src/lib/import/`: `campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `character-sheet-sections.ts`, `campaign-import-config.ts` (the `characterSheets` field and its validation only), `campaign-cli.ts` (only if the flag is broken), and the test files `character-sheet-sections.test.ts`, `campaign-audience-sinks.test.ts`, `campaign-config-hxh.test.ts`, `campaign-preflight-config.test.ts`, `dry-run-report.test.ts`; `apps/web/scripts/dry-run-import.ts`; the two evidence files; your done note.
- **Do not touch:** anything in `HunterXHunterLarp/` (the owner is playing in that folder; if `storyforge-import.json` needs a change, write the exact change in your note instead), `campaign-audience.ts`, `entity-block-parser.ts`, `campaign-importer.ts`, `campaign-supplemental.ts`, `public-archive.ts`, `private-content.ts`, `entity-sheet-parser.ts`, `scripts/run-import.ts`, anything outside `apps/web/src/lib/import/` except the files named above, engine code, migrations, `package.json`, any `.env*` file (do not read them either), the Obsidian vaults. No new dependency. No deletes. No git commands that change anything. Do not tick tasks.
- Checks from `apps/web`: `npx vitest run src/lib/import`, `npm run typecheck`; from the project root `openspec validate campaign-import-config`. No real import, database, model, network or build steps.

## Acceptance checks
- [ ] `npx vitest run src/lib/import`: every test passes; paste the totals line.
- [ ] `npm run typecheck` exits 0; paste the output.
- [ ] Every scenario of "Configured character sheets become character entities" has a test named after it.
- [ ] The real dry run exits 0 and reports 1 chapter, 4 sheet entities named Noah, Vanitas, Yuma Idris Calder and Zyaire with no unmapped section, 79 reference entries (83 in all), and the rule, archive, asset and private counts given above. If a number differs, report the number and why; do not bend code to hit it.
- [ ] `grep -i -n "hunter\|nen\b\|naruto" apps/web/src/lib/import/character-sheet-sections.ts apps/web/src/lib/import/campaign-preflight.ts` prints nothing (paste the result).
- [ ] The two evidence files contain no line with `GM-private:` or `Next, if nobody interferes:`.
- [ ] The legacy dry run (a campaign folder with no settings file; the existing tests cover it) is unchanged.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-5b.md` with these sections: What was done; What was wrong in the cut-off code and what you changed (file and line); What the plan now holds (the exact field names the write-path job will read for: public rule files, rules, public canon sources, private documents, reference entities, sheet entities, chapters, archive sources, images); Files changed; Checks run with their real output; Failed or skipped (say it plainly); Questions for the owner.

## If blocked
If a command cannot run in your sandbox, say which and continue with what can. If the spec and the cut-off code disagree, the spec wins; if the spec is unclear, choose the reading that keeps more text private, say so, and continue.

## Gate
None. The Manager approves the manifest before any import, and a different model reviews this work.
