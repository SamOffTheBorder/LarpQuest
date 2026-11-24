# Done note: GM-only review fixes

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gm-only-review-fixes.md`

## Result
Partly done: F1, F3, F4, F5 and F6 are implemented with passing scoped regressions; full-suite acceptance fails in other active jobs, and SQL execution remains the Manager's step.

## What was done

Worked in the existing non-production branch `docs/interview-showcase`. Claimed this packet in `handoffs/STATUS.md`; claim retained pending Manager review/close. No commits, filesystem deletes, live/hosted writes, model/provider calls, real imports, builds or Supabase commands. Applied migration `20261122000002` and ownership-transfer function were not edited. No narrator, Gatekeeper or image prompt changes; no `apps/web/src/lib/ai/` writes. Existing unrelated edits were preserved.

### F1: private source entitlement and creation authorization

Root cause: any caller-created story pin plus owner/GM membership granted private source access; service reads lacked an independent entitlement check, and creation resolved arbitrary source IDs using the service role.

- Added `supabase/migrations/20261122000003_private_universe_entitlement.sql`: story branch now joins universes and requires `s.owner_id = u.owner_id`; universe-owner branch, grants/revokes and `search_path` are unchanged.
- `apps/web/src/lib/engine/private-universe.ts`: one trusted loader checks the current story pin and current source/story owners before private reads. Denied stories behave as absent private rows. Schema publishing uses the same loader with verified source ownership. Rules additionally retains session RLS and checks the particular story, preventing entitlement from another owned story from granting this story private content.
- Callers updated in `engine/turns.ts`, `engine/schema-editing.ts`, and `app/stories/[storyId]/rules/page.tsx`. Gatekeeper and validator consume the entitled turn context. Consistency reads chapter flags by story role, not private universe rows; its existing policy is unchanged.
- `engine/stories.ts`: session universe SELECT checks the existing owner/public/source-membership RLS before service-role pinning; unreadable IDs raise `UniverseNotFoundError` before story/membership writes. Blank creation (`app/stories/new/actions.ts`) and premise finalization (`engine/premise.ts:480`) already call `createStory`; no second creation implementation exists to patch.
- Extended `supabase/tests/gm_only_rule_visibility.sql`: actual attacker-created same-version story, same-version unrelated owner/GM denial, spectator, formerly authorized GM whose membership is retired to an unpinned fixture (no DELETE), trusted source-owner story GM allowed at its exact pin, source owner all versions allowed, and ownership-transfer revocation. Existing chapter-flag role tests and clone checks remain.
- Tests: `F1 denies a self-owned pin and revokes inheritance immediately after transfer`, missing/mismatched/ownerless cases, schema owner/absent-row handling and read failure propagation in `engine/private-universe.test.ts`; `F1 refuses an unreadable source before creating a story or owner membership` in `engine/stories.test.ts`. Updated turn fake to supply actual story/universe ownership. First red run: **4 failed / 13 passed** across 2 files, including the attacker pin and creation refusal; see `logs/2026-11-22-gm-fixes-f1-before.log`.

### F4: private source cross-references

Root cause: archive omission recognized both private basenames but only GM.md references. `import/public-archive.ts` now applies the same complete known private source set (`GM.md`, `canon-exceptions.md`, case-insensitive, including nested path references) to source paths and reference text. No campaign phrases are used.

Test: `F4 omits documents referencing any known private source` in `import/review-fixes.test.ts`, using the review's canon-exceptions cross-reference fixture. The red importer run confirmed this failure before the archive fix.

### F5: structural aggregates and ambiguity

Root cause: counted names plus comma-separated descriptions, and list-shaped names alone, were treated as proof of aggregates. `import/entity-block-parser.ts` now requires literal same-type entries that exist independently before dropping inline/list labels; the existing same-type heading/table structural test remains. Factions with character rosters remain. Ambiguous entries stay and produce a deduplicated `possibleAggregates` inventory, rendered with source paths by `import/dry-run-report.ts`. No name-based exception was added.

Tests: `F5 keeps a counted named guild whose comma list names people`, `F5 keeps ambiguous collection descriptions and reports their source` in `import/review-fixes.test.ts`; `F5 drops a literal same-type inline roster only when its entries exist independently` in `entity-block-parser.test.ts`. The guild and missing ambiguity report both failed before fixes. Updated only the earlier aggregate expectations that contradicted the binding decision: unsupported inline/list collections are now kept, including the real Five Great Shinobi Villages and multi-land entry. Existing legacy rule/no-private-row tests were untouched.

### F6: dry-run visibility and traceability

Root cause: report mapping discarded rule visibility and the skipped-block formatter discarded source paths. `import/dry-run-report.ts` retains optional visibility, defaults missing visibility to members for counts, prints counts by both severity and visibility, and prints each skip's source path/reason.

Test: `F6 preserves visibility and prints audience, severity, skipped source and reason` in `import/review-fixes.test.ts`. It failed before the implementation because private rules appeared member-visible. Red import log: **4 failed / 4 tests** (`logs/2026-11-22-gm-fixes-import-before.log`). A later fixture-order-only assertion was corrected to sort audiences, because builder ordering is not part of this requirement.

### F3: canon in both validator audiences (implemented last)

Root cause: a combined canon string plus privateContext boolean removed public canon from member checks and skipped canon-only private validation.

- `engine/turns.ts` keeps public/private canon separate through context assembly and passes them separately to validation; narrator/Gatekeeper retain their existing combined context. Empty private rows activate neither private validation nor private proposal handling.
- `engine/validator.ts` member batch always gets public canon. Private rules or private canon trigger the second batch over private rules plus `standard.canon_contradiction`, the standard check that consumes canon, with combined canon. Every second-batch flag is marked GM-only before the existing generic/detail split, including standard-rule flags; suppression and configured severity remain intact.
- Re-read the current validator before editing; preserved `ai/validator-call.ts`'s exported `buildValidatorPrompt` and its input/output construction. No prompt baseline text was changed. The separate prompt-extraction acceptance tests still pass.
- Tests in `engine/validator-audiences.test.ts`: `F3 validates public canon and private-only canon in separate audiences`, `F3 retains public canon with private rules and classifies the entire second batch privately`, and `F3 empty private context behaves as legacy with one public canon batch`.
- Initial F3 test invocation hit missing environment setup in the new test, not an application failure; fixed by mocking the server dependency. Then temporarily restored only the pre-fix batch-selection/evaluation logic, ran the final regressions and restored the implementation bytes in a finally block. **2 failed / 1 passed**, with one call instead of two for private-canon-only input and missing PUBLIC_CANON on the member call with private rules (`logs/2026-11-22-gm-fixes-f3-red-canon.log`). An intermediate red run separately caught missing private classification (`f3-red.log`).

Updated `docs/docs/architecture/validation-gatekeeping.md` and the gm-only change design/spec/tasks with ownership inheritance, creation refusal, ownership transfer, empty rows and canon-only validation. Updated campaign-import-polish design/tasks and campaign-import/rule-engine specifications for ambiguity and report metadata. No semantic-prose disclosure guarantee was added; F7 remains outside this packet.

## Checks

| Check (from handoff) | Result | Output or evidence |
|---|---|---|
| Named red tests for F1/F3/F4/F5/F6 | PASS | Red logs described above; scoped final run passes all of them. SQL assertions authored but not executed. |
| Scoped engine/import tests | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 257 passed (257)`; `logs/2026-11-22-gm-fixes-scoped-final.log`. Includes stories, turns, validator, universes, schema editing, visibility and all import tests. |
| Full `npm test -- --configLoader native --pool threads` | FAIL, exit 1 | Latest full run: `Test Files 2 failed / 121 passed (123)`; `Tests 33 failed / 1246 passed (1279)`. Failures in `src/lib/ai/model-bakeoff.test.ts` (27) and `src/app/stories/[storyId]/settings-actions.test.ts` (6), outside scope. `logs/2026-11-22-gm-fixes-tests-final.log`. |
| `npm run typecheck` | PASS, exit 0 | `> tsc --noEmit`, no diagnostics; `logs/2026-11-22-gm-fixes-typecheck-final.log`. |
| Existing production prompt extraction checks | PASS, exit 0 | `2 passed / 28 skipped (30)` with `-t 'current production prompt extraction'`; skipped tests excluded by that name filter, not silently passing. `logs/2026-11-22-gm-fixes-prompt-extraction.log`. |
| Required dry-run command | FAIL, exit 1 for existing source issues | Parsing completed: 46 chapters, 15 chapter issues, 9 sheets, 120 non-character entities, 24 merges, 42 rules, 3 private-section removals. Source issues listed below. `logs/2026-11-22-gm-fixes-dryrun-final.log`. |
| Rule counts | PASS | block 12; warn 30; log 0; members 30; gm 12. |
| Actual-source phrase check | PASS, exit 0 | `memberRules: 0 prohibited phrase matches`; `publicCanon: 0 prohibited phrase matches`; `memberArchive: 0 prohibited phrase matches`; 30 member/12 GM rules and 6 archive documents. `logs/2026-11-22-gm-fixes-source-check.cjs` and `.log`. Checks `Senju father`, `eye arc`, `SA-1` case-insensitively. |
| `npx --no-install openspec validate gm-only-rule-visibility` | PASS, exit 0 | `Change 'gm-only-rule-visibility' is valid`; `logs/2026-11-22-gm-fixes-spec-gm-final.log`. |
| `npx --no-install openspec validate campaign-import-polish` | PASS, exit 0 | `Change 'campaign-import-polish' is valid`; `logs/2026-11-22-gm-fixes-spec-import-final.log`. |
| Genre/universe/media branching | PASS, scoped implementation check | New conditions concern ownership, pins, visibility, rule IDs and generic document/entity structure; no campaign-specific engine branch. |
| SQL, RLS coverage/advisors, builds, real import, network/provider calls | SKIPPED | Excluded by handoff. New migration is unapplied. Independent review not performed by Builder. |

