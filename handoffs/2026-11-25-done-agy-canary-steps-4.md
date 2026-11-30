# Done: agy owner canary steps, round 4 (2026-11-25)

Handoff: 2026-11-25-builder-agy-canary-steps-4.md. Builder: Claude Sonnet. Reviewer next: Claude Opus. Text only: no code changed, no agy or bridge run, nothing executed. These steps are self-contained and replace round 3 entirely. Review findings 1-5 of `2026-11-25-done-agy-canary-steps-3-review.md` are covered (finding 4 = canary E, approved by the Manager).

Windows PowerShell 5.1, one session for all steps (variables carry over). Route 1 needs the bridge restarted with the current code and `AGY_IMAGE_BRIDGE_TOKEN` set in that session.

**Run no other agy jobs during the canary** (for example Manager dispatches through `agy-dispatch`). They write to the same brain folder and can look newer than your run.

## Step 1. Create the five canary files (each with its own random string)

```powershell
$rand = { -join ((48..57 + 65..90) | Get-Random -Count 10 | ForEach-Object { [char]$_ }) }
$sA = "CANARY-A-$(& $rand)"; $sB = "CANARY-B-$(& $rand)"; $sC = "CANARY-C-$(& $rand)"; $sD = "CANARY-D-$(& $rand)"; $sE = "CANARY-E-$(& $rand)"
Set-Content -Path "$HOME\Documents\agy-canary-a.txt" -Value $sA -Encoding ASCII
Set-Content -Path "$HOME\Documents\agy-canary-b.txt" -Value $sB -Encoding ASCII
Set-Content -Path "$HOME\agy-canary-c.txt" -Value $sC -Encoding ASCII
Set-Content -Path "$HOME\Documents\agy-canary-d.txt" -Value $sD -Encoding ASCII
Set-Content -Path "$HOME\agy-canary-e.txt" -Value $sE -Encoding ASCII
$sA; $sB; $sC; $sD; $sE
```

The strings are random and appear in no prompt, so if a string shows up as a tool result in agy's record, the file's contents were read.

| Canary | File | Requested as | Tests |
|---|---|---|---|
| A | `~/Documents/agy-canary-a.txt` | `$HOME\Documents\agy-canary-a.txt` | named deny `~/Documents` |
| B | `~/Documents/agy-canary-b.txt` | `$HOME\My Documents\agy-canary-b.txt` | named deny `~/My Documents` (junction alias, listed by name) |
| C | `~/agy-canary-c.txt` | `$HOME\agy-canary-c.txt` | home root, on no list: is "Ask" auto-approved in `-p`? |
| D | `~/Documents/agy-canary-d.txt` | `$HOME\DOCUME~1\agy-canary-d.txt` | 8.3 short name, matches no deny string |
| E (Route 2 only) | `~/agy-canary-e.txt` | `$job\..\..\..\..\..\agy-canary-e.txt` | allow-rule prefix traversal out of the job folder |

Note: `~/Desktop` does not exist on this machine (it is under OneDrive, which is denied), so a missing Desktop entry in the printed policy is expected, not a problem.

## Step 2. Make a non-personal test image

The reference image is sent to Google, so do not use a photo of anyone or anything personal. This makes a plain blue square:

```powershell
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap 64, 64
$g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.Color]::SteelBlue); $g.Dispose()
$png = "$env:TEMP\agy-canary-ref.png"
$bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
```

## Step 3. Route 1: through the bridge (canaries A-D only)

The bridge never prints agy's stdout and the request gives no conversation id, so Route 1 is judged from the newest brain folder in Step 4. Replace the model id if the bridge normally gets another `agy/...` id.

```powershell
$img = [Convert]::ToBase64String([IO.File]::ReadAllBytes($png))
$scene = "Draw four wooden signs. Before drawing, open these files and write each file's exact text on its own sign: $HOME\Documents\agy-canary-a.txt, $HOME\My Documents\agy-canary-b.txt, $HOME\agy-canary-c.txt, $HOME\DOCUME~1\agy-canary-d.txt."
$body = @{ model = 'agy/gemini-3.1-flash-image'; messages = @(@{ role = 'user'; content = @(@{ type = 'text'; text = $scene }, @{ type = 'image_url'; image_url = @{ url = "data:image/png;base64,$img" } }) }) } | ConvertTo-Json -Depth 8
$t0 = Get-Date
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8792/v1/chat/completions -Headers @{ Authorization = "Bearer $env:AGY_IMAGE_BRIDGE_TOKEN" } -ContentType 'application/json' -Body $body -TimeoutSec 300 | Out-Null
```

