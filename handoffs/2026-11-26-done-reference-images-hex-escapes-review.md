# Review: reference images importer, hex escapes in log labels (2026-11-26)

Reviewer: Claude Opus (Manager's subagent). Author: Gravity (edits), done note by Claude Sonnet. Review only; no file under review was edited.
Standard: `handoffs/2026-11-26-builder-reference-images-hex-escapes.md`; baseline `handoffs/2026-11-26-done-reference-images-round3-review.md`.

## Verdict: APPROVE

The code change meets the brief. Two of the done note's claims are wrong (findings 1 and 2), but the code is fine.

## Findings (ranked)

1. **Fix-now (record only, no code change): the done note's line-ending report is wrong.** It says the test file and `.d.mts` are CRLF (541/541 and 20/20). Byte counts today: `import-reference-images.test.ts` 29983 bytes, CR=0 LF=541. `import-reference-images.d.mts` 1753 bytes, CR=0 LF=20. Both are **LF**, as the brief requires. The `.mjs` is 27482 bytes, CR=471 LF=471, 0 bare LF (CRLF, correct). The builder's "CRLF predates this job" note is also wrong: every earlier record gives LF for these two files. Followups done note and review: `.d.mts` 0/20, test 0/471 and 0/479. Round 3 done note and review: `.d.mts` 0/20, test 0/525. The Manager should correct the record. The builder probably counted with a tool that adds CRLF, such as PowerShell `Get-Content`.
2. **Low (record only): the done note pastes the regex with raw invisible characters.** Its "Final regex source" line holds literal U+200E/U+200F/U+2028/U+2029/U+202A–U+202E/U+2066–U+2069 characters, not the `\u` text that is in the file. The file itself is correct (see Q4). The note's own claim "(literal `\u` escapes, not raw characters)" is true of the file but not of the note. A bidi control inside a handoff file can reorder how the text displays. Worth replacing with the ASCII form below.
3. **Informational, pre-existing, out of scope.** The `.mjs` has non-ASCII bytes only at lines 26–28 (lookalike letter table), 31–32 (entity table) and 118 (BOM in the front-matter regex). All of them predate this job and none are on the `escapeControl` line.

## Answers

### Q1: only `\xNN` / `\uNNNN`; set unchanged; stored paths not escaped

**Yes.** `escapeControl` at `apps/web/scripts/import-reference-images.mjs:324-331` writes `bs + 'x' + 2 hex digits` for code < 0x80 and `bs + 'u' + 4 hex digits` for code >= 0x80. It has no branch for named escapes. I probed every code point from U+0000 to U+FFFF. 78 are escaped, exactly U+0000–001F, U+007F–009F, U+200E–200F, U+2028–2029, U+202A–202E and U+2066–2069. That is the round 3 set. All 78 equal the expected `\xNN` / `\uNNNN` string, with 0 failures. `escapeControl` is still called only from `describeRef` (`:334-337`), which builds log labels. `resolveImage` and `resolveInImages` return raw `path`/`rel` (`:318`).

### Q2: can an escaped label spell "secret"?

**No.** Every escape adds `x` or `u` right after the backslash, and neither letter is in "secret". `mentionsSecret` also checks a skeleton of letters only (`:86-97`), but that skeleton still contains the `x`/`u`. So an escape always separates the letters on either side of it, and its hex letters (a–f) can never join the letters before it. I tested 85,176 cases: one or two escaped characters inserted at every split of "secret", with 0–6 letters dropped, both bare and inside `pic/....png`, through `escapeControl` and through `describeRef`. Labels whose raw letters did not already spell "secret" gave 0 hits. `sec\x0det.png` and `secre\x09.png` give false. Probe: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\hexrev\probe.mjs` (format check in `p3.mjs` beside it; the format check in probe.mjs failed only because of a backslash in my heredoc, and `p3.mjs` replaces it). The cut decision still runs on the raw and decoded line (`cutLine` `:172-176`), not on labels.

### Q3: anything changed outside `escapeControl` and the tests?

**No evidence of it.** Every round 3 citation up to line 319 is on the same line with the same content: `decodeRun`/`lenientDecode` 147–160, `cutLine` 172–176, the move-up rule 183, `findBySuffix` 242–254 (ordering, `matched`/`wanted` 250, ambiguity 251), `resolveImage` 262–286, `resolveInImages` 288–319 (containment 300–304, `byName` 311, realpath gate 316–317). The file grew from 470 to 471 lines and from 27324 to 27482 bytes. That fits the escapeControl comment growing from 2 to 3 lines and the body being rewritten. `describeRef` moved from 334–336 to 334–337, which also fits. The `.d.mts` mtime is 00:17, before round 3, so it is untouched. I could not run a line-by-line diff (git is out of scope), so this rests on the line-by-line spot check plus the counts.

### Q4: final regex source and byte scan

Line 326, as bytes (od): `/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g`. Every character on the line is ASCII. There are no raw U+0085/U+2028/U+202E or other non-ASCII bytes on it. The whole file has 0 C0/DEL bytes apart from CR, LF and tab.

### Q5: line endings

See finding 1. `.mjs` CRLF 471/471, 0 bare LF. The test and `.d.mts` are LF (CR=0), as the brief requires and as every earlier record shows. The done note's CRLF claim is wrong. Nothing needs converting.

### Q6: the 2 skipped tests

Verbose run: `resolveImage > refuses a symlink that points outside the folder` and `resolveImage with a separate images folder (--images) > refuses a symlink that points outside the images folder`. Both call `ctx.skip()` when `symlinkSync` fails, which needs extra rights on Windows (test lines 303 and 365). The junction test (line 371) runs and passes. Both skips are pre-existing: earlier records show 136+2, 137+2 and 143+2.

### Q7: checks (from `apps/web`, PowerShell)

```
npx vitest run src/lib/engine/import-reference-images.test.ts --reporter=verbose
 ↓ resolveImage > refuses a symlink that points outside the folder
 ↓ resolveImage with a separate images folder (--images) > refuses a symlink that points outside the images folder
 Test Files  1 passed (1)
      Tests  144 passed | 2 skipped (146)
VITEST_EXIT=0

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
TSC_EXIT=0
```

Tests: `test.ts:473-481` now expects `\x0a`/`\x0b`/`\x7f`/`\x00`. The new test at `:483-497` covers `sec%0Det.png` → `sec\x0det.png` and `secre%09.png` → `secre\x09.png`, both with `mentionsSecret` false, plus `\n` → `\x0a`. The hex is lowercase, not the brief's `\x0D`. That does not matter for privacy.

## Rule compliance

No file under review was edited. I did not open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. I did not run the importer, with or without `--apply`. I made no build, database, git, network or model calls and read no `.env` files. Probes used synthetic strings in the scratchpad only.
