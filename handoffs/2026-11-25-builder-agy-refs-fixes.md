# Builder handoff: agy reference-image fixes F2 and F3 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-agy-refs-fixes.md

## Why

The review of the agy reference-image change (`handoffs/2026-11-25-done-agy-reference-images-review.md`) asked for two fix-now changes. Its finding 1 (read_file scope) is waiting on an owner decision; do not change the permission policy in this job.

## Read first

- The review above (findings 2 and 3)
- `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`

## Scope

1. **F2: never return a reference as the result.** Hash (SHA-256) the bytes of every reference written for the job. When collecting the result image, from the job folder or agy's conversation ("brain") folder, skip any candidate whose bytes match a reference hash and keep looking. If only reference matches exist, treat it as "no image produced" (same error path as today). Add a test: a brain-folder file identical to a reference is newer than the real result, and the real result is returned; and a test where only the reference copy exists gives the no-image error.
2. **F3: make the no-images test non-circular.** Assert the exact permission/settings string and arguments for a request with no references as literals, not by calling `buildArguments` in the test.

## Out of scope

The read_file allow/deny policy (owner decision pending), `media-gateway.ts`, character labels, everything outside the three files above.

## Rules

No `.env*` reads, no build, database or supabase commands, no real agy runs or generations, do not restart the bridge, no git, no new dependency, never open campaign folders. Another Builder is editing image prompts, chapter illustration, turns and story settings; another review covers reference-image files.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. Show that each new test fails without its code (revert the code temporarily, run that test file, paste the failure, restore).

## If blocked

Write the done note saying what blocked you, then stop.
