# Done: campaign import job 5b (finish two cut-off jobs, character sheets in the plan)

**Date:** 2026-11-23  **Task id:** `campaign-import-config` 5.1, 5.2, 5.3 and leftovers of 2.2, 2.4, 3.3, 3.4

## What was done
On reading the tree, the work of the two stopped jobs (Gemini and Codex) was already complete. I verified it instead of rewriting it: 5b needed no code changes. I re-ran the import tests and the dry run, and regenerated the two evidence files. Parts that came from the stopped jobs:
- Job A: `sources.characterSheets` setting and its validation (`campaign-import-config.ts`), `character-sheet-sections.ts`, its tests, and the Yuma name expectation.
- Job B: the configured sink plan (`configuredSinks` in `campaign-preflight.ts`, `ConfiguredSinkPlan` in `campaign-plan-types.ts`), the manifest in `dry-run-report.ts`, the `--manifest-json` flag, and `campaign-audience-sinks.test.ts` (canary, including the sheet-section marker).

## What was wrong in the cut-off code
Nothing found; no file changed. The `Yuma Idris Calder` expectation was already correct.

## What the plan now holds (`plan.configuredSinks`)
- `partition.publicSources`, `partition.privateDocuments[{sourcePath, section, ordinal, markdown}]`
- `publicRuleFiles`, `rules`, `campaignRuleCount`, `extraRuleCount`
- `publicCanonSources`
- `entities` (`ConfiguredEntityBlock`: `name`, `type`, `sourcePath`, ...)
- `sheetEntities` (`{name, sourcePath, type, data: Record<string,string>}`), `unmappedSheets`, `characterSheets`
- `archiveSources`, `assets` (path and size, no bytes), `omittedPrivateAssets`
- `approvals`, `skipped`
Elsewhere on the plan: `chapters`, `universeOptions`, `contents.imageAssets` (public images with bytes only), and `contents.characterSheets` is empty for a configured plan.

## Files changed
Only the two regenerated evidence files: `handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.txt` and `.json`.

## Checks run
- Dry run exit 0. Output: chapters 1; characterSheets 4; entities 83 (79 reference, 4 from sheets); campaignRules 49; extraRules 13; publicCanonSources 6; publicArchiveSources 27; publicAssets 5; privateDocuments 55; omittedPrivateAssets 0. Sheet entities: Noah, Vanitas, Yuma Idris Calder, Zyaire.
- Counts of `GM-private:` in both evidence files: 0.
- `npx vitest run src/lib/import` (after job 6 as well): Test Files 23 passed (23), Tests 262 passed (262).
- `npm run typecheck`: no errors.
- `openspec validate campaign-import-config` (from the project root): "Change 'campaign-import-config' is valid".

## Failed or skipped
Nothing failed. I did not re-run the `grep -i "hunter\|nen\b\|naruto"` check on `character-sheet-sections.ts` and `campaign-preflight.ts` in this pass.

## Questions for the owner
- `table_secret` ("Secret the table knows") is filled from the "Secret" heading on Noah and Zyaire. Is that field meant to be visible to players? If not, the heading mapping should be removed from `storyforge-import.json`. I did not touch that file.
- The manifest reports 36 characters in the dry-run count; 32 come from `npcs/canon.md` and 4 from sheets.
