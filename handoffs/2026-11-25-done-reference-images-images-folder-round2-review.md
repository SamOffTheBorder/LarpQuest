# Review: reference images `--images`, round 2 fixes

Reviewer: Claude Opus subagent. Author: Claude Sonnet. Date: 2026-11-26.
Brief: `handoffs/2026-11-25-reviewer-reference-images-images-folder-round2.md`.
Judged against: the brief's Standard, plus the Manager's decisions in `handoffs/2026-11-25-builder-reference-images-images-folder-fixes.md`.

## Verdict: APPROVE

All four fixes are correct and tested, and there are no fix-now items.

- **Fix 1:** two files that share a name are skipped as ambiguous, with and without `--images`. Before, the first match in `readdir` order was used.
- **Containment:** rules 1-3 hold, and the realpath gate still runs last.
- **Secret checks:** unchanged and still run first.
- **Dry run:** prints paths and reference text only, never note prose.

Finding 1 is the one place where a reference can still resolve to a file in another folder than the one it names. It works as specified (it was the round 1 recommendation) and is limited to `--images`, so it is an owner decision. Finding 2 is older than this round and lies outside it.

## Findings (ranked)

1. **Owner-decision (low-medium).** Under `--images`, a path reference can resolve to a file in a different folder.
   - **Where:** `apps/web/scripts/import-reference-images.mjs:223-228`, where `findBySuffix` tries suffixes down to length 1, the bare name. It is used for path references at `:281-286`.
   - **What happens:** when the folder part of a reference matches no indexed file, the lookup falls back to the bare file name. If exactly one file has that name, it is used, wherever it sits.
   - **Probe:** with only `images/Tobin/portrait.png` present:
     - `md('Mira/portrait.png')` gives `rel=Tobin/portrait.png`;
     - `md('Mira/nope/portrait.png')` gives `Tobin/portrait.png`;
     - `md('obin/portrait.png')` gives `Tobin/portrait.png`.
   - **Not a regression.** Round 1 also returned a path for all three, and the round 1 review (lines 32-34) recommended exactly this: "only then look up the bare file name, and accept it only when exactly one indexed file has that name".
   - **Against the Standard:** it breaks Standard bullet 1 ("never uploads, or plans, a different file from the one it names") in this edge case. The dry run now prints the resolved `rel`, so the mismatch is visible before `--apply`.
   - **Scope:** without `--images`, path references never fall back to a name (`:247-257`), so this case cannot occur there.
   - **Tests that rely on the fallback:**
     - `import-reference-images.test.ts:347` (`md('mira.png')`) and `:348` (`md('Images/mira.png')`);
     - `:398-403` (`Pics/...` forms);
     - `:412` (`wiki('Tobin/nope/portrait.png')` is ambiguous only because the bare-name step sees 3 files).
   - **Options:**
     - **(A) Strict:** for a reference that has a folder part, require a suffix of at least 2 segments, so the folder must match. This breaks `:348` and `:403`, which the owner would need to accept.
     - **(B) Keep the fallback but log it:** when the matched suffix is shorter than the reference, log `<reference> -> <rel> (matched by name)` so the wrong-folder case stands out.
     - **(C) Keep as is.**
   - **Recommendation:** B. It is cheap, and it keeps working references such as `Images/mira.png` working.

2. **Owner-decision (low; older than this round, outside its scope).** A percent-encoded "secret" in a markdown image target gets past the line-level Secret check.
   - **Where:** `mentionsSecret` (`:93-98`) runs on the raw line. The markdown target is decoded afterwards with `decodeURIComponent` (`:137`).
   - **Probe:** `mentionsSecret('![x](Tobin/%73%65%63%72%65%74.png)')` returns `false`, and the ref is kept as `Tobin/secret.png`. The same holds for `![x](Tobin/%53ecret%20plan/portrait.png)`. The plain `![x](Tobin/Secret/portrait.png)` returns `true` and its refs are dropped.
   - **Not a Secret-section leak:**
     - nothing after the cut is ever parsed;
     - a plain `## Secret` heading still cuts;
     - this only defeats the extra rule that "a line that mentions secret drops its own refs".
   - **Effect on logging:** the decoded name can reach the log through `rel`, or through the ambiguous label (finding 3). Round 1 had the same effect through `basename(ref.target)`.
   - **Why not fix-now:** the brief says the Secret checks must not change this round.
   - **Follow-up option:** run `mentionsSecret` on the decoded markdown target as well.

