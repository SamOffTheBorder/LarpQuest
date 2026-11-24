# Done note: campaign import config 2a

**By:** Codex Builder  **Date:** 2026-11-23  **Handoff:** handoffs/2026-11-23-builder-campaign-import-config-2a.md

## Result
Partly done: the pure splitter and focused tests are in place, but typecheck fails in out-of-scope scripts and the limitations below need resolution and independent privacy review before wiring.

## What was done
- Exported `splitCampaignAudience(sources: Record<string, string>, config: CampaignImportConfig): SourcePartition` in `apps/web/src/lib/import/campaign-audience.ts:5`; output type is `apps/web/src/lib/import/campaign-plan-types.ts:6`, unchanged.
- Added focused and real-source tests in `apps/web/src/lib/import/campaign-audience.test.ts`.
- Exclusion precedes whole-file private selection; a leading GM-private banner also makes a file private.
- ATX headings starting with a private label own lines until an equal or shallower heading; `section` is the latest public heading, or `(preamble)`.
- Labelled list items own indented continuation and nested lines until a peer or unindented block.
- Labelled paragraphs and blockquotes own contiguous lines until a blank, heading, list, or next label.
- Pipe-leading tables partition private data rows; private headers own the entire table.
- Fenced and inline code do not produce markers; prose mentions are left public. The handoff explicitly asks for this, although design decision 3 and the spec also call for fail-closed literal content; this conflict needs review.
- Private pieces retain original bytes and sequential zero-based ordinals per path. Private heading contents are currently emitted as line-sized records, in order.
- Real sources checked: factions lines 3, 11 and canon NPC lines 3, 20 remain public, as does progression line 57; these are prose/table mentions rather than labels. Factions line 189 is another prose mention, retained public. No unidentified real-file marker form was found in the inspected files.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Focused test | pass | `Test Files 1 passed (1)`; `Tests 12 passed (12)`; Duration 577ms. |
| Import tests | pass | See exact output below. |
| Typecheck | fail | See exact output below; both errors are outside this handoff's edit scope. |

```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  19 passed (19)
      Tests  207 passed (207)
   Start at  01:09:41
   Duration  6.71s (transform 1.71s, setup 0ms, import 3.78s, tests 7.22s, environment 1ms)
```

```text
> web@0.1.0 typecheck
> tsc --noEmit

scripts/dry-run-import.ts(10,42): error TS2379: Argument of type '{ configPath: string | undefined; }' is not assignable to parameter of type '{ configPath?: string; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'configPath' are incompatible.
    Type 'string | undefined' is not assignable to type 'string'.
      Type 'undefined' is not assignable to type 'string'.
scripts/run-import.ts(16,42): error TS2379: Argument of type '{ configPath: string | undefined; }' is not assignable to parameter of type '{ configPath?: string; }' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'configPath' are incompatible.
    Type 'string | undefined' is not assignable to type 'string'.
      Type 'undefined' is not assignable to type 'string'.
```

## Failed or skipped
- Initial focused invocation failed with `No test files found, exiting with code 1` because the test file was mistakenly addressed relative to the repository root while the shell was in `apps/web`; corrected and rerun successfully.
- The current implementation does not handle inline private tails, tables without a leading pipe, or a private marker nested within an otherwise public blockquote. Those broader design/spec cases are not covered by the handoff's narrower start-of-block grammar and remain unsafe for wiring; review and fix them before use.
- Acceptance canaries do not yet independently verify a non-selector banner file, separate inline-code/fence cases with private canaries, or excluded secret exactly once on private side (excluded content correctly reaches neither side). Additional edge-case tests are needed.
- No importer run, database, model, network, build, git operation, or campaign-folder write was performed, per handoff.

## Questions for the owner
- None; Manager should resolve the literal-code instruction conflict before privacy approval.

## Review
**Reviewer:** pending a different agent than the author.

## Next
Manager: assign an independent review and a follow-up builder to close the parser/test limitations and resolve the out-of-scope typecheck errors before the wiring job. Do not treat passing tests as privacy approval.

## Round 2

**Result:** Done for the dispatched scope, ready for independent privacy review. The Manager's code-marker decision supersedes the Round 1 conflict and limitations above. No importer wiring was performed.

