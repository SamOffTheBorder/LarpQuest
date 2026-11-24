## 1. Builder job 1 — Configuration, preflight contract and CLI safety (about 90 minutes)

**Depends on:** Manager review of these artifacts and release of the current import-script claim. No implementation has started. All work is in an isolated branch/copy. No import/DB/model invocation. Do not release intermediate configured write functionality before job 2 audience integration.

**May touch:**

- New `apps/web/src/lib/import/campaign-import-config.ts`, `campaign-plan-types.ts`, `campaign-cli.ts` and corresponding new tests.
- New `campaign-preflight.ts`: exported plan facade, configuration/selection validation, public chapter validation, payload validation and reserved audience integration boundary; `campaign-preflight-config.test.ts`.
- `campaign-folder.ts`: config discovery/exclusion/external-rule loading and signatures/options only; leave audience content transformation to job 2.
- `campaign-importer.ts`: owner/virgin-target checks, configured universe/schema/progression/resolution option resolution, prepared-plan input acceptance and count reporting only. Do not edit entity-description extraction, private-canon assembly or supplemental source/image payload construction reserved for job 2.
- `universe-builder.ts`: configuration-derived universe options and severity-override helper only, with existing legacy exports/ID generator unchanged. Audience source composition is job 2's separate block.
- `chapter-parser.ts`: optional configured empty/malformed-header validation, leaving default behavior pinned.
- `scripts/run-import.ts`, `scripts/dry-run-import.ts`: CLI parsing, config discovery, shared preflight invocation, locality guard, defaults and safe final diagnostics. Script logic is owned by this job; jobs 2/3 use the plan interface without revisiting flags or setup.
- New dedicated `campaign-config-import.test.ts`, `campaign-cli.test.ts`, `campaign-target-eligibility.test.ts`, `campaign-empty-transcript.test.ts` (use script helper mocks; no real subprocess DB/model work).
- This change's task checkboxes only, plus the separately dispatched job's own done note if its handoff authorizes it.

**Frozen interfaces / ownership:** `CampaignImportConfig`, `SourcePartition`, `PreparedCampaignImport`, `preflightCampaign`, explicit configured parser options, plan diagnostics/counts and supplied-vs-created target flag are defined in job 1. Keep helpers narrow and concrete, not a generic plugin registry. Job 1 owns config/CLI/target/model-option logic; job 2 owns the distinct audience-composition function and payload producers. If a typed audience stub is necessary for a compilable intermediate branch, it must fail closed with `configured_audience_not_ready`; reserve only its body for job 2, not job 1's validation/CLI logic. This intentional handoff seam is not a working privacy implementation. Job 3 owns configured heading parser bodies and campaign data. No two jobs implement or rework the same behavior block; an interface change must return through Manager rather than concurrent edits.

- [ ] 1.1 Implement strict version-1 Zod config with all settled fields in design decision 1; validate registries/settings/schema, selectors/external realpaths, source IDs and severity keys. Pin absent-config Naruto mapping/selection/rule/report behavior with real existing fixtures. Unknown selected config must fail, never fallback.
- [ ] 1.2 Establish shared readonly plan and source/config digests; load/exclude selected original bytes once, explicitly load external rules, distinguish intended sink counts from write-time checks. Wire dry/write to one preflight; expose configured parser/partition seams for later jobs without widening engine responsibilities.
- [ ] 1.3 Implement configured allowEmptyTranscript and malformed-header validation: expected 0 chapters exits 0; real malformed chapter-looking headings still fail; inline/fenced examples are not chapters. No new chapters, replay diffs, turns or current_turn change on empty plans.
- [ ] 1.4 Add CLI flags/argument validation and parsed-loopback guard, including IPv4/IPv6/localhost, host lookalikes and credential rejection; explicit --allow-remote bypasses locality only. Check owner and virgin target (ever pin/chapter/entity/turn/current_turn) before calls/writes and again at pin boundary, preserving protected first-pin RPC.
- [ ] 1.5 Resolve configured universe inputs and stable-ID severity overrides without universe/genre/media branches. Apply configured story defaults through existing createStory/mode-setting functions only for script-created stories. Preserve supplied target title/models/turn settings. Keep summarizer/story config/budget/Zod/usage flow; no new AI call site or provider choice.
- [ ] 1.6 Record actual confirmed per-table writes and failure phase/IDs with unknown counts labeled unknown. Test that invalid config/locality/ineligible target produces no creation/compression/write calls. Run focused tests and typecheck; report real output and known no-migration concurrency limit. Return interface map for job 2.

**Acceptance:** malformed config/source/flags fail without side effects; missing implicit config preserves legacy fixture outputs; intentional empty case and malformed case differ; default application differs for created/supplied targets; all target refusal cases and locality variants tested; no schema migration, package addition or runtime service call. A fail-closed intermediate configured-audience seam is acceptable for this job only and must be recorded as pending job 2, never called complete configured import support.

## 2. Builder job 2 — One audience split and private source preservation (about 90 minutes)

**Depends on:** job 1 interface handoff and independent review of its safety/config behavior. Do not change its settled JSON/CLI/guard semantics to simplify privacy.

