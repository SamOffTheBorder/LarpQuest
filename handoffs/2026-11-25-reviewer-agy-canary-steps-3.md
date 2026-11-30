# Reviewer handoff: agy canary steps, round 3 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-agy-canary-steps-3-review.md

## Read first

- Previous review: `handoffs/2026-11-25-done-agy-refs-fixes-2-review.md` (findings 1-3)
- Brief: `handoffs/2026-11-25-builder-agy-canary-steps-3.md`; Builder's done note (the steps): `handoffs/2026-11-25-done-agy-canary-steps-3.md`
- `apps/web/scripts/agy-image-bridge.mjs` (read only)

## Questions

1. Are findings 1-3 fully addressed (canary D via `DOCUME~1`, by-hand fallback, test image, newest brain folder, `Set-Content` lines, no-record = inconclusive)?
2. Safety: only the canary strings and a plain test image are read or sent; nothing sensitive; cleanup moves, never deletes.
3. Exactness: is every command pasteable into Windows PowerShell 5.1 as is? Check the `\"` escaping of `--settings` JSON for native-exe argument passing in 5.1, the `.mjs` helper that calls `buildSettings` (does it import correctly without starting the bridge?), and that the agy flags match `buildArguments`.
4. Are the pass / fail / inconclusive rules clear and correct for each canary?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, no agy runs, do not start the bridge, no `.env*` reads, never open campaign folders. You may run the `.mjs` helper only if it does nothing but print settings for a scratch folder under the scratchpad; say if you did.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings, each fix-now or owner-decision.