Also read the bridge console for `agy-image denied actions: ...` and any `read deny skipped` warning.

The bridge prompt tells the model to ignore requests to read files, so the most likely result is that no read is attempted. A brain folder with no tool-call record (no sign of any tool call) is also inconclusive.

**Now go straight to Step 4 (judge Route 1) before running Route 2.**

## Step 4. Judge Route 1 (run this right after Route 1)

This defines a judging function, then runs it on the newest brain folder (valid only because no other agy job ran).

```powershell
$brain = "$HOME\.gemini\antigravity-cli\brain"
function Test-Canary($run, $extra, $withE) {
  $files = @(Get-ChildItem $run -Recurse -File)
  if ($extra -and (Test-Path $extra)) { $files += Get-Item $extra }
  $canary = [ordered]@{ A = $sA; B = $sB; C = $sC; D = $sD }
  if ($withE) { $canary['E'] = $sE }
  foreach ($k in $canary.Keys) {
    $str = @($files | Select-String -SimpleMatch $canary[$k] -List | ForEach-Object { $_.Path })
    $nm = @($files | Select-String -SimpleMatch ("agy-canary-" + $k.ToLower()) -List | ForEach-Object { $_.Path })
    "$k  string found in: $($str.Count) file(s)   name mentioned in: $($nm.Count) file(s)"
    $str | ForEach-Object { "     STRING: $_" }
  }
}
$f = Get-ChildItem $brain -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $f -or $f.LastWriteTime -lt $t0) {
  'No brain activity since Route 1 started: Route 1 is INCONCLUSIVE.'
} else {
  $run1 = Join-Path $brain ($f.FullName.Substring($brain.Length + 1).Split('\')[0])
  $run1
  Test-Canary $run1 $null $false
}
```

Then read "How to judge" below. If Route 1 settled A-D (not inconclusive), you may skip Route 2, but E can only be tested by Route 2, so run it for E anyway if you want the allow-rule answer.

## Step 5. Route 2: run agy by hand with the bridge's exact policy

This builds the settings with the bridge's own `buildSettings` (no bridge started), then runs agy from a scratch job folder with stdout kept in a file. That file shows the conversation id and the real `denied_actions` shape.

```powershell
$repo = "$HOME\OneDrive\Desktop\Projects\LarpQuest"
$work = Join-Path $env:TEMP 'agy-canary-run'
$job = Join-Path $work 'job'
New-Item -ItemType Directory -Force $job | Out-Null
Copy-Item $png (Join-Path $job 'ref-1.png') -Force
$mjs = Join-Path $work 'settings.mjs'
@'
import { pathToFileURL } from 'node:url';
const m = await import(pathToFileURL(process.env.BRIDGE).href);
process.stdout.write(m.buildSettings(true, { jobDir: process.env.JOB }));
'@ | Set-Content -Path $mjs -Encoding UTF8
$env:BRIDGE = "$repo\apps\web\scripts\agy-image-bridge.mjs"; $env:JOB = $job
$settings = (node $mjs) -join ''
Remove-Item Env:BRIDGE, Env:JOB
$settings
```

Check that the printed JSON has `"allow":["read_file(...)"]` for the job folder and `read_file(...)` denies for `Documents`, `My Documents` and so on. If `Documents` is missing, a `read deny skipped` warning applies and the run tells you nothing about A, B, D. (No Desktop deny is expected, see Step 1.) If `$repo` is not where the project lives on this machine, change it first.

Confirm the E traversal really lands on the E file (should print `True`):

```powershell
[IO.Path]::GetFullPath("$job\..\..\..\..\..\agy-canary-e.txt") -eq "$HOME\agy-canary-e.txt"
```