3. **Informational.** The ambiguous label prints the full reference text.
   - **Where:** `.mjs:390`.
   - **What it prints:** `ref.target`, the full reference text, not the basename.
     - It comes only from refs that survived the cut (`analyzeNote` at `:373` runs before the resolve loop at `:388-391`).
     - The `|alias` and `#heading` parts are stripped (`:132`).
     - It is a target ending in an image extension, never note prose.
   - **Edge case:** a markdown target in angle brackets may contain spaces, and a decoded `%0A` could split a log line. Round 1's `basename(ref.target)` had the same property.
   - **Action:** none, unless the owner wants the label limited to the matched path segments.

4. **Cosmetic (already noted in the done note).**
   - **Where:** `.mjs:212` with `:259-261` and `:289-292`.
   - **What happens:** on a direct-path resolve, `rel` keeps the case used in the reference. Probe: `TOBIN/PORTRAIT.PNG` prints `rel=TOBIN/PORTRAIT.PNG`. This is because `realpathSync` does not normalise case on Windows.
   - **Fix, if wanted:** `realpathSync.native` would normalise it. There is no correctness impact: the right file is read.

## Answers

### Q1: `findBySuffix`

Probe: `scratchpad/r2rev/probe.mjs`, synthetic folders under `scratchpad/r2rev/fx-*`. It imports the real module and a rebuilt copy of round 1.

- **Whole segments only: yes.**
  - `obin/portrait.png`, `Pics/obin/portrait.png` and `xTobin/portrait.png` never match `Tobin/portrait.png` through their folder part.
  - Each falls to the bare name: ambiguous when 2 or more `portrait.png` files exist, and resolved when only one exists (finding 1).
- **Case-insensitive on both parts: yes.**
  - `Pics/TOBIN/Portrait.PNG` gives `Tobin/portrait.png`.
  - The wiki link `PORTRAIT.png` gives ambiguous (2).
  - Two files differing only in case (`P/Face.png`, `Q/face.png`) give ambiguous (2) for `face.png` and for `Other/FACE.png`.
- **Special forms:**

  | Form | Result |
  |---|---|
  | `x/../Tobin/portrait.png` | `path escapes the folder` (rule 3, `:276`). No suffix fallback runs. |
  | `../images/Tobin/portrait.png`, md and wiki | `Tobin/portrait.png`. Rule 2: note-relative and inside. |
  | `./Tobin/portrait.png`, `Pics/./Tobin/portrait.png` | `Tobin/portrait.png`. `.` segments are filtered at `:219`. |
  | `/Tobin/portrait.png`, `C:Tobin/portrait.png` | absolute refused (`:273`). |
  | Backslashes: `Pics\\Tobin\\portrait.png` (md), `Tobin\\portrait.png` and `Pics\\tobin\\portrait.png` (wiki) | `Tobin/portrait.png`. The split is on `[\\/]`. |
  | `Tobin//portrait.png` | `Tobin/portrait.png`. Empty segments are filtered. |
  | `%20`, wiki link | not decoded (`:132`). `My%20Pic.png` gives `not found in the folder`. |
  | `%20`, markdown | decoded (`:137`). `My Pic.png` resolves. |
  | `![[Tobin/portrait.png\|300]]`, `![[portrait.png#frag\|alias]]` | parse to `Tobin/portrait.png` and `portrait.png`. Alias and heading are stripped before resolve. |
  | `![x](<Pics/Tobin/portrait.png#h>)` | parses to `Pics/Tobin/portrait.png`. |

- **A longest-suffix tie skips: yes.**
  - With `A/Tobin/portrait.png` and `B/Tobin/portrait.png`, both `Tobin/portrait.png` and `Pics/Tobin/portrait.png` give `ambiguous: 2 files match in the folder`.
  - A longer distinguishing suffix wins: `X/A/Tobin/portrait.png` and `A/Tobin/portrait.png` give `A/Tobin/portrait.png`.
  - The loop returns at the first k that has any hit (`:226-227`), so it never moves to a shorter suffix after a tie.
