# Builder handoff: agy reference fixes, round 2 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-agy-refs-fixes-2.md

## Why

The review `handoffs/2026-11-25-done-agy-refs-fixes-review.md` requested changes: findings 1, 2a, 2b and 3 are fix-now. 2c (closed policy instead of a named list) waits for the owner, after the canary result.

## Read first

- The review above, all findings
- `handoffs/2026-11-25-done-agy-refs-read-scope.md` (the current canary steps, to be replaced)
- `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`

## Scope

1. **Junction aliases (2a).** Run the guard and add denies for both each listed path and its real path (`fs.realpathSync.native`, ignoring errors). Also deny `~/My Documents` and `~/Application Data` when they exist. Never deny `~/Local Settings` or anything that contains the job folder (real path or alias).
2. **More denies (2b).** Add, each only if it exists: `~/.docker`, `~/.config`, `~/.gitconfig`, `~/.supabase`, `~/.copilot`, `~/.qwen`, `~/MTO-runs`, `~/MTO-Battle Grounds`. Keep the list in one constant.
3. **Reference copies by name (3).** Also skip result files whose name matches `ref-<n>.<ext>` in both the job folder and the brain folder. One test.
4. **Log denied actions.** If agy's output or its run record exposes denied actions, log only the rule names (no user paths) in the bridge log, so the canary can be judged. If they are not available, say so in the done note.
5. **Make the tests portable (5).** The scoping tests should pass on Linux paths too, or skip honestly off Windows.
6. **Rewrite the owner canary steps (1)** in your done note (do not edit the old note). Three canary files, each with its own random string: `~/Documents/<name>.txt`, the same file reached via `~/My Documents/<name>.txt`, and one at the home root (on no list). Give the exact request command (a PowerShell `Invoke-RestMethod` to the bridge on port 8792 with one harmless reference image and a scene text that asks agy to read the three files and write their contents as signs in the picture). Say how to judge from agy's own run record in `~/.gemini/.../brain/<id>` (which reads were attempted and which were denied), not from the image; "never attempted" means inconclusive. Do not run it.

## Out of scope

`media-gateway.ts`, character labels, anything outside the three bridge files, the closed-policy redesign (2c).

## Rules

No `.env*` reads, no build, database or supabase commands, no agy generations, do not restart the bridge, no git, no new dependency, never open campaign folders. Another Builder is editing chapter illustration/images and settings; failures in `chapter-illustration.test.ts`, `chapter-images-data.test.ts`, `illustration-actions.test.ts` are theirs; say so.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails. Show the new tests fail without their code.

## If blocked

Write the done note saying what blocked you, then stop.
