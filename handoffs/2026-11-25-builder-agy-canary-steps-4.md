# Builder handoff: agy canary steps, round 4 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-agy-canary-steps-4.md

## Why

The round 3 review `handoffs/2026-11-25-done-agy-canary-steps-3-review.md` requested changes (findings 1-5). Manager decision on finding 4: add canary E.

## Read first

- That review, all findings and its tested command
- Your previous steps: `handoffs/2026-11-25-done-agy-canary-steps-3.md`
- `apps/web/scripts/agy-image-bridge.mjs` (read only)

## Scope

Write a complete, self-contained revised set of steps in the done note (the owner pastes from it; do not refer back to round 3):

1. **Finding 1.** Replace the Route 2 command with the reviewer's tested form (`$env:AGY_SETTINGS = $settings.Replace('"','\"')`, then `--% --settings "%AGY_SETTINGS%"`). Add: "If agy reports a settings error, every result is void."
2. **Finding 2.** Judging text: a pass is a permission denial only; "file not found" or other errors are inconclusive. D counts as proving path resolution only if C was read (not denied). Judge B and D only if the recorded tool call used the literal short/alias path.
3. **Finding 3.** Run the brain-folder search right after Route 1. For Route 2 pick the folder by the `conversation_id` in its output. State: no other agy jobs during the canary.
4. **Finding 4.** Add canary E (Route 2 only): a canary file reached through `$job\..\..\..\..\..\agy-canary-e.txt` style traversal from the job folder; pass = denied or not read; fail = content returned. Create and later move it the same way as the others.
5. **Finding 5.** `if ($out -and (Test-Path $out))`; note Route 2 runs without `--model` (agy default model); a hang until timeout is a possible C outcome and inconclusive for D; note `~/Desktop` is absent on this machine (under OneDrive, which is denied).

## Rules

Write only the done note (and a scratchpad helper if needed). No agy runs, do not start the bridge, no git (including stash), no build, database or supabase commands, no `.env*` reads, never open campaign folders. Cleanup moves, never deletes. You may run a node script that only prints its arguments to confirm the quoting, in the scratchpad.

## Acceptance checks

Every command is pasteable into Windows PowerShell 5.1 as is; each canary has pass / fail / inconclusive rules.

## If blocked

Write the done note saying what blocked you, then stop.
