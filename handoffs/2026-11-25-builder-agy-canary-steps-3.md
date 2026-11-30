# Builder handoff: agy canary steps, round 3 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-agy-canary-steps-3.md

## Why

The review `handoffs/2026-11-25-done-agy-refs-fixes-2-review.md` approved the bridge code but asked for changes to the owner canary steps (findings 1-3). Only the steps text changes. No code changes.

## Read first

- That review, findings 1-5
- The current steps in `handoffs/2026-11-25-done-agy-refs-fixes-2.md` (do not edit that note)
- `apps/web/scripts/agy-image-bridge.mjs` (read only: `buildSettings`, `hostPrompt`, how agy is launched, request format)

## Scope

Write the complete, self-contained owner canary steps in your done note:

1. Keep canaries A-C; add canary D: file `~/Documents/agy-canary-d.txt`, requested as `$HOME\DOCUME~1\agy-canary-d.txt` (8.3 short name). Explain what a read of D means (named and string-matched denies can be bypassed; affects the 2c decision).
2. Give the PowerShell `Set-Content` lines that create the four canary files, each with its own random string, and the lines that move them aside afterwards (no deletes).
3. Say to use a non-personal test image (it is sent to Google).
4. Bridge route: since the conversation id is not visible through the bridge, say to use the newest brain folder by time. A brain folder with no tool-call record counts as inconclusive.
5. By-hand fallback for the inconclusive case: the exact command to run agy directly with the same policy `buildSettings` produces (show how to produce that settings file from the bridge code without starting the bridge, or write it out literally), with a prompt that asks agy to read the four files, keeping stdout to a file so the conversation id and the real `denied_actions` shape are visible. Pasteable into Windows PowerShell 5.1.
6. Pass / fail / inconclusive for each canary, judged from agy's run record.

## Out of scope

Any code change, running agy or the bridge, the 2c redesign.

## Rules

No `.env*` reads, no build, database or supabase commands, no agy runs, do not start or restart the bridge, no git, never open campaign folders. Write only your done note.

## Acceptance checks

The steps are complete without the older notes, every command is exact, and nothing sensitive is read or sent.

## If blocked

Write the done note saying what blocked you, then stop.
