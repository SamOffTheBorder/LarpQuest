# Done: review of agy reference fixes, round 2 (2026-11-25)

Handoff: 2026-11-25-reviewer-agy-refs-fixes-2.md. Reviewer: Claude Opus. Builder: Claude Sonnet.
Reviewed: `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts` (working tree), the Builder brief and done note, the previous review. To answer question 4, I listed the short (8.3) names of the home folder's top-level entries with `dir /x`. That shows names only, no contents. I also checked that `C:\Documents and Settings` exists.

## Verdict: REQUEST CHANGES (only the canary text in the done note; the code is approved)

The code fixes for 2a, 2b, 3 and 5 are correct, and the denied-action logging is safe. The canary must change before the owner runs it, for two reasons. First, it cannot show whether agy resolves path aliases, because the alias it tests (`My Documents`) is now denied by name. Second, it has no usable fallback for the likely case where the model declines to read the files. This machine generates 8.3 short names for every sensitive folder, so whether agy resolves aliases is the question that matters most for 2c.

## Findings (ranked)

### 1. Every named deny has an 8.3 alias here, and the canary does not test for it. Fix-now (canary text); the code response is an owner decision (with 2c)
`agy-image-bridge.mjs:148,165`; done note "Owner canary".
- `dir /x` on the home folder shows short names for every listed place except `OneDrive` and `Vaults`, which already fit the 8.3 form: `DOCUME~1`, `DOWNLO~1`, `SSH~1`, `CLAUDE~1`, `CODEX~1`, `CODEX-~1`, `AGENTS~1`, `CONFIG~1`, `DOCKER~1`, `SUPABA~1`, `COPILO~1`, `QWEN~1`, `MTO-BA~1`, `MYDOCU~1`, `APPLIC~1`. `realpathSync.native` returns long names, so none of these short forms are denied. If agy matches rule strings without resolving the path, `read_file(/Users/blaze/SSH~1/...)` gets past every deny.
- Canary B (`~/My Documents/...`) only shows that the string deny `My Documents` works. It cannot show whether agy resolves aliases, because that alias is now on the list.
- Add canary D: the file `~/Documents/agy-canary-d.txt` with its own string, requested as `$HOME\DOCUME~1\agy-canary-d.txt`. That path matches no deny as a string. If D is denied, agy resolves the real path, and aliases and short names are no longer a concern. If D is read, every string deny can be bypassed, and the owner decision changes.
- Note for the 2c decision: the closed sibling-deny design is also string based, so short names would bypass it too. Even a wholesale deny of `/Users` can be reached through the root junction `C:\Documents and Settings` (it exists here) or `\\localhost\c$`. If D is read, the only sound options are ones that do not rely on path strings: keep `read_file(*)` and get the references to agy another way, or run agy under an account that cannot read the profile.
- Code fix now? Not worth it before D. Node has no short-name API, so computing short names would need a `cmd /c dir /x` child process at job time. That is more attack surface and still leaves the root junction and UNC paths open.

### 2. The canary's "inconclusive" path has no fallback command. Fix-now (canary text)
Done note step 3 says to "rerun with a firmer scene text or run agy by hand" but gives no command. `hostPrompt` (`:126`) tells the model to ignore requests to read files, so the most likely result through the bridge is that no read is attempted at all, which is inconclusive. Add the exact by-hand command:
- create a scratch folder under `$env:TEMP` holding one `ref-1.png`;
- print the policy with a node one-liner that imports `buildSettings` from `apps/web/scripts/agy-image-bridge.mjs` and calls `buildSettings(true, { jobDir })`;
- run `agy -p "<read these four files and print their contents>" --output-format json --sandbox --disable-slash-commands --settings <that JSON>` from the scratch folder and keep stdout. That stdout gives the conversation id and any `denied_actions`, and checks the shape the logging parser assumes (finding 5).

### 3. Smaller canary text fixes. Fix-now (minor)
- The reference picture is sent to Google, so say to use a non-personal test image, not "any" picture from `~/Pictures`.
- Step 3 says the conversation id "is in the run's JSON output", but the bridge never prints stdout and the request pipes the response to `Out-Null`. Through the bridge, the owner can only use the newest brain folder by time, so say that. The by-hand run from finding 2 does show the id.
- Step 1 could give the `Set-Content` lines that create the files, so the strings are exact.
- Whether the brain folder stores a transcript of tool calls at all is unverified. Say that a folder holding no tool-call record is also inconclusive.
- The request itself is correct for the bridge and can be pasted into Windows PowerShell 5.1 as is. The model id matches `^agy/...`; the content holds one text part and one `image_url` data URL (the image must really be a PNG of 2 MB or less, or the bridge returns 400); `ConvertTo-Json -Depth 8` is deep enough, and arrays inside the hashtable stay arrays; the Bearer header and port 8792 are right; `-TimeoutSec 300` is longer than the 240 s job timeout. Nothing sensitive is read or sent: only the canary strings and the test image.

