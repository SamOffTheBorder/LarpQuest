# Done: campaign import job 6 (configured write path)

**Date:** 2026-11-23  **Task id:** `campaign-import-config` 2.2 (write half), 2.3, 2.4 (write half), 2.5, 5.4, 1.6

## What was done
- New `campaign-importer-configured.ts`: `importConfiguredCampaign(ownerId, targetStoryId, plan, onProgress?)`. It reads only the plan's sink fields, private documents, chapters and universe options. It refuses a non-configured plan or one with no sink plan (`ConfiguredPlanRequiredError`).
- Phases in order: entity validation (all entries, before anything else), target eligibility, universe creation, target eligibility before pin, pin, entities, chapters, archive and images.
- Entities (reference and sheet) are created through `createEntity` with `controlledBy: null`. A validation failure names the entry and source path only.
- Chapters: per chapter the turn counter is advanced, the chapter is inserted with its prose, and extraction is marked complete. No status-row replay, no diff.
- Archive and images: `syncCampaignSupplementalContent` gained `options.verbatimDocuments`. When true it stores `sourceDocuments` as given and skips the legacy private-name filter. The legacy call is unchanged. Only the plan's public images are uploaded.
- `campaign-cli.ts`: `assertCampaignWriteReady` now refuses only a configured plan with no `configuredSinks`. Added `selectCampaignImporter` and `formatConfiguredCampaignWriteCounts`. The counts line prints `usage_log=unknown` and says imported chapters carry no extracted state.
- `scripts/run-import.ts` branches on `selectCampaignImporter(plan)`. The legacy output is untouched. `entity validation` was added to the phases whose message is safe to print.
- `campaign-importer.ts`: only `pinStoryToUniverse` was exported. `importCampaign` behaviour is unchanged.

## The exact shape handed to `createUniverse` as private canon
`privateCanonBible = { source_pieces: { [sourcePath]: [{ section, ordinal, markdown }, ...] } }`. Pieces are verbatim, grouped by source path in plan order, with section and ordinal kept. It is passed only when there is at least one private document. Built by `buildPrivateCanonBible`. Other inputs: the plan's `universeOptions` spread as given, `canonBible = buildCampaignCanonBible(publicCanonSources)`, `validationRules = sinks.rules`, plus the usage recorder, budget guard and the story's `modelConfig`.

## Chapter triggers and queues
I reviewed the migrations earlier: no trigger on `chapters` exists. The extraction and memory queues are filled only by the `publish_chapter` RPC, which the configured importer never calls. A direct insert queues nothing. Mocks cannot prove this, so the Manager should confirm against the real database.

## Files changed
- `apps/web/src/lib/import/campaign-importer-configured.ts` (new)
- `apps/web/src/lib/import/campaign-importer-configured.test.ts` (new, 10 tests)
- `apps/web/src/lib/import/campaign-importer.ts` (export only)
- `apps/web/src/lib/import/campaign-supplemental.ts` and `.test.ts`
- `apps/web/src/lib/import/campaign-cli.ts` and `.test.ts`
- `apps/web/src/lib/import/campaign-preflight-config.test.ts` (the stale "refuses writes" assertion now expects a sink plan and no throw; it was the only edit to an existing test, forced by removing the refusal)
- `apps/web/scripts/run-import.ts`

## Checks run
- `npx vitest run src/lib/import`: Test Files 23 passed (23); Tests 262 passed (262).
- `npm run typecheck`: no errors reported.
- `openspec validate campaign-import-config` (project root): "Change 'campaign-import-config' is valid".
- `grep -i -n "hunter\|naruto" apps/web/src/lib/import/campaign-importer-configured.ts`: printed nothing.
- Canary matrix (real preflight, mocked `createUniverse`, `createEntity`, db client, storage): secrets for a whole private file, a private heading, a labelled paragraph, an inline tail, a private list item, a private table row, a configured label, a sheet section and the transcript are absent from the public canon, rule ids and text, entity names and data, chapter prose, archive rows, asset rows and uploads. Each is present in the private bible. The excluded-file secret is in neither. The private image is neither uploaded nor given a row.
- Order and safety tests: target checked before `createUniverse` and again before the pin; ineligible target means no model call and no write; target made ineligible during universe creation means no pin, no entity, no write; unknown type and bad data both fail with no entity write and no model call.
- Chapters: one chapter gives one insert, `current_turn` 1, extraction `complete`, only the pin RPC called. None gives no chapter call and no stories update.
- Separation: the configured importer refuses legacy and no-sink plans; `selectCampaignImporter` routes both ways.
- Legacy tests (`campaign-importer.test.ts` and the rest) pass unedited.

## Failed or skipped
Nothing failed. Skipped by design: no import, database, model, network or build run. I did not write a test that calls `importCampaign` with a configured plan, since `importCampaign` takes contents and not a plan; the separation is enforced by `selectCampaignImporter` and the configured importer's refusal. I did not edit `campaign-importer.test.ts`.

## What the Manager must check in a real local run
- `createUniverse` stores the `source_pieces` shape in its private-data RPC and its compression call writes `usage_log` rows.
- `createEntity` pinned-schema validation, and that `entity_history` gets one row per entity. `historyRows` is inferred from the RPC name, not read back.
- The real `assertUnusedCampaignTarget` against a live story.
- A direct chapter insert and `current_turn` update create no queue rows and no `entity_history` rows.
- The real storage upload (only 5 public images) and `story_import_sources` rows (27 archive sources), and that no private file name filter dropped anything.
- That the public canon bible and rules in the database contain none of the private text.

## Questions for the owner
- `contextPolicy`: the legacy path passes `canon_compression: 'rules_only'`; the configured path passes nothing and uses the engine default. Should it match?
- `table_secret` mapped from the "Secret" heading on two sheets: is it player-visible by intent? (Same question as in the 5b note.)