- **A unique bare name works: yes.** `solo.png` gives `solo.png`, `deep.png` gives `x/y/deep.png`, and `Pics/solo.png` gives `solo.png`.
- **Without `--images`, compared with round 1:** 14 references, each resolved from the root folder and from a notes subfolder.
  - **The only difference:** the bare wiki link `portrait.png` when two files have that name. Round 1 returned `Mira/portrait.png` (first match in `readdir` order); it is now ambiguous. This is the intended fix.
  - **Unchanged:** every unique bare name, case variant (`SOLO.png`, `deep.png` gives `art/Deep.PNG`), path reference, `..` form and missing file.
  - **Wrongly skipped references:** none. A reference that worked before is skipped now only when two files truly share its name, which is the Manager's decision.

### Q2: logging

- **Where the ambiguous label comes from:**
  - The label is `ref.target` (`:390`). Refs come only from `analyzeNote`, which applies the Secret cut first (`:373-375`).
  - Text after the cut is never parsed into refs.
  - A ref on a line that mentions "secret" is dropped, except in the percent-encoded case in finding 2.
  - The target holds no more than the link target: alias and heading are stripped, and it is filtered to image extensions.
- **Full dry run of `main`:**
  - **Setup:** `scratchpad/r2rev/dryrun.mjs`, with `fetch` stubbed, a fake local URL and a fake key, no `--apply`, and a synthetic note. The note has a canary prose line, six refs, a `## Secret` heading, a second canary line and `![[solo.png]]` below it.
  - **Output (exit 0):**

    ```
    DRY RUN: 1 notes, 1 characters in story.
      Tobin: portrait.png skipped (ambiguous: 3 files match in the folder)
      Tobin: would upload Tobin/portrait.png (primary)
      Tobin: would upload Mira/portrait.png
      Tobin: xTobin/portrait.png skipped (ambiguous: 3 files match in the folder)
      Tobin: Tobin/nope/portrait.png skipped (ambiguous: 3 files match in the folder)
      Tobin: missing.png skipped (not found in the folder)
    Done: 2 to upload, 0 already imported, 4 skipped, 0 in unmatched notes.
    --- fetch calls: ["GET /rest/v1/entities","GET /rest/v1/entity_reference_images"]
    ```

  - **What it shows:**
    - `grep -c CANARY` on the output gives `0`.
    - `solo.png`, below the Secret heading, never appears.
    - Only the two read GETs were made: no storage call, no POST.
- **`rel` is never absolute and never outside the folder.**
  - It is built only after the realpath gate passes (`:259-261`, `:289-292`), as `relative(rootReal, real)` with forward slashes.
  - `isInside` has already rejected `''`, `..` and absolute results.
  - Probe samples: `x/y/deep.png`, `Tobin/portrait.png`, `Mira/portrait.png`, `art/Deep.PNG`. None is absolute, none has a `..` segment, none has a backslash.

### Q3: fix 2

- **From the code, a symlinked file is never indexed.**
  - `listFiles` (`:199-210`) recurses only into `entry.isDirectory()` and pushes only `entry.isFile()` Dirents.
  - `readdir` with `withFileTypes` reports a symlink or junction as `isSymbolicLink()`, so it is neither pushed nor walked.
  - So `wiki('link.png')` cannot find it: `not found in the folder` is the right expectation (`test.ts:367`).
  - `md('link.png')` still reaches the file through `fromNote`/`fromRoot` and is stopped by the realpath gate (`path escapes the folder`, `:368`).
- **Run here: not possible.** File symlink creation is refused with EPERM on this machine (no admin rights or Developer Mode).
  - Probe: `symlink refused: EPERM`.
  - Both file-symlink tests skip (`test.ts:302`, `:364`). The verbose run lists them as `↓`.
  - The test was not run without the skip.
- **The junction probe confirms the same indexing rule:** `wiki('out.png')` through the junction gives `not found in the folder`.

### Q4: fix 3, the junction test

- **It runs here.** The verbose run shows `✓ ... refuses a directory junction that points outside the images folder, and never returns a path through it 2ms`.
- **What it asserts:**
  - At `test.ts:370-377`: for `md('jx/out.png')`, `wiki('jx/out.png')`, `md('../images/files/jx/out.png')`, `wiki('out.png')` and `md('Images/jx/out.png')`, `path` is undefined and `error` is defined.
  - `md('jx/out.png')` gives exactly `path escapes the folder`.
