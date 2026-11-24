# Done note: campaign import polish

**By:** Codex A (Builder, GPT-6.1 Sol dispatch allocation)  **Date:** 2026-10-22  **Handoff:** `handoffs/2026-10-22-builder-import-polish.md`

## Result

Done: the six scoped import/page repairs are implemented and verified in the working tree; independent Codex B review and the Manager's fresh import remain pending.

## What was done

- Created and validated `openspec/changes/campaign-import-polish/` with proposal, design, four capability deltas, tasks, and resumable/model-allocation notes before implementation.
- Fixed turn bookkeeping in `apps/web/src/lib/import/campaign-importer.ts`. Root cause: direct chapter inserts bypassed the publication RPC's counter update. Each inserted chapter now advances the counter to the highest imported chapter number, including gaps, before replay. Regression tests cover success and replay failure.
- Fixed extraction bookkeeping in the same importer. Root cause: completed deterministic replay left the insert default `pending` forever with no queue job. Chapters become `complete` after replay succeeds; failed replay does not claim completion. **Memory status remains untouched at its default `pending`; no memory or extraction jobs are enqueued.** No embedding/model calls were added.
- Expanded `entity-block-parser.ts` with warning/section-note rejection, bold definition bullets, Place/Notes and other named roster tables, named groups, inline place definitions, paired-person splitting, and generic collective typing. Root causes: role-bearing H3 headings and narrowly recognized table shapes were the only accepted structures, warning headings matched the role separator, and paired/group rows had no normalization. Code fences are excluded. Generic `Member` tables produce characters even in faction sources; other entries retain their source type unless explicitly collective. Referencing someone else's sheet no longer drops a character such as Gaara. Parenthetical heading variants merge with matching bare names within a file.
- Shared entity source typing between import and dry run; dry-run reference entries now deduplicate across files and include section-rule inventory (`dry-run-report.ts`, `scripts/dry-run-import.ts`).
- Split validation rules at real H2 tokens, preserving nested headings, tables, lists, examples and file preambles (`universe-builder.ts`). Root cause: the builder created one block rule per entire file. IDs derive from file and heading and disambiguate duplicate headings. `source: user` and `severity: block` remain unchanged.
- Read optional root `canon-exceptions.md` (`campaign-folder.ts`) and import each numbered exception as a rule, excluding the subsequent non-numbered unratified section. The raw document is also included in the canon source bundle. **No writes to the `canon_exceptions` suppression table.**
- Grouped Entities by type with headings/counts, ordered Characters, Factions, Locations, then other types. Controlled characters appear first; remaining names are alphabetical. Imported sheets without assigned control use that alphabetical fallback (`entities/page.tsx`, `lib/entity-groups.ts`).
- Rendered rule checks through `renderNarrativeMarkdown` with section titles, retained IDs/severity, collapsible rule bodies, and styled GFM tables/lists/headings (`rules/page.tsx`, `components/rule-markdown.tsx`). Root cause: rule checks were rendered as plain text.
- Made Consistency distinguish imported/unvalidated chapters, other unevaluated chapters, and evaluated clean chapters (`consistency/page.tsx`, `import/imported-chapters.ts`). Root cause: the page filtered everything except flagged reports, making null reports invisible. Import attribution uses the existing story import source ledger and transcript chapter numbers with membership authorization; no reports are fabricated.

### Files changed by this task

- OpenSpec: `openspec/changes/campaign-import-polish/.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md`, and `specs/{campaign-import,entity-state,rule-engine,consistency-report}/spec.md`.
- Import: `apps/web/scripts/dry-run-import.ts`; `apps/web/src/lib/import/{campaign-folder,campaign-importer,dry-run-report,entity-block-parser,universe-builder}.ts` and their `.test.ts` files; new `imported-chapters.ts` and `.test.ts`.
- Pages: `apps/web/src/app/stories/[storyId]/{entities,rules,consistency}/page.tsx`.
- Presentation helpers: new `apps/web/src/lib/entity-groups.ts` and `.test.ts`; new `apps/web/src/components/rule-markdown.tsx` and `.test.ts`; `apps/web/src/lib/markdown/render-narrative.test.ts`.
- This done note and `handoffs/logs/2026-10-22-import-polish-*` evidence, plus the check-only `handoffs/logs/import-polish-sandbox-user-info.cjs` workaround.

Pre-existing importer changes were preserved. The excluded `universes.ts`/`universes.test.ts`, model presets, `.env*`, NarutoLarp sources, and unrelated documentation were not edited. Concurrent chapter-integrated-search edits appeared during this run and were also left untouched. No commit, migration, deletion, real import, database write, live-place write, or paid call was performed.

## Checks

All application commands ran from `apps/web`; full logs are under `handoffs/logs/`.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `openspec validate campaign-import-polish` | pass, exit 0 | `Change 'campaign-import-polish' is valid` — `2026-10-22-import-polish-openspec.log` |
| `npm test` | pass, exit 0 | `Test Files 109 passed (109)`; `Tests 1073 passed (1073)` — `2026-10-22-import-polish-tests.log` |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`, no errors — `2026-10-22-import-polish-typecheck.log` |
| `npm run build` | pass, exit 0 | Production build completed and listed the dynamic Entities, Rules and Consistency routes — `2026-10-22-import-polish-build.log` |
| Original `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts` | failed tooling | `npm error code EACCES`; `FetchError: request to https://registry.npmjs.org/tsx failed` |
| Equivalent cached-`tsx` dry run with sandbox-only profile workaround | completed, exit 1 for source warnings | Before/after logs and coverage comparison below; all requested target entities and 42 rules are shown. This is a read-only parse, with no Supabase client or model call. |
| Highest-turn/extraction regression | pass | Gap fixture imports chapters 1 and 7: `current_turn = 7`; both extraction statuses `complete`; memory statuses remain `pending`; no memory/extraction queue writes. Replay-error fixture leaves extraction `pending` and current turn covering the inserted chapter. |
| Parser, builder, provenance and Markdown regressions | pass | Synthetic and real campaign fixtures cover warning exclusion, paired people, collective types, source coverage, rule boundaries/fences/duplicate IDs, numbered exceptions, membership, safe HTML, GFM tables/lists and entity grouping. |
| Genre/universe-specific conditionals | satisfied by implementation | New discovery and presentation logic uses source structure, type names and generic vocabulary; no campaign-name branches were introduced. |

