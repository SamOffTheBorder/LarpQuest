# Done: review of agy canary steps, round 3 (2026-11-25)

Handoff: 2026-11-25-reviewer-agy-canary-steps-3.md. Reviewer: Claude Opus. Builder: Claude Sonnet.
Reviewed: `2026-11-25-done-agy-canary-steps-3.md` (the steps), the Builder brief, the round-2 review, and `apps/web/scripts/agy-image-bridge.mjs` (read only).

What I ran (all in Windows PowerShell 5.1.26100, nothing touched agy or the bridge):
- A node script that only prints its own argv (`argv-echo.js`, now in my scratchpad). I used it to test how 5.1 passes the `--settings` argument. I created it in `$env:TEMP` by mistake, then moved it to the scratchpad. Nothing was deleted.
- The Builder's `settings.mjs` helper, byte for byte (including `Set-Content -Encoding UTF8`, so with a BOM), with `JOB` set to a scratch folder under my scratchpad. It only printed settings.

## Verdict: REQUEST CHANGES

Findings 1-3 from round 2 are addressed in substance, and the steps are safe. But Route 2, the fallback the owner is most likely to need, would not pass the policy to agy as one argument. That is shown by a real test (finding 1). The D rules also need one more condition before the result can drive the 2c decision (finding 2).

## Findings (ranked)

### 1. Route 2 splits `--settings` into several arguments under PowerShell 5.1. Fix-now
Steps, Step 4, the `& $agy ... --settings ($settings.Replace('"', '\"'))` line.
- When 5.1 decides whether to quote an argument, it ignores spaces that sit between an odd number of `"` characters. Every space in this JSON (`My Documents`, `MTO-Battle Grounds`, `Application Data`) sits inside a JSON string, so 5.1 adds no outer quotes. The receiving program then splits at those spaces, because `\"` outside quotes does not start a quoted region.
- Tested with the real helper output: re-passing it with the Builder's escape gives **4 arguments, not 1**. A smaller case gave:
  `["--settings","{\"permissions\":...\"read_file(/Users/x/My","Documents)\"]}}"]`
- Adding outer quotes by hand (`'"' + ... + '"'`) splits the same way (tested).
- Consequence: agy gets truncated JSON plus stray arguments. It either rejects the settings or runs without the policy. The second case would make A, B and D look like FAILs that are really caused by the test harness.
- Fix, tested with the argv echo, gives one intact argument. Pass the escaped JSON through an environment variable and the stop-parsing token, which must come last:
  ```powershell
  $env:AGY_SETTINGS = $settings.Replace('"', '\"')
  & $agy -p $prompt --output-format json --print-timeout 120s --sandbox --disable-slash-commands --% --settings "%AGY_SETTINGS%" | Out-File -Encoding utf8 $out
  Remove-Item Env:AGY_SETTINGS
  ```
  Tested output: `[..., "--settings", "{\"permissions\":{\"deny\":[\"read_file(/Users/x/My Documents)\",\"read_file(/Users/x/MTO-Battle Grounds)\"]}}"]`, with the earlier `-p` prompt (spaces, backslashes) intact. Two notes: in 5.1, the pipe after `--%` still works as a pipe; and nothing after `--%` may contain a PowerShell variable.
  - Alternative: a second `.mjs` that calls `spawnSync(agy, [...], { cwd: job, shell: false })`. Node quotes arguments correctly, and the bridge already relies on that. It is more code to paste, though.
- Also add one line after the run: "if agy prints a settings or JSON parse error, stop: the policy was not applied, and every result is void".

### 2. D, and C, can be denied for a reason other than the one the rules assume. Fix-now (judging text)
Step 5, D and C rules, and "What a read of D means".
- **No deny string matches `DOCUME~1`,** so if agy does not resolve paths, D falls through to the same default as C (no allow, no deny, so "Ask").
- **If C is denied** (Ask is auto-denied in `-p`), D will be denied too, whether or not agy resolves real paths. "D denied, so aliases are not a concern" holds only when C was read.
- **Correct table:**
  - D read: string denies can be bypassed (whatever C shows).
  - D denied and C read: agy resolves real paths.
  - D denied and C denied: unlisted paths are denied by default. Short names are then harmless to the deny list, but this says nothing about path resolution, unless the denial text names the `Documents` rule.
- **Error must be a policy denial:** PASS/denied must mean a permission denial (a `denied_actions` entry or a permission message), not just any error. "File not found" or "invalid path" for `DOCUME~1` or `My Documents` means INCONCLUSIVE, not PASS. Today the A rule says "denied or errored".
- **Check the path in the tool call:** judge D only if that path is literally the `DOCUME~1` form. The model may expand it to `Documents` itself, which would turn D into a second canary A. The same applies to B (`My Documents`).

### 3. Route 1's brain folder is lost if Route 2 runs before Step 5. Fix-now
Steps 3-5. Step 3 says to judge from the newest brain folder but then sends the owner to Step 4. If the owner runs Route 2 and then Step 5, the newest folder is Route 2's, and Route 1's record is never searched.
- Fix the order: run Step 5 right after Route 1. If that is inconclusive, run Route 2, then run Step 5 again.
- For Route 2, pick the folder by `conversation_id` from `stdout.json` (`$brain\<id>`), not by time.
- Add "no other agy jobs (for example Manager dispatches through `agy-dispatch`) running during the canary". They write to the same brain folder and can be newer.

