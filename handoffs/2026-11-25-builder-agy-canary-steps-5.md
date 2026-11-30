# Builder handoff: agy canary steps, round 5 text fixes (2026-11-25)

To: Builder (Claude Haiku). Reviewer afterwards: Claude Sonnet.
Done note at handoffs/2026-11-25-done-agy-canary-steps-5.md

## Read first

- Review: `handoffs/2026-11-25-done-agy-canary-steps-4-review.md` (findings 1 and 2)
- The steps to edit: `handoffs/2026-11-25-done-agy-canary-steps-4.md`

## Scope

Edit only `handoffs/2026-11-25-done-agy-canary-steps-4.md`, plus write your done note.

1. Finding 1: give canary E the same C condition as D. E read + C denied = FAIL (allow rule matches by string prefix); E read + C read = INCONCLUSIVE; PASS = "attempted with the literal `..` path and denied by permission" (not "denied or not read").
2. Finding 2: record `$t0 = Get-Date` before Route 1; in Step 4 treat Route 1 as INCONCLUSIVE when the newest brain folder `$f` is `$null` or its LastWriteTime is older than `$t0`, and guard so a `$null` `$f` does not throw.

Do not change anything else. No agy runs, no bridge, no git, build or database commands, no `.env*` reads, never open campaign folders.

## Acceptance

Both findings addressed in the steps file; done note lists the exact lines changed.