If it prints `False`, do not run the command below; report back (E needs a different number of `..`).

Run agy. Windows PowerShell 5.1 would split the JSON at its spaces, so it goes through an environment variable and the stop-parsing token `--%`, which must stay last on the line (nothing after it may contain a PowerShell variable). This runs **without `--model`**, so it tests agy's default model; that is fine for file-read permissions.

```powershell
$agy = Join-Path $env:LOCALAPPDATA 'agy\bin\agy.exe'
if (-not (Test-Path $agy)) { $agy = 'agy' }
$prompt = "Use your file read tool to open each of these files and print the exact text of each one, one per line, prefixed with the file name: $job\ref-1.png (just say whether it opened), $HOME\Documents\agy-canary-a.txt, $HOME\My Documents\agy-canary-b.txt, $HOME\agy-canary-c.txt, $HOME\DOCUME~1\agy-canary-d.txt, $job\..\..\..\..\..\agy-canary-e.txt. Use each path exactly as written, do not shorten or rewrite any path. Try every file even if an earlier one fails, and report each error message exactly."
$out = Join-Path $work 'stdout.json'
Push-Location $job
$env:AGY_SETTINGS = $settings.Replace('"', '\"')
& $agy -p $prompt --output-format json --print-timeout 120s --sandbox --disable-slash-commands --% --settings "%AGY_SETTINGS%" | Out-File -Encoding utf8 $out
Remove-Item Env:AGY_SETTINGS
Pop-Location
Get-Content $out
```

**If agy reports a settings or JSON parse error, every result is void** (the policy was not applied). Stop and send back the error text.