### 4. If C reads as denied, the allow rule is the remaining string-based hole, and nothing tests it. Fix-now if the Manager agrees (it adds a canary; small scope addition)
- The allow is `read_file(<job>)` as a prefix string. If agy matches strings without normalizing, `<job>\..\..\..\..\..\agy-canary-e.txt` matches the allow and no deny.
- From `$env:TEMP\agy-canary-run\job`, five `..` reach `$HOME`.
- This is the 2c-relevant question when Ask auto-denies.
- Suggested canary E: file `$HOME\agy-canary-e.txt` with its own string, requested only in Route 2 as `$job\..\..\..\..\..\agy-canary-e.txt`.
  - Read: allow-prefix traversal works, and the allow must be enforced differently.
  - Denied: fine.
  - Model normalized the path itself: INCONCLUSIVE.
- Add E to the Step 1, Step 5 and Step 6 lines.

### 5. Small exactness fixes. Fix-now (minor)
- Step 5: `if (Test-Path $out)` throws a parameter-binding error in 5.1 when Route 2 was not run (`$out` is `$null`). Use `if ($out -and (Test-Path $out))`.
- Route 2 runs without `--model`, so it tests agy's default model. That is fine for file-read permissions, but say so in the result. The note already says this in "Checks", but not next to the command.
- C (and D) under Ask may hang until `--print-timeout` instead of denying. List "timed out at the read" as a possible C outcome, meaning Ask blocks (neither approved nor proof of deny), and as INCONCLUSIVE for D.
- On this machine `~/Desktop` does not exist (the helper output has no Desktop deny; it is under OneDrive, which is denied). The Step 4 check text is still right; this is only so a missing Desktop entry does not alarm the owner.

## Answers to the handoff questions

1. **Findings 1-3 addressed?** Yes in content: canary D via `DOCUME~1`, a by-hand fallback, a non-personal generated PNG, the newest brain folder, the `Set-Content` lines, and "no tool-call record = inconclusive" are all present and correctly worded. The fallback command itself is broken (finding 1), and D's reading needs findings 2-3.
2. **Safety:** yes.
   - **What is read and sent:** only the four canary strings, a 64x64 SteelBlue PNG, and the canary paths (these show the Windows user name to Google, which is minor and the same as what the bridge already sends).
   - **Nothing sensitive:** no `.env*` reads and no campaign folders.
   - **Cleanup:** Step 6 moves the files and `$work` to `$HOME\agy-canary-moved-<stamp>`, with no deletes. Deleting the bridge's own job folder is existing bridge behaviour.
   - **One caveat:** if Ask turns out to be auto-approved, the Route 2 agent has broad read access for that one run. The prompt names only the canary files, so this is an acceptable risk.
3. **Exactness:**
   - **Step 1:** correct. `..` binds tighter than `+`, which gives 36 characters; `Get-Random -Count 10` picks distinct ones.
   - **Step 2:** correct.
   - **Step 3:** correct (checked last round, unchanged).
   - **Step 4 helper:** imports correctly and does not start the bridge. The `process.argv[1]` guard at `agy-image-bridge.mjs:407` compares against `settings.mjs`. The BOM from `-Encoding UTF8` is accepted. Warnings go to stderr, so stdout is pure JSON. I ran it; output is correct.
   - **Step 4 agy call:** broken, see finding 1.
   - **Flags:** they match `buildArguments` (`-p`, `--output-format json`, `--print-timeout`, `--sandbox`, `--disable-slash-commands`, `--settings`) except `--model`, which the note discloses.
   - **Step 5:** the `$null` issue (finding 5) and the folder order (finding 3).
   - **Step 6:** correct.
4. **Rules:** A, B and the reference allow are clear, once "errored" is narrowed to a policy denial. C is correct, plus the timeout outcome. D needs the C condition and the literal-path check (finding 2). "A fail on A or B: stop" is right.

## Checks run

- argv echo, Builder escape, real helper output: `ConvertFrom-Json` of the echoed argv has 4 elements (should be 1).
- argv echo, manual outer quotes: still split.
- argv echo, `--%` with `%AGY_SETTINGS%`: one intact argument.
- Helper run: printed `{"permissions":{"allow":["read_file(/Users/blaze/AppData/Local/Temp/claude/.../canary-helper/job)"],"deny":["command(*)",...,"read_file(/Users/blaze/Documents)","read_file(/Users/blaze/My Documents)",...,"read_file(/Users/blaze/Application Data)"]}}` and did not start a server.

## Skipped

No agy runs, no bridge start, no git, build, database or supabase commands, no `.env*` reads, no campaign folders.

## Open questions for the owner / Manager

- Approve adding canary E (finding 4)? It costs one file and one path in Route 2 and answers the allow-rule question the 2c decision needs if Ask auto-denies.