**May touch:**

- New `apps/web/src/lib/import/campaign-audience.ts`, `campaign-audience.test.ts`, `campaign-audience-sinks.test.ts`, `campaign-private-documents.test.ts`.
- `campaign-preflight.ts`: reserved configured audience-composition body/imports and sink-plan construction only, consuming job 1's validation/interfaces; no config/target/CLI rewrites.
- `private-content.ts`: shared token helpers only if necessary; keep legacy exported output identical. Prefer a new configured splitter using existing Marked, so unrelated legacy callers do not change.
- `campaign-importer.ts`: configured public/private canon assembly, planned public entity data/history inputs and supplemental archive/image payload consumption, and missing-compression-result failure check only. Do not touch job 1's target/options/count/default blocks.
- `universe-builder.ts`: configured public/private source composition/section derivation only; preserve job 1's config-resolution/severity helper and stable IDs.
- `public-archive.ts`, `campaign-supplemental.ts`: configured already-partitioned source/asset consumption and publicArchive overrides only; preserve no-config behavior.
- `dry-run-report.ts`: configured sink manifest/private-path-only rendering and safe diagnostics. Legacy output stays pinned. No script flag changes.
- `campaign-folder.ts`: optional asset audience read-avoidance in the reserved asset-collection block only if required; no source path/config-loader rewrites.
- This change's checkboxes and separately authorized done note only. No engine/UI/migration/DB fixture execution.

- [ ] 2.1 Implement ordered exclusion → whole-file privacy → structural GM-private/configured-label partition with complementary private documents and source/section provenance. Cover leading file banners, arbitrary-depth headings, paragraphs, inline tails, lists/continuations, bold-label blocks, audience contrast, nested quotes and literal examples. Private table rows must not erase public rows; private headers fail closed for the table.
- [ ] 2.2 Build all configured rule/canon/entity/history/archive/image payloads from the one partition; remove the intermediate fail-closed seam if used. Allow approved publicArchive paths despite private-filename cross-references without overriding marked/private/excluded content. Preserve external public-rule identity and stable campaign IDs; no whole private NPC file becomes entities/history.
- [ ] 2.3 Preserve exact selected private Markdown and section/path metadata via existing privateCanonBible/createUniverse/private-version persistence and first-pin entitlement. Keep public/private compression disjoint, required-output failures explicit, no private headings in public IDs/logs. Retain numbered canon-exception policy and do not write canon_exceptions tables.
- [ ] 2.4 Filter excluded and private assets before upload/metadata; omit private image bytes with safe path diagnostic because no GM-only asset store exists here. Report selected/excluded/private/public sources and assets, all intended sink counts and full public entity manifest; private documents are paths/counts only.
- [ ] 2.5 Add syntax-by-sink canary matrix below using mocks/pure plans. Verify exact private preservation as well as absence from public payloads, no private rule IDs, unchanged legacy outputs and correct public links/table retention. Run focused tests/typecheck, recording real outputs; no real database/model/import invocation.

**Canary acceptance matrix:** every row must be observed in the private document complement and absent from public canon compression input, rule checks/IDs, entity `data`, mocked creation-history payload, source archive upsert and dry-run diagnostics. Asset rows additionally assert upload/ledger calls; excluded sources must be absent even privately. Use distinct text for every row so stripping only “GM-private” cannot accidentally pass:

| Syntax/source | Public content that must remain | Private/excluded content treatment |
|---|---|---|
| Whole-file path and leading banner | Unrelated public file | Entire private file, not just banner, retained privately |
| Private H2/H4 descendants | Following equal-depth public section | Heading/body private only |
| Labeled paragraph and inline tail | Safe prefix/next peer block | Exact private complementary text retained |
| List item and continuation/nested item | Public sibling | Private ownership retained correctly |
| Table data row with private cell | Header/separator/other rows | Private row only; full public ladder survives |
| Bold label / added private label | Public peer facts | Next, if nobody interferes content private |
| Blockquote / audience contrast / code example | Safe public quote/example structure | No private literal leaks or fake headings |
| publicArchive cross-reference | STATE/rules/public canon-exceptions | Actual private fragments still removed |
| Excluded derivative source/image | Selected originals | No public/private/upload/ledger sink |
| Private image and public image | Public image object/metadata | Private image omitted with path-only diagnostic |

**Reviewer check:** inspect actual sink arguments, not just shared helper output. Existing RLS is reused, not runtime-proven by mocks; Manager runs any later local role/pin checks separately. No raw-doc screen, private entity field or image-store workaround.

## 3. Builder job 3 — Heading entities, campaign configuration and offline manifest (about 90 minutes)

**Depends on:** reviewed jobs 1/2; configured preflight and audience partition must be working, with no stub. The entire change stays unpromoted pending Manager manifest review.

**May touch:**