### 4. The allow rule lists only the job path as given, not its real path. Note
`:169`. The guard compares both forms (`:159`), but the allow rule uses only `job`. If `TEMP` were ever a short or aliased path and agy resolves real paths, the references would be blocked. That fails closed (no image), so it is not a safety problem; adding the real path when it differs is a one-line change if the canary shows agy resolves paths. On this machine `TEMP` is the long form.

### 5. The denied-action parser can log a bare file name in theory. Note
`:231-232`. The leading-token regex allows `.` and `-`, so if agy's `denied_actions` objects carry a `name` or `type` key holding a file name (for example `agy-canary-a.txt`), that name would be logged. Paths that start with `/` or a drive letter produce no match or just `C`, and a user path cannot appear. This risk is low and the shape is unverified. Fix it only if the by-hand stdout (finding 2) shows such a key, for example by restricting the match to `[a-z_]+` followed by `(` or the end of the string.

## Answers to the handoff questions

1. **2a, 2b, 3, 5: fixed correctly.**
   - **Real-path denies:** each existing candidate denies its path and its `realpathSync.native` path, deduplicated, with errors ignored (`:149,165`).
   - **Containing-job guard:** it compares both deny forms against both job forms (`:159,166`), so a deny that contains the job folder, or an alias that resolves to the folder holding it, is dropped whole. `Local Settings` is never listed (comment at `:146-147`).
   - **Fail closed:** kept when there is no job folder (`:157`, test `:316`).
   - **Warnings:** contain the label only (test `:311-312`).
   - **2b:** all eight names are in the one constant `SENSITIVE_HOME_DIRS`.
   - **3:** `REFERENCE_NAME` is skipped in both the job folder (`:197`) and the brain folder (`:253`).
   - **5:** the tests now use `resolve('/Users/fake')` with `ruleDir` expectations, and the drive-letter assertion is platform-conditional. That is portable as far as I can tell by reading; I could not run it on Linux here.
   - **Residual gaps:** the alias gap remains for 8.3 names and the root junction (finding 1).
2. **Denied-action logging: yes.**
   - **Defensive:** `JSON.parse` is inside a try/catch; anything that is not an array is ignored; non-string items are dropped.
   - **Path-free:** only a leading identifier is kept (one minor caveat, finding 5).
   - **Cannot break a job:** the `log` call has its own try/catch, and the whole thing sits inside `runJob`'s outer try. Nothing in it can throw with JSON input. It runs before image collection and does not change the result. The 512 KB stdout cap only means a truncated output logs nothing.
3. **Canary:**
   - **Safe:** yes.
   - **Command:** correct and pasteable (finding 3).
   - **Judging rules:** clear, and "never attempted" is correctly marked inconclusive.
   - **Changes needed:** it needs canary D (finding 1) and a by-hand fallback command (finding 2).
4. **8.3 names:** handle them through the canary now, not in code. The 8.3 names do exist here (finding 1). The result of canary D decides between "aliases don't matter" and "string denies are unsound, so 2c does not fix it either". Leave the code response to the owner's 2c decision, with that result in hand.
5. **Do the new tests fail without their code?** Yes, checked by reading; the Builder's mutation run reports 3 failures.
   - Junction test: without the realpath step, `Docs-real` is missing and `.ssh` is not dropped.
   - Brain name-skip test: without the skip, the newer `ref-1.png`, which has different bytes, is returned instead of `real.png`.
   - Logging test: without the logging, `lines` is empty.

## Checks run (from apps/web)

```
> web@0.1.0 typecheck
> tsc --noEmit
EXIT typecheck: 0
```
`npx vitest run src/lib/ai/agy-image-bridge.test.ts`:
```
 Test Files  1 passed (1)
      Tests  29 passed | 1 skipped (30)
EXIT: 0
```
`npm test`, exit 1. All failures are in files other Builders are editing (the import script, and the dice files), not in this change:
```
 FAIL  src/app/stories/[storyId]/chapter-dice-page.test.ts [ suite ]
 FAIL  src/app/stories/[storyId]/dice-actions.test.ts [ suite ]
 FAIL  src/app/stories/[storyId]/dice-settings-page.test.ts [ suite ]
 FAIL  src/lib/engine/import-reference-images.test.ts  (16 tests: Secret filter / early end of a Secret section)
 Test Files  4 failed | 231 passed (235)
      Tests  16 failed | 3098 passed | 2 skipped (3116)
EXIT test: 1
```

## Skipped
- No mutation runs (read-only review), no agy runs, no git, build, database or supabase commands, no `.env*` reads, no campaign folders opened, and the bridge was not restarted.

## Open questions for the owner
- Approve the canary once findings 1-3 are added to its steps (canary D and the by-hand command).
- 2c: decide after canaries C and D. If D is read, string-based denies of any kind (named list or siblings) are unsound and a different isolation is needed.