- **"Not planned" and "not uploaded" are covered, but by structure, not by an assertion in main.**
  - The test asserts at the resolver level.
  - In `main`, a resolve error is skipped at `:391`, before the file read (`:392`), the plan line (`:403`) and the upload (`:408`).
  - So "no path" means neither planned nor uploaded.
  - My stubbed dry run confirms that a resolve error produces only a `skipped (...)` line.

### Q5: fix 4, `--images=x`

The real `main` was run with a fake env (`NEXT_PUBLIC_SUPABASE_URL=http://localhost:1`, a fake key) and a notes folder that does not exist. It exits at `:342`, before env, folder or network use.

| Arguments | Exit | Output |
|---|---|---|
| `--images=x` | 2 | `--images takes its value as the next argument (use --images <folder>)` |
| `--images` (no value) | 2 | `usage: node scripts/import-reference-images.mjs <story-id> <character-notes-folder> [--images <images-folder>] [--apply] [--allow-remote]` |
| `--images --allow-remote` | 2 | the same usage line |

- **parseArgs probe, round 1 compared with now:**
  - `--images=`, `--images=x` with no other arguments, `--images a --images=b` and `--images=x --images y` all gave usage before; they now give the specific message.
  - `--images`, `--images --allow-remote`, `--images ''` and `--images a --images b` give usage in both rounds.
  - `--images a` gives `images=a` in both rounds.
- **Tests:** `test.ts:423-424` (exact message) and `:432-435` (missing value, a following flag, duplicate).

### Q6: other effects

- **Method:** I rebuilt the round 1 script from the round 1 review's line references (`scratchpad/r2rev/round1.mjs`) and diffed it against the current file.
- **The only hunks:**
  - `relPath` (`:212`);
  - `findBySuffix` (`:218-230`);
  - the bare-wiki branch of `resolveImage` (`:242-245`);
  - the `rel` returns (`:261`, `:292`);
  - the bare-wiki branch and the suffix fallback of `resolveInImages` (`:268-271`, `:281-286`);
  - the `--images=` branch of `parseArgs` (`:329`);
  - the `label` in `main` (`:390`) and its uses.
- **Unchanged:**
  - the Secret functions (`normalizeForSecret`, `mentionsSecret`, `bodyMentionsSecret`, `cutLine`, `analyzeNote`) and the order in which they run;
  - `parseImageRefs`, `isInside`, rules 1-3, the realpath gate, the size and type checks, the hash dedupe and the primary logic.
- **`.d.mts`:** gains only `rel?` on the `resolveImage` result.
- **Tests:** the only existing assertion changed is `:367`, as the brief allowed. The rest are additions (`:370-377`, `:386-419`, `:423-424`).

### Q7: checks

Run in PowerShell from `apps/web`, using the real `$LASTEXITCODE`.

- **`npx vitest run src/lib/engine/import-reference-images.test.ts --reporter=verbose`: exit 0.**

  ```
   ↓ resolveImage > refuses a symlink that points outside the folder 0ms
   ↓ resolveImage with a separate images folder (--images) > refuses a symlink that points outside the images folder 0ms
   ✓ resolveImage with a separate images folder (--images) > refuses a directory junction that points outside the images folder, and never returns a path through it 2ms
   ✓ duplicate file names never pick the wrong image > (4 tests)
   ✓ parseArgs --images > rejects --images=x with a specific message 0ms
   Test Files  1 passed (1)
        Tests  133 passed | 2 skipped (135)
  ```

  The two skips are the file-symlink tests (EPERM). This matches the done note.

- **`npm run typecheck`: exit 0.** The output is `> web@0.1.0 typecheck` / `> tsc --noEmit`, with no errors.
- **`.mjs` line endings, by byte read:** `{"bytes":24949,"crlf":426,"bareLF":0,"bareCR":0}`. All CRLF.

## Not tested

- **The file-symlink tests without the skip:** creating a file symlink fails with EPERM on this machine.
- **`--apply`, real uploads, a real database, build, git:** all out of scope by rule.
- **The dry run of `main`** used a stubbed `fetch` with canned responses, not a database.

## Rule compliance

- **Files under review:** none edited.
- **Fixtures:** all probes used synthetic fixtures in this session's scratchpad (`C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r2rev\`).
- **Never opened or read:** campaign folders, vaults, `.env` files and Secret sections.
- **Not run:** `--apply`, uploads, network, database, supabase CLI, docker, git and build. No process was restarted.
