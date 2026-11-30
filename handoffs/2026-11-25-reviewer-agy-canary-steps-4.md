# Reviewer handoff: agy canary steps, round 4 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-agy-canary-steps-4-review.md

## Read first

- Round 3 review: `handoffs/2026-11-25-done-agy-canary-steps-3-review.md` (findings 1-5)
- Brief: `handoffs/2026-11-25-builder-agy-canary-steps-4.md`; the steps: `handoffs/2026-11-25-done-agy-canary-steps-4.md`
- `apps/web/scripts/agy-image-bridge.mjs` (read only)

## Questions

1. Are findings 1-5 and canary E fully addressed?
2. Exactness in Windows PowerShell 5.1: the `--%` line (note `--%` stops PowerShell parsing for the rest of the line, so any pipe or redirect after it goes to agy, not PowerShell; check), `Test-Canary`, the `conversation_id` lookup, the `GetFullPath` check for E.
3. Safety: only canary strings and a plain test image are read or sent; cleanup moves, never deletes; `Remove-Item Env:AGY_SETTINGS` only removes an environment variable.
4. Pass / fail / inconclusive rules correct for A-E.

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no agy runs, do not start the bridge, no `.env*` reads, never open campaign folders. You may run argument-printing node scripts in the scratchpad `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad`; say what you ran.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings, each fix-now or owner-decision.
