# Handoff: Cloudflare readiness, review fixes round 2

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `cloudflare-deployment` fix round 2

## Goal
Close the two remaining findings of the Cloudflare re-review. Both are small.

## Read first
- `handoffs/2026-11-22-done-cloudflare-readiness-review.md`, section "Re-review 1" (findings 1 and 2 and answers a to d)
- `handoffs/2026-11-22-done-cloudflare-review-fixes.md`
- `apps/web/scripts/cf-check-env.mjs`, `apps/web/scripts/cf-verify-bundle.mjs`, `apps/web/src/cf-safety.test.ts`, the three `cf:*` lines in `apps/web/package.json`, `docs/docs/architecture/cloudflare-deployment.md`, `apps/web/.env.example`

## Work
1. **Tests protect the wiring (finding 1).** In `apps/web/src/cf-safety.test.ts`:
   - Read `package.json` and assert, for each of `cf:build`, `cf:preview` and `cf:deploy`: the guard runs first with the matching mode, the bundle check runs after the adapter build and before any preview or deploy step, and every step is joined with `&&`.
   - Run each script's command-line entry point as a child process with Node against temporary directories (make the directory to scan and the env-module path injectable through arguments or environment variables if they are not already, defaulting to today's paths): a planted `.env.local` gives a non-zero exit and prints the file name but not its contents; a clean directory gives zero; an env module with a server key gives non-zero and prints the key name but not the value; a malformed or missing module gives non-zero.
   - Add the cases the reviewer listed as untested: `.env`, `.env.production`, `.env.development.local`, a symlink or directory named like an env file where the platform allows it (skip with a stated reason where it does not), repository-root discovery, duplicate and missing mode declarations, the override refused for `build` and `deploy`.
   - Make the file-name match case-insensitive so `.ENV.local` on a case-insensitive filesystem is caught, with a test.
   - If spawning a child process is refused in your sandbox (`spawn EPERM`), say so, keep the test in the file, and make sure it runs in the normal suite by invoking the scripts' exported `main` function with injected arguments and a captured exit code instead.
2. **Video endpoint label (finding 2).** In the deployment page, mark `VIDEO_PROVIDER_BASE_URL` as runtime, required for direct video generation, optional when video is unused, and say the built-in fallback is a placeholder host. Add the same explanation next to the two commented video entries in `.env.example`. No change to the video code.
3. **Record the Manager's container result** in the deployment page's evidence section, as reported on 2026-11-22 from a `node:22-bookworm` container with no local env files: the checked build exits 0 and its env module has no keys in any mode; with a planted `.env.local` the checked build exits 1 at the guard and prints the file name only. Mark a third case, "guard bypassed, adapter compiles the planted key, bundle check catches it", as "result pending, Manager to fill in" (the Manager will edit that line).

## Scope
- **Do:** only the files named above. In `package.json` touch nothing unless a script needs an argument passed through; never the dependency lists.
- **Do not touch:** the lockfile, `src/lib/**` other than the test file, tier files (`roles.ts`, `settings-actions.ts` and their tests are being edited by another job and may be failing mid-edit: that is not yours to fix), `supabase/`, other OpenSpec changes, `.env.local` or any real env file.
- No `wrangler`, no `cf:build`, no `npm run build`, no network, no commits.

## Acceptance checks
- [ ] The Cloudflare safety tests pass: run `npx vitest run src/cf-safety.test.ts --configLoader native --pool threads` and paste the totals. Then run the whole suite and typecheck and report the real result; failures in tier files from the concurrent job are reported, not fixed.
- [ ] Show that removing the guard from one `cf:*` line makes a test fail, and that removing the bundle check does too (edit in memory or revert after; state how).
- [ ] No brace outside a code span in the docs page.
- [ ] `npx openspec validate cloudflare-deployment` exits 0.

## Return format
Add a "Round 2" section to `handoffs/2026-11-22-done-cloudflare-review-fixes.md` with real output.

## If blocked
Stop and write the question in the done note.

## Gate
Deployment, the paid Workers plan and the `next` upgrade are the owner's decisions.