**Grammar implemented:**
- Exclusion wins; configured private paths and a first non-empty paragraph beginning with a colon marker are preserved whole privately.
- Built-in and configured labels match case-insensitively; a colon makes a marker in content, while a heading can start with the label without a colon. A bare prose mention remains public.
- A private ATX heading and its descendants form one verbatim piece until an equal or shallower real heading; fenced examples do not form headings.
- A paragraph or list item is split at its first marker through the end of that block; its public prefix remains, including the opening item marker where there is public item text.
- A marker within a blockquote makes that line's marked tail and subsequent lines at that quote depth or deeper private, stopping when quote depth decreases.
- Tables with or without a leading pipe keep their public header, separator and non-private rows; a marked header takes the entire table privately.
- A fenced block containing a colon marker is private whole; an inline-code marker makes the paragraph or item private from the opening code delimiter onward. Bare mentions in code remain public.
- Every piece retains exact bytes, source path, nearest public heading (or `(preamble)`), and zero-based ordinal per file. Contiguous private heading content is one piece.

**Before-change failures:** the new focused test reported `Test Files 1 failed (1)` and `Tests 6 failed | 15 passed (21)`; failures: `inline tail`, `fenced marker`, `inline code marker`, `nested quote`, `table without leading pipes`, and `whole heading piece`. For example: `AssertionError: expected '# Heading\nSafe prefix. GM-private: c…' not to contain 'copper'` and `AssertionError: expected [ { sourcePath: 'a.md', …(3) }, …(2) ] to have a length of 1 but got 3`. The earlier no-colon literal-code test was updated to match the binding Round 2 decision.

**Selected real-file counts:** private pieces, then private newline-terminated lines. The test scans all Markdown outside `obsidian/**`, `tools/**`, and `visuals/_smoke-test/**`, using the intended private paths and configured extra label. It checks the sum of public/private newline counts and checks public outputs for colon markers. The six explicitly named public mention lines remain public. No ambiguous real-file marker was identified in this scan.

| Source path | Pieces | Lines |
|---|---:|---:|
| GM.md | 1 | 123 |
| OGFile.md | 0 | 0 |
| README.md | 0 | 0 |
| STATE.md | 0 | 0 |
| canon-exceptions.md | 0 | 0 |
| chapters/index.md | 0 | 0 |
| entities/characters/_TEMPLATE.md | 0 | 0 |
| entities/characters/noah.md | 0 | 0 |
| entities/characters/vanitas.md | 0 | 0 |
| entities/characters/yuma.md | 0 | 0 |
| entities/characters/zyaire.md | 0 | 0 |
| entities/factions.md | 28 | 28 |
| entities/locations.md | 15 | 15 |
| entities/npcs/canon.md | 6 | 21 |
| entities/npcs/original.md | 1 | 326 |
| research/canon-research.md | 0 | 0 |
| rules/house-rules.md | 0 | 0 |
| rules/nen.md | 1 | 27 |
| rules/progression.md | 1 | 18 |
| rules/universe.md | 0 | 0 |
| rulings-log.md | 0 | 0 |
| session-zero.md | 0 | 0 |
| threads/clocks.md | 1 | 225 |
| threads/story-threads.md | 1 | 271 |
| visuals/characters/noah/sheet.md | 0 | 0 |
| visuals/characters/vanitas/sheet.md | 0 | 0 |
| visuals/characters/yuma/sheet.md | 0 | 0 |
| visuals/characters/zyaire/sheet.md | 0 | 0 |
| visuals/manifest.md | 0 | 0 |
| visuals/style-bible.md | 0 | 0 |

**Checks:**

```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import/campaign-audience.test.ts

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  1 passed (1)
      Tests  23 passed (23)
   Start at  01:13:36
   Duration  253ms (transform 55ms, setup 0ms, import 135ms, tests 17ms, environment 0ms)
```

```text
> web@0.1.0 test
> vitest run --configLoader native --pool threads src/lib/import

 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  20 passed (20)
      Tests  230 passed (230)
   Start at  01:13:44
   Duration  7.89s (transform 1.57s, setup 0ms, import 3.92s, tests 8.55s, environment 3ms)
```

```text
> web@0.1.0 typecheck
> tsc --noEmit
```

Typecheck now exits 0; the previous errors are no longer present. No import run, database, model, network, build, or git step was run, as instructed. Review remains pending with a different author/model.
