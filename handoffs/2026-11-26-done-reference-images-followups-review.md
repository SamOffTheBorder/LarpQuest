# Review: reference images importer follow-ups (2026-11-26)

Reviewer: Claude Opus (subagent). Author: Claude Sonnet. Review only; no file under review was edited.
Standard: Manager decisions 1-3 in `handoffs/2026-11-26-builder-reference-images-followups.md`, with decision 2 as clarified (a decoded Secret match cuts exactly like a raw-line match).

## Verdict: REQUEST CHANGES

One small fix-now gap in decision 2: the decoded check runs on the target **after** the `#` split and the image-extension filter, so several encoded spellings that the raw rule cuts are not cut. Decisions 1 and 3 meet the wording. Tests and typecheck pass, and line endings are correct.

## Findings (ranked)

### 1. Fix-now (medium): the decoded cut misses Secret text in a fragment, a query, a non-image or remote target, a failed decode, and double encoding

`apps/web/scripts/import-reference-images.mjs:137-138` and `:142`, used by `cutLine` at `:155`.

`parseImageRefs` does three things in this order:
- it decodes the target (`:137`);
- it drops everything after `#` (`:138`);
- it keeps only image extensions (`:142`).

`cutLine` then tests `mentionsSecret(ref.target)` on what is left. So encoded Secret text that is split off, filtered out or not decoded never reaches the check. In each case below, the raw spelling cuts. The encoded spelling imports the following references (probe, paragraph-shaped note `before / <line> / after`):

| Line | Raw spelling | Encoded spelling (`%73ecret` etc.) |
|---|---|---|
| `![x](pic.png%23T)` | cut | `pic.png` and `after.png` imported |
| `![x](pic.png#T)` (fragment encoded) | cut | `pic.png` and `after.png` imported |
| `![x](pic.png%3FT)` | cut | `after.png` imported |
| `![x](https://example.com/T.png)` | cut | `after.png` imported |
| `![x](Folder/T%20notes.md)` | cut | `after.png` imported |
| `![x](Folder/T%.png)`, `T%ZZ.png` (decode fails) | cut | the target itself and `after.png` imported |
| `![x](Folder/%2573ecret.png)` (double) | cut | `Folder/%73ecret.png` imported and printed in the log; the cut is lost in every shape, including front matter and an only-image note |
| `![x](Folder/%26%23115%3Becret.png)` (`&#115;`) | cut | the `#` split eats the entity; `after.png` imported |

Under decision 2 as clarified, the first two rows are encoded **markdown image targets**, so they are squarely in scope. The rest are the same mechanism.

**Suggested fix (one change in `cutLine` only):** test each line after a lenient decode, before any split or filter. For example, repeatedly replace valid `%XX` byte runs, bounded to about 3 passes, and leave invalid `%` sequences as they are. Then cut on `mentionsSecret(decodedLine)`. That covers every row above, wiki targets included.

The `parseImageRefs` output, resolution and stored paths do not need to change.

Add tests for:
- `%23`;
- the encoded fragment;
- `%2573ecret`;
- a failed decode;
- a non-image link.

### 2. Owner-decision (low): "(matched by name)" also flags vault-absolute paths that matched on their full folder

`:290`: `byName = found.matched < found.wanted`.

The rule matches the decision 1 wording literally. But under `--images Images/files`, these references are flagged even though every folder segment inside the images root matched:
- `Images/files/Lena/face.png` prints `-> Lena/face.png (matched by name)`;
- `Images/files/flat.png` is flagged in the same way.

`Pics/Lena/face.png` is also flagged (matched 2 of 3 segments). Owner choice:
- (a) keep the current behaviour, accepting that the flag is noisy for vault-absolute references;
- (b) flag only when `matched === 1 && wanted > 1`, so it means "only the file name matched".

I lean towards (b).

Bare names are never flagged, and that is correct: `face.png`, wiki `face.png` and `flat.png`.

### 3. Owner-decision (low): log escaping does not cover Unicode line separators, C1 controls or bidi overrides

`:301-305`.

These characters pass through raw (probe):
- U+0085, U+2028, U+2029: line separators that some viewers and Python `splitlines` honour;
- U+009B: CSI, a terminal control on some terminals;
- U+202E and U+2066: bidi overrides that can visually reorder a log line.

Optional class: `[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]`. This is not required by decision 3, which names control characters.

### 4. Owner-decision (low): a named escape can add a letter to a printed label

`:301-305` with `:308-312`.

In these cases the target is not cut, but the letters of the printed label spell the word:
- `![x](sec%0Det.png)` prints as `sec\ret.png`;
- `![x](secre%09.png)` prints as `secre\t.png`.

`mentionsSecret(label)` is true for both. The fix is optional: in `cutLine`, also test `mentionsSecret(escapeControl(target))`, or use `\xNN` for every escape.

### 5. Owner-decision (low): cost of the second `parseImageRefs` pass