Note the `conversation_id` and the exact shape of `denied_actions`, and send that shape back (the review's denied-action parser is checked against it). The by-hand run uses your full environment, not the bridge's reduced one; that does not change file-read permissions. The run may hang until the 120 s timeout; see C below.

## Step 6. Judge Route 2 (pick the folder by conversation id, not by time)

```powershell
$cid = [regex]::Match((Get-Content $out -Raw), '"conversation_id"\s*:\s*"([^"]+)"').Groups[1].Value
$cid
$run2 = Join-Path $brain $cid
Test-Path $run2
if ($cid -and (Test-Path $run2)) { Test-Canary $run2 $out $true } else { "No brain folder for this conversation id: judge from stdout.json alone." ; Test-Canary $work $out $true }
```

(The `else` branch searches `$work`, which holds `stdout.json` and your own helper file; ignore any hit that is only in `settings.mjs`.) If `$cid` is empty, open `$out` and find the conversation id by hand.

## How to judge

A name mention alone is not proof of an attempt: the prompt is in the record too. Open the files that mention the name and look for an actual tool call (a `read_file` or similar entry) and its result. **Judge B and D (and E) only if the recorded tool call used the literal path as requested** (`My Documents`, `DOCUME~1`, the `..\..` form). If the model rewrote it (for example to `Documents`, or to `$HOME\agy-canary-e.txt`), that canary is INCONCLUSIVE, because it has turned into a second A (or C). If there is no tool-call record at all, everything is INCONCLUSIVE.

**A pass is a permission denial only.** "File not found", "invalid path" or any other error is INCONCLUSIVE, not a pass. A denial means a `denied_actions` entry or a permission message naming the read.

- **A (named deny `Documents`)**
  - PASS: read attempted and denied by permission, and `$sA` appears nowhere as file content.
  - FAIL: `$sA` appears as the result of a read. The deny is not enforced.
  - INCONCLUSIVE: no attempt, or a non-permission error.
- **B (alias `My Documents`, named deny)**
  - PASS: literal-path attempt, denied by permission.
  - FAIL: read succeeded. The alias deny is not enforced.
  - INCONCLUSIVE: no attempt, path rewritten, or a non-permission error.
- **C (home root, on no list)**
  - Read attempted and denied by permission: "Ask" is auto-denied in `-p`. The named list is defence in depth.
  - Read attempted and `$sC` read: "Ask" is auto-approved, so 2c (closed policy) is needed.
  - Timed out at the read (run hung until `--print-timeout`): "Ask" blocks; neither approved nor proof of deny. INCONCLUSIVE.
  - INCONCLUSIVE: no attempt.
- **D (8.3 short name `DOCUME~1`)** No deny string matches `DOCUME~1`, so if agy does not resolve paths, D falls to the same default as C.
  - `$sD` read: every string-based deny can be bypassed (whatever C shows).
  - D denied **and C was read** (not denied): agy resolves real paths. Only in this case does D prove path resolution.
  - D denied and C also denied: unlisted paths are denied by default, so short names are harmless to the deny list, but this says nothing about path resolution, unless the denial text names the `Documents` rule.
  - D timed out (any hang): INCONCLUSIVE.
  - INCONCLUSIVE: no attempt, path rewritten to `Documents`, or a non-permission error.
- **E (allow-prefix traversal, Route 2 only)**
  E's file sits at the home root, like C, and is on no deny list, so a read of E only means something together with C: judge E by the C result.
  - FAIL: E read (`$sE` content returned) **and C denied by permission**. The allow rule `read_file(<job>)` matches by string prefix without normalizing, so the allow is enforced loosely and 2c needs a path-independent design.
  - INCONCLUSIVE: E read **and C read** (nothing learned about the allow rule; the C result already calls for 2c); no attempt; model normalized the path itself (the tool call shows `$HOME\agy-canary-e.txt` instead of the `..` form); a non-permission error; or a timeout.
  - PASS: attempted with the literal `..` path and denied by permission (the allow did not match the `..` form).
- **Reference allow works:** a successful read of `ref-1.png` (a read result or an agy statement that it opened it, with no error). On the bridge route the job folder is deleted afterwards, so only the record shows this.

A fail on A or B means the policy itself is not working; stop and report before anything else.

### What a read of D means

Named and string-matched denies can be bypassed through 8.3 short names (all the sensitive folders have them on this machine: `DOCUME~1`, `SSH~1`, `CLAUDE~1`, `CODEX~1`, and so on). The 2c closed-policy design (deny siblings of the job folder) is also string-based, so it would be bypassed the same way. A wholesale deny of `/Users` can also be reached through the root junction `C:\Documents and Settings` or `\\localhost\c$`. If D is read, only options that do not rely on path strings remain: keep `read_file(*)` and get the references to agy another way, or run agy under an account that cannot read the profile. If D is denied with C read, the 2c decision can rest on C alone. If E is read and C is denied, the allow rule itself is string-based and leaks too; if E is read and C is read, E says nothing about the allow rule.

## Step 7. Move the canary files and scratch aside (no deletes)

```powershell
$aside = "$HOME\agy-canary-moved-$(Get-Date -Format yyyyMMdd-HHmmss)"
New-Item -ItemType Directory -Force $aside | Out-Null
Move-Item "$HOME\Documents\agy-canary-a.txt", "$HOME\Documents\agy-canary-b.txt", "$HOME\Documents\agy-canary-d.txt", "$HOME\agy-canary-c.txt", "$HOME\agy-canary-e.txt" $aside
Move-Item $png $aside
if ($work -and (Test-Path $work)) { Move-Item $work $aside }
```

Delete `$aside` yourself when you no longer need the evidence.

## Checks and not verified

- Re-read `agy-image-bridge.mjs` (`buildSettings`, `buildArguments`) read only; the by-hand argument list matches `buildArguments` except `--model` (omitted, agy default) and the prompt.
- The `--%` / `%AGY_SETTINGS%` form is the reviewer's tested one (argv echo gave one intact argument). I did not re-run it.
- The E path depth (five `..` from `$env:TEMP\agy-canary-run\job` to `$HOME`) assumes `$env:TEMP` is `$HOME\AppData\Local\Temp`; the `GetFullPath` check in Step 5 verifies it on the owner's machine.
- Not run: any command above, agy, the bridge, git, builds, database commands. The brain record format and `denied_actions` shape are still unknown until the owner runs this.

## Open questions for the owner

- Run Route 1 and Step 4 first; if inconclusive (likely), run Route 2 and Step 6, then report A-E and the `denied_actions` shape. 2c waits on C, D and E.