### Dry-run before / after

| Inventory | Before | After |
|---|---:|---:|
| Chapters | 46 | 46 |
| Character sheets | 9 | 9 |
| Non-sheet/reference entries (CLI's existing label: "Non-character entities") | 69 rows / 62 unique names | 122 unique names |
| Reference types | — | 54 characters, 29 factions, 39 locations |
| Campaign validation rules | 4 whole-file rules | 42: 30 H2 sections + 12 numbered exceptions |
| Explicit skipped headings/rows | 44 | 42 |

Logs: `2026-10-22-import-polish-before.log`, `2026-10-22-import-polish-after.log`, and `2026-10-22-import-polish-coverage.log`. The coverage log lists newly discovered names, removed/split names and every explicit skip. The after inventory plus 9 sheets yields 131 named entities for a successful fresh import.

Now captured:

- Homura Mitokado and Koharu Utatane separately; `The Sound Four / Five` as faction. The warning heading appears only in the skipped/reference section, never as an entity.
- ANBU, Root, the Konoha Council, Military Police Force, Medical Corps and Intelligence Division; the Akatsuki and Seven Ninja Swordsmen group sections.
- The five major hidden villages; minor-village table entries including Otogakure, Amegakure, Takigakure, Kusagakure, Yugakure and Uzushiogakure.
- Otafuku Gate, Daikoku Island, Kannazuki relay station, Nakano river valley farms, the unnamed northeast Fire Country relay station, Training Ground Nine and the sealed Uchiha district; also the Yamanaka flower shop and mission desk.
- Additional named roster entries formerly omitted by table-shape restrictions, including Gaara; the Demon Brothers are a faction and `Missing-nin generally` is skipped as reference prose.

Still skipped or not separately modeled:

- Explicit skips: warning/ruling and general reference headings; Ty and Ino sheet cross-references; the unnamed night-watch chūnin, filed-headband rogues and station-keeper; one placeholder row; `Missing-nin generally`. See the coverage log for all 42 entries.
- Team/Members tables, numbered Beast tables and Blade/Bearer tables are not treated as generic person/place rosters. Names mentioned only in ordinary prose, such as Kōgetsu Street inside a PC hometown bullet, are not independently inferred. PC hometown bullets are excluded from location creation so PCs do not become places.
- Semantic aliases across different source wording are not guessed: for example Tsunade versus Tsunade Senju, and alternate Obito/Tobi forms, can remain distinct source names. This task's coverage count reflects that limit.

## Failed or skipped

- The original `npx` invocation failed on sandbox network/package access. Direct cached `tsx` also failed with `SystemError [ERR_SYSTEM_ERROR]: ... uv_os_get_passwd returned ENOMEM`; an ESM-loader attempt then failed to resolve the extensionless CommonJS imports. Successful equivalent invocation was:

  ```powershell
  node --require ../../handoffs/logs/import-polish-sandbox-user-info.cjs --require ./scripts/server-only-shim.cjs --require C:/Users/blaze/AppData/Local/npm-cache/_npx/fd45a72a545557e9/node_modules/tsx/dist/cjs/index.cjs scripts/dry-run-import.ts
  ```

  The workaround supplies a fallback only when Windows user-info lookup fails and is confined to the check process. Failed attempts remain in `2026-10-22-import-polish-before-{cached,loader,loader-workaround}.log`; no app/runtime configuration was changed.
- Both successful dry-run parses return exit 1 with the same existing source warnings: missing STATUS sections in chapters 8, 10, 11, 13–16, 18, 20–23 and 25; chapter 43 retcon/provisional marker; chapter 46 ragged Tamarii row; missing jutsu sections for Chōji, Ino and Shikamaru. No campaign source was edited or missing data invented.
- Initial typecheck failed with TS2375 (`canonExceptions: string | undefined` under `exactOptionalPropertyTypes`); fixed by omitting the absent optional property. Final typecheck passes.
- Production build passes but retains an existing Sentry warning requesting `onRouterTransitionStart` in `instrumentation-client`; this was outside scope.
- Original GM Reality Check text is not displayed separately: the current chapter parser does not extract it, so the handoff's optional adjudication feature was skipped. Imported chapters explicitly disclose missing validation instead.
- Real import, local/hosted DB verification, re-imported-story browser walkthrough, migrations and paid generation were skipped as required by the handoff. No independent code review was performed by the Builder.

## Questions for the owner

- None. Existing source warnings and alias limits are recorded for the Manager/reviewer; no new decision is needed to review this patch.

## Review

**Reviewer:** Pending Codex B (a different agent than the author).
- No approval or self-review claimed. Findings belong here after independent review.

## Next

Manager hands this implementation and the OpenSpec change to Codex B. After review and any scoped fixes, the Manager can perform the already-authorized fresh local import and owner walkthrough. Keep the prior source warnings visible; no memory queue should be started as part of that import.