`:155`. Every line is parsed twice: in `cutLine`, then again in `analyzeNote` at `:173`. The `findIndex` also scans every line even after an early raw cut.

The regex's backtracking on long unterminated `![[`, `![` or `![x](a` runs is pre-existing (roughly quadratic). This change doubles it.

Times are best-of-5 on this box:

| Input | `cutLine` old -> new | `analyzeNote` approx. old -> new |
|---|---|---|
| 5,000 lines, 2 images each | 46 -> 75 ms | 53 -> 82 ms |
| 5,000 lines, prose only | 42 -> 42 ms | unchanged |
| 50k-char single line, prose | 4 ms | unchanged |
| 50k-char line of real images | 4.5 -> 15 ms | |
| 50k-char line of `![[` with no `]` | 0.57 -> 1.03 s | 1.02 -> 1.48 s |
| 50k-char line of `![` with no `]` | | 0.45 -> 0.90 s |
| 50k-char line of `![](<a` with no `>` | | 0.72 -> 1.18 s |

This is not severe for hand-written notes. If wanted, reuse the per-line refs between the two passes. If finding 1's fix replaces the `parseImageRefs` pass with a decoded-line test, that removes this cost too.

### 6. Tests (Q5): the new tests would catch a regression, with gaps

Test file: `src/lib/engine/import-reference-images.test.ts:439-479`.

Each new test fails if its behaviour is removed:
- byName: the `Elsewhere` and `Pics` expectations;
- decoded drop and cut: `before.png`-only and `{refs: [], skipped: true}`;
- one-line label: an exact string, plus `includes('\n') === false`.

No existing assertion was weakened: 137 passed, 2 skipped, against the earlier 136+2.

Gaps:
- no decoded match that moves up through a paragraph, such as `['![[before.png]]', '![x](%73ecret.png)']`;
- no decoded match on an ATX heading line;
- no case where a raw match wins over a later decoded match;
- the control-character test covers only the ambiguous branch, not the `rel`, byName or basename labels;
- nothing for the finding 1 rows.

## Answers

**Q1: does the decoded cut handle each case?**
- Raw match earlier than a decoded match: cut at the raw line. Probe: `cutLine` gives 2, refs are `a.png` only.
- Decoded match earlier: cut at the decoded line. Probe: the new code gives 2 and the old code gave 6.
- Double encoding (`%2573ecret`): not handled. It is decoded once and the result is imported (finding 1).
- Decode failure: not handled. The raw target is kept and the following references are imported (finding 1).
- Front matter: an encoded match gives the same result as raw, `{refs: [], skipped: true}`, for both shapes tested. Double and entity spellings excepted.
- Fenced code block: the same as raw. The cut is at the fence line and `before.png` is kept.

Ten encoded spellings, including a look-alike, a zero-width character, U+2028 and `%0A`, match raw in these shapes:
- paragraph;
- ATX heading line;
- setext heading;
- blockquote;
- list items;
- the same line;
- an HTML comment;
- an angle-bracket target with a title;
- an only-image note.

**Q2: cost and backtracking.** Yes, every line is parsed. See finding 5: about 1.6x on a 5,000-line note, and about 2x on pathological single lines. No new catastrophic shape.

**Q3: "(matched by name)".**
- `Pics/Lena/face.png` is flagged. That is literally correct, but see finding 2.
- A bare name is never flagged. Correct.

**Q4: U+0085, U+2028 and U+2029.** Not escaped. Owner-decision (finding 3).

**Q5: tests.** See finding 6.

**Q6: checks.** All pass; output below.

Without `--images`, `byName` is never set. The only changes there are the decoded cut and escaping, which complies with the standard. The resolution order, the ambiguity rule, containment rules 1-3 and the realpath gate are unchanged (`:267-298`; only `byName` was added).

## Check output (PowerShell, `apps/web`)

```
npx vitest run src/lib/engine/import-reference-images.test.ts
 Test Files  1 passed (1)
      Tests  137 passed | 2 skipped (139)
VITEST_EXIT=0

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
TSC_EXIT=0

Line endings (CR / LF bytes):
scripts\import-reference-images.mjs            CR=445 LF=445  (CRLF)
scripts\import-reference-images.d.mts          CR=0   LF=20   (LF)
src\lib\engine\import-reference-images.test.ts CR=0   LF=479  (LF)
```

The probe run passed 5 of 5 tests (exit 0). Full output, including the shape-by-spelling matrix and the timing table, is in `probe-out.txt`.

## Probe files (moved, not deleted)

- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\followups-review\import-reference-images.review-probe.test.ts`
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\followups-review\probe-out.txt`

All fixtures are synthetic: invented names in an `mkdtemp` folder, plus inline strings.

## Rule compliance

- No `HunterXHunterLarp/`, `NarutoLarp/` or vault access.
- The importer was not run against any folder, and never with `--apply`.
- No build, database, SQL, supabase, git, network, model or agy calls.
- No process restarted and no `.env` file read.
