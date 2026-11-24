# Done note: import-polish fixes re-review

**By:** Codex B (Reviewer, GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-import-polish-fixes.md`

## Result

Done: independent review completed; **CHANGES NEEDED** because the shared filter regresses public character-sheet relationships.

## What was done

- Read project/shared instructions, both handoffs, prior findings, Builder evidence, the change's proposal/design/tasks/specs, changed application files, tests and callers.
- Traced rule text, canon compression inputs, member-visible Rules output, universe draft review and supplemental source persistence.
- Ran the full unit suite, typecheck, read-only campaign dry run and independent real-source/block-shape probes. Compared all nine real sheets against the parser from HEAD, whose only working-tree changes are the shared-filter substitution shown by `git diff`.
- Wrote this note and evidence under `handoffs/` only. No application/spec/campaign edits, deletions, database commands, model calls, build, import or live writes. No project claims ledger was found; this note records completion of the review task. OpenSpec implementation checkboxes were left untouched as required by the read-only scope.

## Checks

Commands ran from `apps/web` unless stated otherwise. Evidence prefix: `handoffs/logs/2026-11-22-import-polish-review-`.

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test` | fail, exit 1 before tests | `failed to load config ... vitest.config.mts`; `[plugin externalize-deps] Error: spawn EPERM`. Full output: `default-tests.log`. |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 112 passed (112)`; `Tests 1099 passed (1099)`; duration `2.75s`. Full output: `tests.log`. The earlier parallel search failure is absent from this run. |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. `typecheck.log`. |
| Read-only NarutoLarp dry run | completed, exit 1 for campaign issues | `Chapters parsed: 46`, `Chapter issues: 15`, `Character sheets: 9`, `Non-character entities: 120`, `Private-content sections removed: 3`, `Entity merges: 24`, 42 rules; `Result: issues found — review before writing.` Full output: `dryrun.log`. |
| Independent builder outputs / private fragments / unknown shapes | pass within explicit-marker policy | `probes.cjs` and `probes.log`: no `GM-private` in rules/canon/report; tested fragments of marked scheduled-arc, lineage and concealment passages have no surviving sink. Code, table and blockquote fixtures lose private text and retain adjacent public text. |
| Nine-sheet before/after comparison | fail: public data regression | Six sheets are identical; Gino, Sammy and Tamarii change. Gino loses public relationships including `Sammy Uchiha`, `Amaya`, `Hoshiko Amagai`; Tamarii loses `Chiyo Tsurugi`. `probes.log` records changed fields and removed relationship keys without quoting private bodies. |
| Counter ordering and SQL semantics | pass by source inspection | `campaign-importer.ts:326-329` advances before insert; `20260905000001_open_turn_counts_chapters.sql` numbers from actual turns/chapters, and `20260826000003_publish_chapter_continues.sql` uses `greatest(current_turn, turn_number)`. |
| Structural merge inventory / actual STATUS references | pass for current campaign | All 24 reported merges inspected; no wrong-person merge found. One Tsunade Senju, no bare Tsunade, one Tobi/Obito alias group. Actual STATUS names are the five PCs' full/short names, not dropped reference-entity aliases. |
| Test sensitivity | partly adequate | New block, archive, compression-input, insertion-order and merge assertions would reject the corresponding old behavior. Existing sheet assertions do not protect the public relationship entries lost by this round. Details below. |

Dry-run command (uses the Builder's inspected, in-process TypeScript loader; no database client or generation):

```powershell
node --require ../../handoffs/logs/import-polish-sandbox-user-info.cjs --require ./scripts/server-only-shim.cjs --require ../../handoffs/logs/import-polish-typescript-loader.cjs scripts/dry-run-import.ts
```

Independent probes, from repository root:

```powershell
node handoffs/logs/2026-11-22-import-polish-review-probes.cjs
```

## Failed or skipped

- Default `npm test` cannot start because a Vite dependency-resolution subprocess is refused with `spawn EPERM`; the alternate invocation executes the entire suite successfully.
- The dry run reports 15 existing chapter issues: missing STATUS in 8, 10, 11, 13–16, 18, 20–23 and 25; provisional/retcon content in 43; ragged STATUS row in 46. Three sheet warnings remain for missing Jutsu sections in Choji, Ino and Shikamaru. No campaign data was changed.
- No build, Supabase/database checks, real import, browser walkthrough, real canon compression or paid calls were run, as scoped. Compressed-output safety is checked through the filtered inputs and mocked-call tests, not a live model.
- No graphify graph exists. Generating one would write outside this handoff's allowed evidence scope, so source inspection was used after reading the skill.
- An initial batched read failed at PowerShell parsing of brace-expanded file paths; it was rerun with explicit paths. Exploratory reads also encountered a nonexistent universe route and an unsupported wildcard path; actual callers/migrations were located with `rg` and inspected. These were inspection-command failures, not application failures.

## Questions for the owner

- No new owner decision is needed to repair the regression below. Existing decisions remain deferred: whether all 42 rule sections should block generation, and whether aggregate entities should remain. This review does not change or approve those policies.

## Review

**Reviewer:** Codex B, independently reviewing the Builder's work.

### 1. P2 — fix-now: preserve public character-sheet relationships when generalizing the filter

**Files:** `apps/web/src/lib/import/private-content.ts:35-37`, called by `apps/web/src/lib/import/entity-sheet-parser.ts:261`.

The new list handler removes an entire item if its raw Markdown contains the marker anywhere, including in a nested child. That policy is required for rules and canon-exception blocks, but applying it unchanged to existing character sheets removes public data that the old sheet filter retained before a trailing private annotation. The `sheet` flag currently changes only heading recognition.

Reproduction: compare `parseCharacterSheet` from HEAD and the current tree over all nine files. Gino's `relationships` loses Sammy Uchiha, Amaya and Hoshiko Amagai (plus nested entries formerly parsed as keys); Tamarii loses Chiyo Tsurugi. Sources include `NarutoLarp/entities/characters/gino.md:165-172` and `NarutoLarp/entities/characters/tamarii.md:132-133`. Chiyo's main relationship bullet has no marker itself: a private annotation in its nested pendant bullet removes the parent too. These losses affect persisted structured relationships as well as descriptions. Gino and Tamarii also lose public current-state prose alongside inline private annotations. Six sheets are exactly unchanged; the other three are not.

**Root cause:** replacing the legacy sheet-specific inline filtering with whole-item removal without preserving the sheet's public-content contract. Passing existing tests is insufficient: the real-sheet tests check parseability, pool values, state location/condition and schema shape, but do not assert these relationships survive.

**Required correction:** retain the shared helper and strict rules/canon block policy, while preserving public sheet relationship/current-state content and excluding its private annotations. Add regression assertions for the affected real relationships and public prose, plus absence of their private suffixes. Route this correction through a Builder handoff; no source was edited during review.

### F1 privacy closure, apart from the sheet regression

Marked passages at canon-exceptions lines 58, 94 onward and 114 are removed from checks and the canon source bundle. No tested private fragment survives. Line 113's player-facing item survives. Empty private sections emit no rule. Marker-containing unsupported block shapes fail closed in the inspected implementation and probes. The same helper filters documents before supplemental upsert, including direct supplemental sync. Canon input is filtered before both compression calls; Rules renders the resulting persisted check/compressed values, and universe draft review does not independently load campaign originals.

The rules/canon still contain an **unmarked lower-case** `scheduled arc` reference in public prose. The real-source test deliberately uses a case-sensitive `Scheduled arc` assertion, so it does not establish absence of every case variant or every unmarked spoiler. This is consistent with the explicitly authorized marker policy; it is not evidence of complete semantic secrecy. The report has none of these marker/phrase matches. Metadata lists source paths and public section titles only.

### F2 counter closure and retry limits

No sequential importer failure ordering leaves an inserted chapter above the last successfully written counter: counter failure happens before insertion; insert failure leaves the counter ahead; replay/extraction/supplemental failure leaves it covering existing chapters. The ahead-counter state does not block `open_turn` or publication under the inspected SQL.

Retries after a failure **before the first successful chapter** pass the existing guard. A failure on a later chapter, or after insertion during replay/extraction, still prevents retry through `campaign-importer.ts:225`; that is the existing, explicitly retained non-resumable-import policy, not fixed by this round. Also, first-chapter retries recreate universe/entities already seeded before the failure; the retry tests use `characterSheets: {}` and no reference sources, so they do not establish entity-idempotent recovery. Do not describe this as transaction-safe or resumable importing. Neither limitation reintroduces the scoped counter collision.

### F3 merge closure and references

New alias/prefix merging uses structural spelling/alias evidence and source typing, with no added campaign-name/genre branches. Prefix resolution waits for all reference files and preserves ambiguous names. The real 24-merge list contains expected duplicate rosters, alias normalization and the unique Tsunade prefix merge. Longer descriptions and aliases are retained; source paths are reported. Existing aggregate entries remain unchanged.

Merging happens before entity creation/history replay, so it does not orphan already-created IDs or history rows. The current campaign's replay names resolve only to the unchanged five PC identities. The replay map stores primary names, not aliases (`campaign-importer.ts:296`), so alias-based NPC STATUS resolution is not demonstrated or supported by this change; there is no such row in this campaign.

### Test sensitivity

- Private-content synthetic and real-source cases would reject old unfiltered rule/canon output; archive and mocked compression-call assertions cover separate sinks.
- The fake chapter insert asserts that the counter already covers the inserted number; old insertion-before-update ordering would fail. Both requested first-chapter failure/retry cases and the gap-to-7 case are covered.
- Unique/ambiguous prefix, alias forms, cross-file and real-source merge assertions would reject old duplicate behavior.
- The actual uncovered regression is the sheet relationship/content preservation described in finding 1. A green suite therefore does not justify approval.

**Verdict: CHANGES NEEDED.**

## Next

Manager should hand finding 1 to the Builder, retain the counter/merge fixes, then obtain an independent re-review and rerun the shared checks. The Manager's production build and any authorized fresh local import remain pending. Do not promote on this review.

## Re-review 2

**Reviewer:** Codex B (GPT-6), independently reviewing Builder fix round 2. **Date:** 2026-11-22. **Dispatch:** Manager's follow-up requesting closure of finding 1 and preservation/privacy comparison against HEAD.

**Result:** Done. Finding 1 is closed; no new fix-now findings in the scoped repair. This section supersedes the earlier CHANGES NEEDED verdict for this fix packet. Existing deferred owner policies and nontransactional-import limitations recorded above remain unchanged.

### Findings and answers

1. **Finding 1 closed: every relationship and all public current-state content are preserved.** Independently refreshed the baseline with `git show HEAD:apps/web/src/lib/import/entity-sheet-parser.ts`, then ran my own comparison script over the same nine real sheets. Every relationship map matches HEAD exactly, including keys and values. Eight complete parsed sheets match HEAD exactly. Gino differs only in `description` and `currentStateNotes`, as detailed below. Parse issues also match HEAD for all nine. The previously lost Sammy Uchiha, Amaya, Hoshiko Amagai and Chiyo Tsurugi relationships survive. The sheet-only branch in `private-content.ts` retains the public parent/prefix rather than discarding the whole list item.

2. **No newly exposed private content found in any parsed field of the nine sheets.** The comparison traverses all string-valued fields, including nested relationship values and Jutsu entries: all are marker-free. Nine substantial real inline private suffixes were extracted independently from their marked source lines; none survives in any parsed string field. Eight sheets' complete equality with HEAD, and Gino's exact punctuation-only difference, additionally establish that this repair adds no parsed content relative to HEAD. Independent fixtures passed through `parseCharacterSheet`, rather than just the helper, confirm removal of multiline annotation tails, nested private children and descendants, private headings/subheadings, and paragraph tails. Public siblings and prefixes are covered by the new passing tests. This conclusion concerns explicit private markers and the checked sheets; it does not infer secrecy for unmarked campaign prose.

3. **Strict whole-block policy remains in effect for all requested sinks.** Caller scan of `apps/web/src` and `apps/web/scripts` finds exactly one production call with `true`: `entity-sheet-parser.ts:261`. `universe-builder.ts:114` (canon bundle), `universe-builder.ts:160` (rules and canon exceptions), `campaign-supplemental.ts:55` (archive upsert), and `dry-run-report.ts:128` (removal metadata) all omit the second argument. In the helper, default list removal still returns an empty replacement; prefix retention and sheet whitespace normalization require sheet mode. Independent strict-mode fixtures still discard the entire marked parent/item/paragraph. The unchanged strict privacy, compression-input and supplemental persistence tests pass in the full suite. Rerunning my earlier real-source sink probes finds no marker or tested marked private fragment in checks, canon or report; the previously noted unmarked lower-case `scheduled arc` reference remains unchanged.

4. **Builder's Gino claim verified exactly.** For each of `description` and `currentStateNotes`, an independently computed common-prefix/common-suffix diff is `removed: "*(\n\n"`, `added: ""`. Removing that orphan annotation opener and its blank lines from the HEAD field yields the current field exactly. There is no changed public wording or relationship value. Every other Gino field equals HEAD.

### Checks and evidence

All evidence is under `handoffs/logs/` with prefix `2026-11-22-import-polish-review2-`. No application, spec or campaign files were written. The new evidence harness uses the existing in-process TypeScript loader and performs no database or model calls.

| Check | Result | Real output / evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files 113 passed (113)`; `Tests 1106 passed (1106)`; duration `3.40s`. `tests.log`. |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. `typecheck.log`. |
| Independent nine-sheet HEAD comparison and parsed-field privacy probes | pass, exit 0 | `node handoffs/logs/2026-11-22-import-polish-review2-probes.cjs`; summary `{"comparedSheets":9,"checkedPrivateSuffixes":9,"result":"PASS"}`. Per-sheet field comparisons, exact Gino diff and four synthetic parsed-field/strict-mode checks are in `probes.log`; source is `probes.cjs`. Baseline: `head-sheet.ts`. |
| Rerun earlier independent sheet/sink/block probes | pass, exit 0 | `node handoffs/logs/2026-11-22-import-polish-review-probes.cjs`; `sinks.log`. All nine sheets marker-free; no removed relationship keys; tested marked fragments absent from checks/canon/report; code/table/blockquote probes still fail closed. |
| Production caller audit | pass | `callers.log`; only the entity-sheet parser opts into sheet mode. |
| Scope | unchanged | Fix-round application changes are limited to `private-content.ts` and new `sheet-private-content.test.ts`; entity-sheet integration and strict callers inspected. No reason to widen the review. |

**Failed or skipped:** No requested check failed or was blocked in this re-review. Default-loader tests were not rerun because the Manager explicitly requested the working native-loader/thread-pool invocation. No build, database commands, real import, campaign/source/spec edits or paid calls were performed. The Manager's build and promotion steps remain outside this review.

**Owner questions:** None introduced; previously deferred rule-severity and aggregate-entity policies remain with the owner.

**Next:** Manager may close this fix review and run the reserved shared build before any authorized fresh local import. This review does not perform promotion or clear a separate owner gate.

**Verdict: APPROVE.**
