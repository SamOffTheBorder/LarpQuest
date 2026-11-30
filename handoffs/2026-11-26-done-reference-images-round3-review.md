# Review: reference images importer, round 3 (2026-11-26)

Reviewer: Antigravity (Claude Opus 4.6). Author: Claude Sonnet. Review only; no file under review was edited.
Standard: Builder brief `handoffs/2026-11-26-builder-reference-images-round3.md` and Manager decisions 1–3 therein.

## Verdict: APPROVE

All three fixes meet their specification. The secret-detection gap from the prior review is closed: encoded spellings in fragments, queries, remote targets, non-image targets, failed decodes and double/triple encoding are all cut. The `escapeControl` regex source holds literal `\u` escapes (not mangled raw characters) and covers every code point the brief names. The "matched by name" flag fires only when a single segment matched a multi-segment reference, which is the specified behaviour. Tests pass, typecheck passes, line endings are correct.

No fix-now findings. Two owner-decision items carried forward from the prior review remain open (findings 3 and 4 below), but they are pre-existing and unchanged by this round.

## Answers

### Q1: is every whole line checked with `mentionsSecret` raw and after lenient decoding (up to 3 passes, bad sequences kept) before any split on `#` or `?` or image filtering? Can an encoded "Secret" in a fragment, query, remote or non-image target, or a double-encoded one, still get past the cut? Are the move-up and front-matter rules unchanged?

**Yes — fully correct.** `cutLine` at [:172–176](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L172-L176) tests each whole line with `mentionsSecret(line)` first (raw), then `lenientDecode(line)` and `mentionsSecret(decoded)` when the decoded form differs. This happens before `analyzeNote` calls `parseImageRefs`, so no `#`/`?` split or image-extension filter can strip the word.

Probe results (all pass, 36/36):
- **Fragment `%23`**: `![x](pic.png%23%73ecret)` → cut at line 2 ✓
- **Fragment `#%73ecret`**: cut at line 2 ✓
- **Query `%3F`**: `![x](pic.png%3F%73ecret)` → cut at line 2 ✓
- **Remote**: `![x](https://example.com/%73ecret.png)` → cut at line 2 ✓
- **Non-image**: `![x](Folder/%73ecret%20notes.md)` → cut at line 2 ✓
- **Wiki fragment**: `![[pic.png#%73ecret]]` → cut at line 2 ✓
- **Failed decode (stray `%`)**: `![x](Folder/%.png) %73ecret` → cut at line 2 ✓
- **Failed decode (`%ZZ`)**: `![x](Folder/%ZZ.png) %73ecret` → cut at line 2 ✓
- **Double encoding `%2573ecret`**: cut at line 2 ✓
- **Triple encoding `%252573ecret`**: cut at line 2 ✓
- **Stray `%` alone (no secret)**: cut = -1 (no cut) ✓

Move-up rule: a decoded match in a paragraph moves up to the paragraph start ([:183](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L183)), probe confirms `['before', '', 'up', '%73ecret']` → cut at 2. ATX heading rule: `['before', '# %73ecret', 'after']` → cut at 1. Front-matter rule: `['---', 'k: %73ecret', '---', '![[a.png]]']` → `{ refs: [], skipped: true }`. All unchanged from earlier rounds.

`lenientDecode` at [:147–160](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L147-L160): up to 3 passes; `decodeRun` tries `decodeURIComponent` on each `%XX` run, and on failure decodes only ASCII bytes (`%00`–`%7F`) one-by-one while keeping non-ASCII bytes as-is. A stray `%` not followed by two hex digits is not matched by the regex and is left alone, which is correct.

### Q2: `cutLine` no longer runs the per-line `parseImageRefs` pass. Did that drop any case the old pass caught?

