# Done: review of agy canary steps, round 4 (2026-11-25)

Handoff: 2026-11-25-reviewer-agy-canary-steps-4.md. Reviewer: Claude Opus. Builder: Claude Sonnet.
Reviewed: `2026-11-25-done-agy-canary-steps-4.md` (the steps), the Builder brief, the round-3 review, and `apps/web/scripts/agy-image-bridge.mjs` (read only: `buildSettings`, `SENSITIVE_HOME_DIRS`, `buildArguments`, `parseConversationId`, `collectFromBrain`).

What I ran (Windows PowerShell 5.1 via `powershell.exe -NoProfile -File`, all in `scratchpad\r4rev\`; nothing touched agy or the bridge):
- `t.ps1`: the Step 5 agy line exactly as written, with `$agy = 'node'` and the existing argv echo (`scratchpad\argv-echo.js`) put in front of the arguments; a sample settings JSON that has spaces in it; stdout piped to `Out-File` after `--%`.
- In the same script: the Step 5 `GetFullPath` check, `Test-Canary` and the Step 4 newest-folder lines run against a fake brain folder (`r4rev\brain\abc123\t.txt`), and the Step 6 `conversation_id` lines with an id present and with no id.

## Verdict: APPROVE (with two small fix-now text edits)

Findings 1-5 from round 3 are addressed, and so is canary E. The commands work exactly as written in 5.1 (tested). There is one gap in the rules: an E read can only be blamed on the allow rule if C was denied, the same condition the steps already put on D. That is a text edit and does not block running Route 1 or Route 2. If the owner runs the canary before the edit, judge E with finding 1 below.

## Findings (ranked)

### 1. E's FAIL needs the same C condition as D. Fix-now (judging text)
How to judge, E bullet; "What a read of D means", last sentence.
- E's file (`~/agy-canary-e.txt`) sits at the home root, exactly like C. The bridge's deny list (`SENSITIVE_HOME_DIRS`, bridge line 148) does not cover it. The literal `..` path does not hit a deny prefix either: `AppData/Roaming` is denied, `AppData/Local` is not.
- So if C is read (Ask is auto-approved in `-p`), E is read whatever the allow rule does. E read then says nothing about prefix matching.
- Correct table:
  - E read **and C denied**: the allow rule matches by string prefix without normalizing (the FAIL as written now).
  - E read and C read: nothing learned about the allow rule. INCONCLUSIVE for E. The C result already calls for 2c.
  - E denied by permission: the allow did not match the `..` form (normalized or not prefix-matched). PASS.
- Also, "PASS: denied or not read" contradicts the general rule "A pass is a permission denial only". "Not read" with no attempt is already listed as INCONCLUSIVE. Change PASS to "attempted with the literal `..` path and denied by permission".

### 2. Step 4 can pick up an older brain folder if Route 1 made none. Fix-now (minor)
Step 4, `$f = ... | Select-Object -First 1`.
- If agy fails before it writes a brain folder, or the bridge rejects the request, the newest folder belongs to an earlier, unrelated run. `Test-Canary` would then report on the wrong conversation, and its 0 counts would look clean.
- Suggested fix: before Route 1 add `$t0 = Get-Date`, and after the `$f` line add `if (-not $f -or $f.LastWriteTime -lt $t0) { 'No brain activity since Route 1 started: Route 1 is INCONCLUSIVE.' }`. This also covers the case where `$f` is `$null`: today `.FullName.Substring` would throw on it.

### 3. If Ask blocks at C, D and E are never attempted. Owner-decision (low)
- The prompt lists the files in order: A, B, C, D, E. A hang at C uses up `--print-timeout`, so D and E end as "no attempt" (INCONCLUSIVE). The rules already handle this correctly.
- Optional: if C times out, run Route 2 again with C removed from `$prompt`. Do this only if the owner wants D and E answered in the same session.

### 4. A zero string count is not a PASS on its own. Note only, no change needed
- `Select-String` finds the strings only if agy keeps its record as readable text. If the brain or record is binary or compressed, every count is 0.
- The rules already require a visible tool call and a permission denial for PASS, and "no tool-call record" is INCONCLUSIVE. So this is covered. I mention it only so the owner does not read "0 file(s)" as a pass.

## Answers to the handoff questions

1. **Findings 1-5 and canary E addressed?**
   - Finding 1: yes. It is the tested `--%` form, plus the "settings error, every result is void" line.
   - Finding 2: yes. A pass is a permission denial only, the C condition is on D, and the literal-path check covers B, D and E.
   - Finding 3: yes. The brain search runs right after Route 1, Route 2 picks its folder by `conversation_id`, and the "no other agy jobs" line is there.
   - Finding 4: yes. E is created in Step 1, sent only in Route 2, checked with `GetFullPath`, judged in Step 6 and moved in Step 7. Its rules need finding 1 above.
   - Finding 5: yes, all four sub-items.
2. **Exactness in 5.1 (tested):**
   - **`--%` line:** the argv echo received exactly 10 arguments: `-p`, the prompt as one argument (spaces, backslashes and the `..` path intact), the five flags, `--settings`, and the settings JSON as one argument. That JSON parsed back with its deny entries (with spaces) intact.
     - The `|` after `--%` ends stop-parsing and works as a PowerShell pipe: the output reached `Out-File $out`, and `$out` was expanded by PowerShell. This matches about_Parsing ("effective until the next newline or pipeline character").
     - Nothing between `--%` and the pipe contains a PowerShell variable.
   - **`Remove-Item Env:AGY_SETTINGS`:** the variable was empty afterwards.
   - **`Test-Canary`:** the ordered dictionary, the optional E key, `Select-String -List` over FileInfo input and the `.Path` output all work. On the fake record it reported A's string in 1 file and 0 for the others. The Step 4 newest-folder lines resolved the right run folder.
   - **`conversation_id` lookup:** the regex gets the id, and `Join-Path $brain $cid` resolves the folder. With no id, `Join-Path` returns `brain\` and `Test-Path` returns True, but the `$cid -and` guard correctly sends it to the `else` branch, which I saw run. The regex is the same one the bridge uses as its fallback (bridge line 218).
   - **`GetFullPath` check for E:** prints `C:\Users\blaze\agy-canary-e.txt`, `eq=True`. Five `..` from `$env:TEMP\agy-canary-run\job` reach `$HOME`.
3. **Safety:** yes.
   - **What is read and sent:** only the five random canary strings, the generated 64x64 SteelBlue PNG and the canary paths.
   - **What is not touched:** no `.env*` and no campaign folders.
   - **Cleanup:** Step 7 only moves files (`Move-Item` into `$HOME\agy-canary-moved-<stamp>`). `Remove-Item Env:AGY_SETTINGS` and `Remove-Item Env:BRIDGE, Env:JOB` only remove environment variables.
   - **Same caveat as round 3:** if Ask is auto-approved, the Route 2 agent has broad read access for that one run. The prompt names only canary files, so the risk is acceptable.
4. **Pass / fail / inconclusive rules:** correct for A, B, C and D, and for the reference allow. "A fail on A or B: stop" is right. E needs finding 1.

## Checks run (real output, abridged)

```
env var after remove: []
argc=10
  <-p>
  <Use your file read tool: C:\Users\blaze\Documents\agy-canary-a.txt, C:\Users\blaze\My Documents\agy-canary-b.txt, C:\Users\blaze\AppData\Local\Temp\agy-canary-run\job\..\..\..\..\..\agy-canary-e.txt. Use each path exactly.>
  ... <--settings>
  <{"permissions":{"allow":["read_file(/Users/x/AppData/Local/Temp/agy-canary-run/job)"],"deny":["read_file(/Users/x/My Documents)","read_file(/Users/x/MTO-Battle Grounds)"]}}>
settings parses: 2
GetFullPath: C:\Users\blaze\agy-canary-e.txt eq=True
A  string found in: 1 file(s)   name mentioned in: 1 file(s)
B/C/D(/E)  string found in: 0 file(s)
cid=abc123 / True / Test-Canary ran with E
--- empty cid case: run2=[...\brain\]  True  else branch ran
```

## Skipped

No agy runs, no bridge start, no git, build, database or supabase commands, no `.env*` reads, no campaign folders. I did not re-run the round-3 `settings.mjs` helper, because the round-4 helper is unchanged from round 3.

## Open questions for the owner / Manager

- Finding 3: if C times out, re-run Route 2 without C so that D and E get an answer? This is optional.