All app checks ran from `apps/web`. Dry-run command (unchanged from review):

```powershell
node --require ../../handoffs/logs/import-polish-sandbox-user-info.cjs --require ./scripts/server-only-shim.cjs --require ../../handoffs/logs/import-polish-typescript-loader.cjs scripts/dry-run-import.ts
```

Read-only source phrase check, from repository root:

```powershell
node handoffs/logs/2026-11-22-gm-fixes-source-check.cjs
```

Aggregate skips, exact final dry-run records (6):

```text
  Konoha's Major Clans — entities/factions.md — aggregate-same-type-roster
  Minor Villages and Countries — entities/locations.md — aggregate-same-type-roster
  Konoha Leadership — entities/npcs/allies.md — aggregate-same-type-roster
  Jōnin Sensei & Instructors — entities/npcs/allies.md — aggregate-same-type-roster
  Allied-Village Figures — entities/npcs/allies.md — aggregate-same-type-roster
  Original NPCs (this campaign) — entities/npcs/allies.md — aggregate-same-type-roster
```

Ambiguity inventory, exact final dry-run records:

```text
Possible aggregate, kept: 15
  Five Great Shinobi Villages | entities/factions.md
  Medical Corps | entities/factions.md
  The Seven Ninja Swordsmen of the Mist | entities/factions.md
  Nakano river valley farms | entities/locations.md
  Training Grounds (numbered) | entities/locations.md
  The village gates | entities/locations.md
  Clan compounds | entities/locations.md
  Otogakure (Sound) — Land of Rice Fields | entities/locations.md
  Takigakure (Waterfall) — Land of Waterfalls | entities/locations.md
  Kusagakure (Grass) — Land of Grass | entities/locations.md
  Uzushiogakure (Whirlpool) — Land of Whirlpools | entities/locations.md
  Land of Waves | entities/locations.md
  Land of Snow / Land of Iron / Land of Birds / Land of Tea / Land of Bears and others | entities/locations.md
  Land of Fire (Hi no Kuni) | entities/locations.md
  The Demon Brothers | entities/npcs/antagonists.md
```

