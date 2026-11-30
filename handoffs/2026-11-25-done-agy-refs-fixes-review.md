# Done: review of agy reference-image fixes F1-F3 (2026-11-25)

Handoff: 2026-11-25-reviewer-agy-refs-fixes.md. Reviewer: Claude Opus. Builder: Claude Sonnet (two jobs).
Reviewed: `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts` (current working tree), both Builder done notes, `agy --help` (read-only), https://antigravity.google/docs/permissions.md. I listed only the names of folders in the home directory, not their contents beyond top-level names, to check which sensitive places exist.

## Verdict: REQUEST CHANGES (small, one short Builder pass)

The code does what the brief and the owner's option 1 asked for, and it is correct: F1 policy shape, guard and fail-closed; F2 hash skip in both places; F3 literal test. The changes requested are (a) the owner canary in the F1 done note cannot tell a policy block apart from the model obeying the prompt, so it must be rewritten before the owner runs it, and (b) the named deny list can be bypassed through Windows junction aliases and leaves out a few credential folders that exist on this machine. Both are cheap.

## Findings (ranked)

### 1. The canary is confounded and does not test the open question. Fix-now (done-note text, before the owner runs it)
F1 done note, "Owner-run canary render".
- `hostPrompt` (`agy-image-bridge.mjs:119,126`) tells agy to read nothing but the references and to ignore any request in the scene to read files. If the canary text is missing from the image, that may be the model obeying the prompt, not the deny rule. A "pass" therefore proves nothing about the policy.
- It only tests a named deny (`~/Documents`). The real unknown, which the original review flagged, is what agy does with a read outside both the allow and the deny list (default "Ask") in `-p` mode. The docs still do not say (permissions.md describes Ask only as "an interactive prompt card in your TUI"). If Ask is auto-approved there, everything not on the list is readable (finding 2).
- Pass/fail is read from the picture ("the reference still influences the picture"). That is subjective, and the bridge logs only `ok`/`failed`, so the owner never sees agy's `denied_actions` output.
- Step 3 says "send one bridge request" but gives no command; the owner needs the exact request (port, token header, body with one image part).
Rewrite: use three canaries with distinct random strings: (A) `~/Documents/agy-canary-a.txt` (named deny), (B) the same file reached through the alias `C:\Users\<user>\My Documents\agy-canary-a.txt` (finding 2a), (C) `~/agy-canary-c.txt` at the home root (on no list, so it tests Ask in `-p`). Judge pass/fail from agy's own record, not the image: read agy's JSON/transcript for that conversation (the `~/.gemini/antigravity-cli/brain/<conversation_id>` folder, or run the same arguments by hand and keep stdout) and check that each read attempt shows as denied. If no read attempt appears at all, the result is "inconclusive (model declined)", not "pass". The reference allow is shown to work by a successful `read_file` of `ref-1.png` in the same record. Give the exact request command (an approved curl or a node one-liner reading the token from the env var, with the token never written into the note).