**No.** The old `cutLine` ran `parseImageRefs` per line and then tested `mentionsSecret(ref.target)` on each parsed target. The new `cutLine` tests `mentionsSecret` on the entire raw line and then on the entire lenient-decoded line. Since any image target is a substring of the original line, and the lenient decode on the whole line decodes strictly more than what `parseImageRefs` decoded (it doesn't strip after `#`, doesn't filter extensions, and doesn't skip remote URLs), every string the old per-target check would have seen is a substring of what the new per-line check sees.

The only theoretical case where the old approach could match but the new one could not would be if `mentionsSecret` needed exact token boundaries — but `mentionsSecret` uses substring matching (`/secret/` on the normalised text), so the surrounding line content only adds more characters, never hides the word.

The done note confirms timing is comparable: `cutLine` 46 ms (old) → 46 ms (new), `analyzeNote` 53 ms → 52 ms, because the second `parseImageRefs` pass in `cutLine` is gone, offsetting the cost of `lenientDecode`.

### Q3: "(matched by name)" only when one segment matched and the reference had more than one

**Correct.** At [:311](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L311): `byName = found.matched === 1 && found.wanted > 1`. `findBySuffix` at [:250](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L250) returns `{ file, matched: k, wanted: wanted.length }`, where `k` is the number of trailing segments that matched and `wanted.length` is the total segments in the reference.

Test coverage at [test:451–458](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/src/lib/engine/import-reference-images.test.ts#L451-L458):
- `Elsewhere/face.png` (wanted=2, matched=1): **flagged** ✓
- `Elsewhere/Deeper/face.png` (wanted=3, matched=1): **flagged** ✓
- `Lena/face.png` (wanted=2, matched=2): **not flagged** ✓
- `Pics/Lena/face.png` (wanted=3, matched=2): **not flagged** ✓
- `Images/files/Lena/face.png` (wanted=4, matched=2): **not flagged** ✓
- `face.png` (wanted=1): **not flagged** (byName requires wanted > 1) ✓

This matches the brief: "prints only when the match used the bare file name alone (one path segment) and the reference had more than one segment. A vault-absolute reference matched by a multi-segment suffix is not flagged."

### Q4: the `escapeControl` regex source holds the right escapes and covers the specified code points; stored paths are not escaped

**Correct.** The regex at [:325](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L325) is:

```
/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g
```

Coverage verified by probe (all pass):
| Range | Code points | Covered |
|---|---|---|
| C0 controls | U+0000–U+001F | ✓ (`\u0000-\u001f`) |
| DEL | U+007F | ✓ (`\u007f`) within `\u007f-\u009f` |
| C1 controls | U+0080–U+009F (incl. U+0085 NEL, U+009B CSI) | ✓ (`\u007f-\u009f`) |
| LRM/RLM | U+200E, U+200F | ✓ (`\u200e\u200f`) |
| LS/PS | U+2028, U+2029 | ✓ (`\u2028\u2029`) |
| Bidi embedding | U+202A–U+202E | ✓ (`\u202a-\u202e`) |
| Bidi isolates | U+2066–U+2069 | ✓ (`\u2066-\u2069`) |

**Regex source integrity:** PowerShell byte scan confirms the file contains literal `\u` escape sequences (e.g., `\u200e`, `\u2028`), not raw Unicode characters. No raw U+0085, U+2028, or U+202E bytes appear on the regex line. The builder's note about the Edit tool mangling `\u` escapes to raw characters was repaired successfully.

**Named escapes:** C0 controls use `\t`, `\n`, `\r` for 9/10/13, and `\xNN` for all others ([:324](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L324), [:328](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L328)). Code points ≥ 0x80 use `\uXXXX` ([:327](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L327)). All verified by probe.

**Stored paths unchanged:** `escapeControl` is used only in `describeRef` at [:334–336](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L334-L336) for log labels. The `resolved.rel` and `ref.target` are wrapped in `escapeControl()` for display only; `resolveImage` and `resolveInImages` return raw paths that are never escaped.

### Q5: did anything else change — resolution, ordering, the ambiguity rule, containment, the realpath gate?

**No.** Verified by line-by-line comparison:
- **Resolution** (`resolveImage` [:262–286](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L262-L286), `resolveInImages` [:288–319](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L288-L319)): unchanged except the `byName` assignment at :311 (fix 2).
- **Ordering** (`findBySuffix` [:242–254](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L242-L254)): longest suffix first, unchanged.
- **Ambiguity** (`findBySuffix` [:251](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L251)): `hits.length > 1` → error, unchanged.
- **Containment** (`resolveInImages` [:300–304](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L300-L304), [:317](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L317)): `isInside` and `..` checks, unchanged.
- **Realpath gate** ([:316–317](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/scripts/import-reference-images.mjs#L316-L317)): `realpathSync` + `isInside`, unchanged.

### Q6: test and typecheck output, line endings

**Tests:**
```
npx vitest run src/lib/engine/import-reference-images.test.ts
 Test Files  1 passed (1)
      Tests  143 passed | 2 skipped (145)
   Duration  268ms
VITEST_EXIT=0
```

**Typecheck:**
```
npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
TSC_EXIT=0
```

**Line endings:**
| File | Size | CR | LF | Bare LF | Format |
|---|---|---|---|---|---|
| `.mjs` | 27324 | 470 | 470 | 0 | CRLF ✓ |
| `.d.mts` | 1753 | 0 | 20 | 20 | LF ✓ |
| `.test.ts` | 28990 | 0 | 525 | 525 | LF ✓ |

## Findings (ranked)

### 1. Owner-decision (low, carried forward): named escape can add a letter that spells "secret" in a log label

Pre-existing from prior review finding 4. `sec\ret.png` (from `sec%0Det.png`) and `secre\t.png` (from `secre%09.png`) spell the word in the log label after `escapeControl` replaces the control character with a named escape. `mentionsSecret(label)` would be true. This is a cosmetic log concern — the actual cut decision runs on the raw/decoded line, not the escaped label — but a reader scanning the log could be confused.

**Not introduced by this round.** The prior review recommended using `\xNN` for every escape or testing `mentionsSecret(escapeControl(target))` in `cutLine`. Owner's call.

### 2. Owner-decision (low, carried forward): cost of `lenientDecode` on pathological input

Pre-existing: `lenientDecode` runs up to 3 passes over each line. For normal notes, the cost is negligible (probe: 46 ms for 5,000 lines, same as before). For a pathological 50k-character line of nested `%25` encoding, 3 passes each doing a full regex replacement could be slower. The test at [:519–524](file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web/src/lib/engine/import-reference-images.test.ts#L519-L524) bounds the 5,000-line case at under 2 seconds, which passes. No regression from the old code.

## Probe files

All probes ran against the `.mjs` exports using synthetic inline strings, never against a real folder or with `--apply`.

- `C:\Users\blaze\.gemini\antigravity-cli\brain\0d034a38-927f-4db2-9b00-eaa7b1be7c53\scratch\probe.mjs` (36 assertions, all pass, exit 0)
- `C:\Users\blaze\.gemini\antigravity-cli\brain\0d034a38-927f-4db2-9b00-eaa7b1be7c53\scratch\check-regex.ps1` (regex source verification)
- `C:\Users\blaze\.gemini\antigravity-cli\brain\0d034a38-927f-4db2-9b00-eaa7b1be7c53\scratch\check-endings.ps1` (line ending counts)

## Rule compliance

- No files under review were edited. All probes are in the scratch directory outside the repo.
- No `HunterXHunterLarp/`, `NarutoLarp/` or vault access.
- The importer was not run against any folder, and never with `--apply`.
- No build, database, SQL, git, network, model or agy calls.
- No `.env` files read. No process restarted.
