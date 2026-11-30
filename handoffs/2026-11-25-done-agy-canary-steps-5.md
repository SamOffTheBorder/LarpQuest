# Done: agy canary steps, round 5 text fixes (2026-11-25)

Handoff: 2026-11-25-builder-agy-canary-steps-5.md. Builder: Claude Haiku 5.5. Reviewer next: Claude Sonnet.
Scope: text edits only to `handoffs/2026-11-25-done-agy-canary-steps-4.md`. No agy, bridge, git, build, database or `.env*` commands; no campaign folders opened. Nothing executed.

## Finding 1 (E needs the C condition): fixed

Lines changed in `handoffs/2026-11-25-done-agy-canary-steps-4.md`:
- 183 (new): note that E's file sits at the home root like C and is on no deny list, so E is judged together with C.
- 184: FAIL now requires E read **and C denied by permission**.
- 185: INCONCLUSIVE now includes E read **and C read**, plus the earlier cases (no attempt, path normalized, non-permission error, timeout).
- 186: PASS now reads "attempted with the literal `..` path and denied by permission" (the old "denied or not read" is removed).
- The last sentence of "What a read of D means" (was line 187) now says: E read and C denied means the allow rule leaks; E read and C read means E says nothing about the allow rule.

## Finding 2 (brain folder from an older run): fixed

- Line 54 (new): `$t0 = Get-Date` placed immediately before the Route 1 `Invoke-RestMethod` call.
- Lines 83-89: the Step 4 newest-folder code is now wrapped in `if (-not $f -or $f.LastWriteTime -lt $t0) { ...INCONCLUSIVE message... } else { $run1 = ...; $run1; Test-Canary ... }`. A `$null` `$f` takes the first branch and no longer throws on `.FullName`.

## Checks run

- Visual re-read of the edited regions via Grep line numbers (output above, abridged). No PowerShell was run; the new code is plain `if/else` around the original lines.

## Not done / skipped

- Did not run the Step 4 block (no agy/bridge runs were allowed for this round).
- Nothing else in the steps file was changed.

## Open questions for the owner / Manager

- None new. Finding 3 from round 4 (optional re-run of Route 2 without C) is still the owner's choice and was not changed.