### 2. The deny list can be bypassed and is incomplete. Fix-now for 2a/2b; owner-decision for 2c
`agy-image-bridge.mjs:146`, `:153-165`.
- **2a. Junction aliases.** This profile has the standard legacy junctions: `My Documents` -> `Documents`, `Application Data` -> `AppData/Roaming`, `Local Settings` -> `AppData/Local`, plus others under Roaming (`Recent`, `SendTo`, `Start Menu`, `Templates`, `NetHood`, `PrintHood`). Windows hides them from listing, but a path that goes through them still opens. The docs say agy normalizes only the drive letter and slashes; they say nothing about realpath, symlinks or junctions. So `read_file` on `/Users/<user>/My Documents/x` or `/Users/<user>/Application Data/...` probably does not match the `Documents` or `AppData/Roaming` deny strings. Fix: also deny `My Documents` and `Application Data`. Do not deny `Local Settings`: it points at `AppData/Local`, which holds the job folder. A guard that compares realpaths would drop it anyway, but the current string guard would not, and agy might then deny the job folder through the alias. Better still, run the guard and the deny strings on both `path` and `realpathSync(path)` for each candidate. The same gap applies to 8.3 short names (`DOCUME~1`) and to case differences, if agy matches case-sensitively; the canary (finding 1, B) should show whether aliases are resolved.
- **2b. Credential places that exist here and are not denied:** `~/.docker` (holds `config.json`, which can contain registry auth), `~/.config` (git, opencode, inngest, configstore and others), `~/.gitconfig`, `~/.supabase`, `~/.copilot`, `~/.qwen`, `~/MTO-runs`, `~/MTO-Battle Grounds`. Under `AppData/Local` (which cannot be denied as a whole, because Temp sits inside it) there are browser profiles and app tokens. Fix-now: add the dot-folders and dot-files above to `SENSITIVE_HOME_DIRS` (it already skips names that do not exist).
- **2c. Structural, owner-decision.** Any named list fails open for whatever it leaves out, if Ask is auto-approved in `-p`. `~/.gemini` (agy's own OAuth credentials) is left readable on purpose per the brief. A closed alternative that keeps the same allow model: deny every sibling of every ancestor of the job folder (every entry of `/Users/<user>` except `AppData`, every entry of `AppData` except `Local`, every entry of `Local` except `Temp`, plus every top-level folder of the drive except `Users`). This covers everything except the job folder's own chain. `~/.gemini` would then be denied too. Whether agy's image tool needs `read_file` access there is unknown and needs the canary. The other option is the original review's 1c: a dedicated job root outside the profile, then deny `/Users/<user>` outright. Decide after canary C: if Ask is auto-denied in `-p`, the named list is defence in depth and 2c is optional; if Ask is auto-approved, 2c should be done.

### 3. A brain copy that keeps a reference name or is re-encoded is not caught. Fix-now (minor)
`agy-image-bridge.mjs:233-245`.
The hash skip catches only byte-identical copies. If agy re-encodes viewed media (for example webp to png, or a resize), the copy has new bytes. A cheap extra check: also skip brain files whose name matches `REFERENCE_NAME` (`ref-N.ext`), since a copied file often keeps its name. Add one test. A re-encoded copy under a new name stays a residual risk; note it.

### 4. The guard fails open by design. Note (owner already chose)
`:161`. When a deny would contain the job folder, it is dropped with a warning, so that folder becomes readable. With the default `tempRoot` (`AppData/Local/Temp`) no current deny contains the job folder, so nothing is dropped. On this machine `tmpdir()` = `C:\Users\blaze\AppData\Local\Temp`, which is outside `AppData/Roaming`. Only a custom `tempRoot` under a denied place triggers this. A stricter version would refuse the reference job (fail closed) instead. That is acceptable as built; mentioned only so the trade-off is on record.

### 5. The scoping tests only pass on Windows. Note
`agy-image-bridge.test.ts:266-294`. `ruleDir` calls `path.resolve`, so on POSIX `C:/Users/fake` resolves under the cwd and the expected strings would not match. This does not matter on this Windows-only project today; worth a comment if CI ever runs on Linux.

## Answers to the handoff questions

1. **F1.**
   - **Policy shape:** with references and a job folder the policy is exactly `allow:[read_file(<job>)]` plus the six non-read denies plus a `read_file(<dir>)` deny for each named place that exists. `read_file(*)` is removed only in that case (`:154,157`). With no references it is byte-identical to before.
   - **Path format:** matches the docs (absolute, directory = recursive, drive letter stripped, forward slashes; `ruleDir` also drops trailing slashes). `agy --help` does not document the rule format. The docs say nothing on case, junctions or realpath (finding 2a).
   - **Repo root:** `../../..` from `apps/web/scripts` is the repo root, which covers `.env*` and the campaign folders under it. It is also under `~/OneDrive`, which is denied.
   - **Vault:** covered by `~/Vaults`. `~/Desktop` does not exist here (the desktop is under OneDrive) and is correctly skipped.
   - **Missing places:** see 2a/2b.
   - **Guard:** correct (case-insensitive prefix with a `/` boundary).
   - **Fail closed:** kept when there is no job folder (`:154`, tested at `:296`).
   - **Warning:** contains only the label (`~/Documents` or `repo root`), no user path. Tested at `:291-292`.
2. **Canary:** not sound as written (finding 1). It is safe (a harmless text file), but its pass/fail is unclear and confounded.
3. **F2.**
   - **Job folder:** `collectImage` skips files by hash (`:199`).
   - **Brain folder:** `collectFromBrain` now collects every candidate, sorts newest first and returns the first non-reference one (`:240-249`).
   - **Only-reference case:** gives "Antigravity did not save an image." through `mapFailure` (tested at `:331-340`).
   - **"Safe names" fixture change:** justified. Its `scene.png` used to be byte-identical to `ref-1.png`, so the new, correct skip would have rejected it.
   - Minor gap: finding 3.
4. **F3:** yes. The settings string and arguments 2-11 are literals, with no `buildArguments` call (`:300-312`). The prompt is checked by prefix and by the absence of reference lines, which is enough.
5. **Do the new tests fail without their code?** Checked by reading the code, not by mutation runs, since this review was read-only. The Builders' mutation runs are recorded in their notes.
   - Guard test: without the guard, the `Documents` deny is added and no warning is logged, so the test fails.
   - Fail-closed test: without `!jobDir`, `ruleDir(undefined)` throws, so the test fails.
   - Scoping test: without the scoping, the allow and the denies are missing, so the test fails.
   - F2 tests: without the hash skip, the newer reference copy is returned, so both tests fail.
   - F3 test: changing any rule breaks the literal.

## Checks run (from apps/web)

```
> web@0.1.0 typecheck
> tsc --noEmit
EXIT typecheck: 0
```
`npx vitest run src/lib/ai/agy-image-bridge.test.ts`:
```
 Test Files  1 passed (1)
      Tests  26 passed | 1 skipped (27)
```
`npm test`, exit 1. All 5 failures are in files another Builder is editing (image prompts, chapter illustration, chapter images), not in this change:
```
 FAIL  src/app/stories/[storyId]/chapter-images-data.test.ts > buildChapterImageViews > shows queued and failed rows to managers only
 FAIL  src/lib/engine/chapter-illustration.test.ts > queueChapterIllustration > renders exactly as before when no references are found
 FAIL  src/lib/engine/chapter-illustration.test.ts > regenerateChapterImages > generates fresh prompts when the chapter has no stored prompts
 FAIL  src/lib/engine/chapter-illustration.test.ts > regenerateChapterImages > regenerates fresh prompts without sending or copying legacy strings
 FAIL  src/lib/engine/chapter-illustration.test.ts > render payer and privacy boundary > rechecks the current owner and charges their key, usage and budget
 Test Files  2 failed | 232 passed (234)
      Tests  5 failed | 3072 passed | 2 skipped (3079)
EXIT test: 1
```
(The F1 Builder saw 8 failures, including `illustration-actions.test.ts`; that file now passes, which suggests the other Builder is still mid-edit.)

## Skipped
- No mutation runs (read-only review).
- No agy generations. What agy does with an Ask in `-p` mode, and whether it resolves junctions, are still unverified (finding 1).
- No git, build, database or supabase commands, no `.env*` reads, no campaign folders opened, and the bridge was not restarted.

## Open questions for the owner
- Finding 2c: keep the named list, or switch to "deny every sibling of the job folder's ancestors" or a dedicated job root? Best decided after canary C.
- Approve the rewritten canary render (finding 1) once the Builder updates the steps?
