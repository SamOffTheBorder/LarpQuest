# Done note: import-polish review fixes

**By:** Codex A (Builder, GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-import-polish-fixes.md`

## Result

Partly done: all three scoped fixes are implemented and their tests pass; full-suite acceptance remains blocked by one failing test in the excluded parallel search work, and independent review is pending.

## What was done

- **F1 root cause:** section-rule generation and canon construction consumed unfiltered source Markdown, while the supplemental source archive persisted originals. The old entity-sheet filter handled heading/line patterns separately and could retain partial private paragraphs. Added one shared `marked` block filter (`apps/web/src/lib/import/private-content.ts`) and used it for entity sheets, validation rules, canon construction before either compression call, and supplemental archive persistence (including direct supplemental sync). Private headings remove their sections; private list items and paragraphs are removed whole; private bold labels suppress following sibling blocks until a label or heading. Empty rule sections produce no rule. The audience-contrast label is discarded while its separate public list item survives. Other marker-containing blocks fail closed. Removal metadata contains source path and public section heading only; a private heading is represented as `[private section]`, without quoting it. The dry run counts sections affected, rather than private blocks. Tests cover each required shape, a contrast label without separate audience items, real canon-exception sinks, compression inputs, archive persistence, and unchanged existing sheet regressions.
- **F2 root cause:** chapter insertion preceded a separately fallible counter write, leaving a chapter above the counter if that write failed. Moved counter advancement before insertion. Read `supabase/migrations/20260905000001_open_turn_counts_chapters.sql` and `20260826000003_publish_chapter_continues.sql`: `open_turn` numbers from actual turn/chapter rows; publication uses `greatest(current_turn, turn_number)`. A counter ahead of the last chapter does not prevent either operation. Fake-database tests assert the counter covers every insert, failed counter writes insert no chapter and permit retry, failed first chapter insertion leaves an advanced counter and permits retry, and the existing gap fixture finishes at 7. The existing guard against importing into a story with chapters remains unchanged; this does not add resumable partial imports.
- **F3 root cause:** deduplication compared normalized display names only; the importer and dry run also had separate cross-file deduplication paths. Added shared structural merging with explicit slash and quoted-parenthetical aliases, transitive alias overlap, and unique single-token character prefixes across files. Ambiguous prefixes stay separate; prefix resolution waits until all reference sources are collected. Explicit alias primary names are retained even when a bare alias occurs first. Aliases are retained in descriptions, the longer description is preserved, and every merge lists kept name, merged name and source paths in the dry run. Collective/location slash names remain intact. Real-source coverage produces one `Tsunade Senju`, no bare `Tsunade`, and one combined `Tobi` entity with `Obito Uchiha` as an alias, following the first explicit alias name in sorted sources.
- Added and checked off tasks 4.1-4.3, added private-content/counter-failure/alias scenarios to the campaign-import delta and a member-visible privacy scenario to the rule-engine delta, and corrected the design's counter ordering.

### Files changed by this round

- New: `apps/web/src/lib/import/private-content.ts`, `private-content.test.ts`, `campaign-supplemental.test.ts`.
- Modified: `apps/web/src/lib/import/entity-sheet-parser.ts`, `universe-builder.ts`, `campaign-supplemental.ts`, `campaign-importer.ts`, `campaign-importer.test.ts`, `entity-block-parser.ts`, `entity-block-parser.test.ts`, `dry-run-report.ts`.
- OpenSpec: `openspec/changes/campaign-import-polish/design.md`, `tasks.md`, `specs/campaign-import/spec.md`, `specs/rule-engine/spec.md`.
- Evidence: this done note; `handoffs/logs/2026-11-22-import-polish-fixes-*.log`; check-only loader `handoffs/logs/import-polish-typescript-loader.cjs`; appended done-note history.

Worked in the authorized existing tree on `docs/interview-showcase`. No commits, campaign-source edits, migrations, database writes, real import, live-place writes, paid calls or file deletions. Existing blocking rule severity and aggregate entities were retained. No project claims ledger was present; completed scope is recorded in OpenSpec tasks 4.1-4.3.

## Checks

Commands below ran from `apps/web` unless stated otherwise. Logs use the prefix `handoffs/logs/2026-11-22-import-polish-fixes-`.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `openspec validate campaign-import-polish` (repo root) | pass, exit 0 | `Change 'campaign-import-polish' is valid`; `openspec.log` |
| `npm test` | fail, exit 1 before tests | Vite config startup: `[plugin externalize-deps] Error: spawn EPERM`; `default-tests.log` |
| Equivalent full suite: `npm test -- --configLoader native --pool threads` | fail, exit 1 | `Test Files 1 failed | 111 passed (112)`; `Tests 1 failed | 1097 passed (1098)`; `tests.log`. Only failure: `src/lib/search/text.test.ts > reading search text > matches rendered text and literal counts for entities`: expected `Other named entities: ©`, received `Other named entities: &copy;`. Search files are expressly excluded and owned by the parallel job. No gateway failure occurred in this run. |
| Targeted import suite with the native loader/thread pool | pass, exit 0 | `Test Files 7 passed (7)`; `Tests 99 passed (99)`; `targeted-tests.log`. Includes private-content, supplemental archive, entity blocks, importer, universe builder, entity sheets and dry-run report tests. |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`, no errors; `typecheck.log` |
| Requested cached-`tsx` dry run | fail, exit 1 before parsing | `Error: spawn EPERM` at esbuild `ensureServiceIsRunning`; `cached-tsx.log` |
| Equivalent read-only dry run using an in-process TypeScript loader | parsed successfully; exit 1 for existing source issues | `dryrun.log`: 46 chapters, 9 sheets, 120 reference entities, 42 rules, 3 private-content sections removed, 24 merges. Zero case-insensitive `GM-private` matches and zero `Scheduled arc` / `FULL LINEAGE MECHANISM` matches in report text. |
| Campaign-specific name scan over changed non-test application files | pass, scan exit 0 | 20 hits, all existing identifiers/comments; no added campaign-name conditionals. `name-scan.log` |
| `git diff --check -- apps/web/src/lib/import` | pass, exit 0 | No whitespace errors; Git printed existing LF-to-CRLF normalization warnings. |
| `npm run build` | skipped, required | Parallel job shares this tree; Manager runs one build after both jobs finish. |

Equivalent dry-run invocation (no database client or model call):

```powershell
node --require ../../handoffs/logs/import-polish-sandbox-user-info.cjs --require ./scripts/server-only-shim.cjs --require ../../handoffs/logs/import-polish-typescript-loader.cjs scripts/dry-run-import.ts
```

The new loader only uses the already-installed TypeScript compiler in-process, because cached `tsx` requires a refused child-process spawn. It does not change application configuration or dependencies.

## Failed or skipped

- Full-suite acceptance is **not clean**: the parallel search test fails with the exact expected/received strings above. Left excluded search code untouched. Manager should obtain that job's correction and rerun the suite.
- Default Vitest startup and cached `tsx` failed with `spawn EPERM`. An intermediate Vitest runner-loader attempt also failed before tests with `ReferenceError: require is not defined` in Vite's nested `picomatch`. Native config loading plus threads executes the tests successfully, exposing the real search failure above.
- Early typechecks found `TS2345: Token[] | undefined` at the blockquote recursion and later `TS7006: Parameter 'item' implicitly has an 'any' type` in audience-list checks. Both were corrected; final typecheck exits 0.
- Dry run exits 1 for the existing 15 chapter issues: missing STATUS in chapters 8, 10, 11, 13-16, 18, 20-23 and 25; chapter 43 retcon/provisional marker; chapter 46 ragged row. Three sheet warnings remain: no Jutsu section for Choji, Ino and Shikamaru. No source data was altered or invented.
- Filtering obeys explicit markers and block boundaries; it preserves unmarked prose, including unmarked lower-case references to scheduled arcs. It does not infer additional secrecy from lore or character names. The exact prohibited marked phrases are absent from the produced real-source rules, canon bundle and report, as tested.
- Build, real import, DB checks, browser walkthrough, paid calls and independent review were skipped as instructed or reserved to other lanes. No self-approval is claimed.

## Questions for the owner

- None introduced. Rule severity and aggregate-entity policy remain the existing deferred owner decisions; neither was changed.

## Review

**Reviewer:** Pending independent Codex B / Manager assignment.
- Builder verification only; no independent review or approval claimed.

## Next

Manager hands these fixes to Codex B for independent review, resolves the parallel search failure through its owning job, then runs the shared production build and any authorized fresh local import. Full-suite acceptance must remain open until that search test passes.

## Fix round 2

**By:** Codex A (Builder)  **Date:** 2026-11-22  **Dispatch:** Manager's follow-up and finding 1 in `handoffs/2026-11-22-done-import-polish-fixes-review.md`.

**Result:** Done within Builder scope; independent re-review is pending. The full suite now passes, superseding round 1's search-test blocker.

**Root cause:** the shared helper applied strict whole-item filtering to sheets, including public parent items whose nested children contained private annotations. It also discarded public paragraph/item prefixes before inline annotations. Existing tests did not protect the affected real relationships.

**Fix:** kept the shared helper and its strict default behavior for rules, canon exceptions, canon bundles and supplemental archives. In sheet mode only, inline annotations retain their public prefix and remove the entire private continuation tail; private nested items can be removed independently of their public parent and siblings. Public child blocks after a parent's inline annotation survive. Private headings still suppress their entire section. Retained original list separators and the legacy sheet blank-line normalization so this does not change public formatting. Replacement text is literal, including `$&`, and cannot reinsert private input through JavaScript replacement expansion.

**Files changed this round:** `apps/web/src/lib/import/private-content.ts`; new `apps/web/src/lib/import/sheet-private-content.test.ts`; this appended section; round-2 logs and comparison scripts under `handoffs/logs/`; done-note history. Existing strict privacy tests were left unchanged. Counter and merge implementations were untouched.

**Tests:** added six cases covering inline paragraph/item prefixes, multiline private tails, nested private children and descendants, public children after a parent's annotation, whole private heading sections, literal replacement syntax, and real Gino/Tamarii fields. Real assertions protect Gino's Sammy Uchiha, Amaya and Hoshiko Amagai relationships, Tamarii's Chiyo Tsurugi relationship, public state prose, and absence of the corresponding private suffixes. The all-nine-sheet comparison additionally asserts exact equality of every relationship key/value and public current-state content against HEAD.

### Remaining differences from Git HEAD, by sheet and field

Used `git show HEAD:apps/web/src/lib/import/entity-sheet-parser.ts` to create the check-only baseline `handoffs/logs/2026-11-22-import-polish-round2-head-sheet.ts`. Both parsers read the same nine untouched real sheets. Comparison code and sanitized results are `2026-11-22-import-polish-round2-compare.cjs` and `-compare.log`; they do not log private source bodies.

| Sheet | Remaining differences |
|---|---|
| `choji.md` | None; entire parsed sheet equals HEAD. |
| `david.md` | None; entire parsed sheet equals HEAD. |
| `gino.md` | `description` and `currentStateNotes`: only the orphan opening punctuation left by the legacy truncation of a standalone private annotation is removed. After removing that orphan punctuation and normalizing the resulting blank lines, both fields equal HEAD exactly. All relationship keys and values equal HEAD exactly. |
| `ino.md` | None; entire parsed sheet equals HEAD. |
| `noah.md` | None; entire parsed sheet equals HEAD. |
| `sammy.md` | None; entire parsed sheet equals HEAD. |
| `shikamaru.md` | None; entire parsed sheet equals HEAD. |
| `tamarii.md` | None; entire parsed sheet equals HEAD. |
| `ty.md` | None; entire parsed sheet equals HEAD. |

### Round-2 checks

Evidence prefix: `handoffs/logs/2026-11-22-import-polish-round2-`. Application commands ran from `apps/web`.

| Check | Real result |
|---|---|
| `openspec validate campaign-import-polish` from repo root | Pass, exit 0: `Change 'campaign-import-polish' is valid`; `openspec.log`. |
| `npm test -- --configLoader native --pool threads` | Pass, exit 0: `Test Files 113 passed (113)`; `Tests 1106 passed (1106)`; `tests.log`. Existing rules/canon/archive tests pass unchanged. No search or gateway failure in this final run. |
| `npm run typecheck` | Pass, exit 0: `> tsc --noEmit`, no diagnostics; `typecheck.log`. |
| `node handoffs/logs/2026-11-22-import-polish-round2-compare.cjs` from repo root | Pass, exit 0: nine sheets compared, eight entirely identical, all relationships and public state content preserved; only Gino's orphan-annotation punctuation differs. |
| Read-only dry run with the existing in-process TypeScript loader | Completed; exit 1 for the same source issues. `dryrun.log`: 46 chapters, 9 sheets, 120 reference entities, 42 rules, 3 sections with private content removed, 24 merges. Zero report matches for `GM-private`, `Scheduled arc` or `FULL LINEAGE MECHANISM`. |

**Failed or skipped:** intermediate comparison probes exposed a missing list separator after trimming an annotated item, then excess blank lines; both were corrected before the final comparison. No final application check fails. The dry run retains its existing 15 chapter issues and three missing-Jutsu sheet warnings, as detailed in round 1. No build, database write, real import, campaign-source edit, migration, search-file edit, paid call or independent self-review was performed.

**Owner questions:** none. **Next:** Manager obtains independent re-review of the sheet-mode repair before promotion; the shared build remains the Manager's step.