The member archive count drops from 13 to 6 because canon-exceptions cross-references are now treated as private-source references. Original documents remain intact. Two previously skipped inline/list collections remain as ambiguous entities because this source does not independently define their same-type entries in those files; no guessed exception or silent data loss.

## Failed or skipped

- Latest full suite fails in the active, excluded bake-off/model-settings work. Representative real output: `expected ... to have a length of 24 but got 25` in `scripts/model-bakeoff.test.ts:92` (loaded by the src test), and `expected 'openrouter/free' to be 'custom/explicit'` in `settings-actions.test.ts:111`. No repair attempted outside scope. The earlier full run also caught image tests mid-edit and our missing turn-context return fields/new test environment setup; our two issues were repaired, and image failures were absent on the later full run. Preserve both full logs as evidence, not a claim that earlier checks passed.
- Dry run retains existing chapter source problems: missing STATUS in 8, 10, 11, 13?16, 18, 20?23 and 25; retcon/provisional marker in 43; ragged STATUS row in 46. Choji/Ino/Shikamaru retain missing-Jutsu warnings. No campaign edits made.
- SQL execution is deliberately skipped: no Docker in this sandbox and all Supabase commands prohibited by handoff. Runtime policy claims still require Manager execution. The removed-member case retires a real authorized membership to an unpinned fixture instead of deleting it, honoring no-deletes.
- Two exploratory Next documentation paths were wrong before reading the actual installed use-server/cookies guides. One initial PowerShell rg command used unsupported brace syntax, one patch attempt ran from the app directory and found no root-relative SQL file, one parser read hit the Windows default encoding before explicit UTF-8 was used, and one test invocation had a root-relative log-path error. These were corrected; none is counted as application validation. No index build or paid graph extraction was needed for this bounded implementation.

Manager commands, **not executed here**, from repository root against local only:

```powershell
npx --no-install supabase migration up --local
Get-Content -Raw supabase/tests/gm_only_rule_visibility.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
Get-Content -Raw supabase/tests/rls_coverage.sql | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres
```

Expected test notice after applying migration 000003: `gm_only_rule_visibility.sql: all assertions passed`. New migration replaces only the entitlement helper. Keep the applied 000002 unchanged; do not reset the database. Hosted promotion requires owner approval.

## Questions for the owner

None newly raised by these five fixes. F7's semantic disclosure policy remains with Manager/owner under the review's existing question; it was not decided here. F2 remains the image job's responsibility.

## Review

**Reviewer:** Pending independent reviewer (different author/model).
- No Builder approval or self-review offered. Manager should dispatch independent review of this packet and execute local SQL before promotion.

## Next

Manager applies migration 000003 locally, runs the SQL/RLS tests, obtains independent re-review of F1/F3/F4/F5/F6 and reruns the full suite after the other jobs settle. Scoped implementation is complete; full-suite and database acceptance remain open. Claims remain for Manager close. No gate was cleared.