- `apps/web/src/lib/import/entity-block-parser.ts`: configured heading/type/provenance parsing mode and its local helpers only, using job 1 options; corresponding `entity-block-parser.test.ts` configured cases while leaving legacy cases intact.
- New `apps/web/src/lib/import/campaign-config-hxh.test.ts` for campaign config/schema/audience/severity/manifest integration, using pure/mock operations.
- `HunterXHunterLarp/storyforge-import.json` only in the campaign folder. No other campaign Markdown, images or tools edits and no prepared folder.
- `handoffs/evidence/hxh-import/dry-run-campaign-import-config-2026-11-23.txt` and optional adjacent JSON manifest with the same stem, generated only by offline dry-run and containing public manifest/private paths without private text.
- This change's task checkboxes and separately authorized done note. No further importer/CLI/engine/AI/schema edits; interface insufficiency returns to Manager.

- [ ] 3.1 Recognize tagged numbered H2 entries and tagged H3 people, preserving public source/headings/tag/number provenance in schema-compatible description data while cleaning display names. Source-declared location/faction type wins; character-source exact configured collectiveHeadings becomes faction. Do not hardcode campaign facts or infer a person's type from The/plural alone. Retain structural alias/aggregate/reference handling and report ambiguous/skipped entries.
- [x] 3.2 Author the campaign-owned JSON with all approved decisions in design decision 8, including all-optional sheet fields, private/excluded/publicArchive paths, explicit external v2 rules, collective-heading data, world settings and four exact log overrides. Other 45 campaign sections warn, zero campaign block; extra universal rules count separately. Original private NPCs remain documents. No model strings in config.
- [ ] 3.3 Test HxH default discovery on the original folder and schema validation with zero sheets: all required PC fields present/optional; rules 4 log/45 warn for four originals; extra-source rules separate; no ratified fenced example; public entities/source manifest has no private NPCs/sections or excluded generated/smoke-test assets. Validate 25 numbered places and 16 numbered faction entries without guessed canon-person totals; explicitly report the Verrow Reach region and canon collectives/paired entries for Manager approval.
- [ ] 3.4 Run only the offline dry-run CLI from apps/web, saving real stdout/exit code and complete name/type/source/rule/sink manifest under the scoped evidence path. Command: `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts ../../HunterXHunterLarp` (implicit campaign config). It must exit 0 and report 0 chapters; no model/network/DB/asset upload may occur. Report any failure, do not run write import to diagnose it.
- [ ] 3.5 Run focused configured/legacy tests, full `npm test` and `npm run typecheck` from apps/web, and `openspec validate campaign-import-config`. Record real output, including concurrent-work failures; do not claim app build/DB/bridge/privacy runtime proof. Manager separately authorizes build/runtime checks. Return manifest for Manager name/type/count approval before any import and request independent different-author/model review of the complete change.

**Acceptance:** JSON is the sole campaign-specific behavior input; exact all-optional schema/settings and source audience choices; public-only entity descriptions/history; 0 chapters/PC sheets; unchanged legacy fixtures; saved offline manifest complete and safe. No import/DB/models/build/deploy/cleanup or migration. These checkboxes being complete does not clear Manager's execution/promotion decision.

## 5. Added 2026-11-23: character sheets and played chapters (design decision 9)

- [ ] 5.1 Configuration field `sources.characterSheets` with load-time validation of every mapped field against the configured schema; pure sheet module and tests for every scenario of "Configured character sheets become character entities".
- [ ] 5.2 Hunter x Hunter configuration: the sheet mapping and the four added optional text fields; its test asserts the mapping, and that the four real sheets yield four entities with no unmapped section.
- [ ] 5.3 Sheet entities and configured chapters in the plan and the dry-run manifest (names, types, source paths, unmapped sections; chapter numbers and titles).
- [ ] 5.4 Write path: sheet entities created from the plan; configured chapters inserted as published prose with current turn set, no replay, no queued work; legacy replay pinned unchanged.

## 4. Review allocation and resume checkpoint

This section schedules review/close work, not a fourth builder job. The three builder jobs above are sequential and each estimate is about 90 minutes; any task remains below the project two-hour chunk limit. Overrun or an engine/migration requirement returns to Manager with evidence rather than being silently added.

- [ ] 4.1 Manager assigns current Codex Builder for each job and an independent different author/model for review, retaining Claude Opus 5.5 Manager acceptance. Lighter current Sonnet assistance is limited to bounded data/fixtures and never sole privacy approval. No model delegation has occurred in spec authoring.
- [ ] 4.2 Reviewer checks source selection/realpath boundaries, syntax-by-sink canaries including history/assets, exact raw private preservation, legacy output pins, target/locality/default semantics, role/pin reuse and failure accounting. Compare implementation against every spec scenario and final HxH manifest. Record static vs runtime evidence separately.
- [ ] 4.3 Manager approves names/types/counts and single-writer staging constraints, then separately decides local import/model calls; no migration, raw-doc UI or private image preservation is included. Retire a failed target without deleting data; never claim archive revokes historical readers.

Resume: read dispatch handoff, proposal/design/spec and `openspec status --change campaign-import-config --json`, then first unchecked task in the authorized job. Preserve completed artifacts/checks across model switch. Switch/escalate on usage exhaustion, privacy ambiguity, interface conflict, inability to retain legacy fixture outputs or any needed migration. Current stage is spec complete pending validation/Manager review; implementation tasks intentionally unchecked.
