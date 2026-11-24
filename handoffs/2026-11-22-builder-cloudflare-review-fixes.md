# Handoff: Cloudflare readiness, review fixes

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `cloudflare-deployment` fix round 1

## Goal
The Cloudflare build can no longer pick up a developer's local credentials, and the deployment page says only what the evidence supports. Nothing is deployed.

## Read first
- `handoffs/2026-11-22-done-cloudflare-readiness-review.md` in full (findings 1, 4 and 5 are yours; finding 2 is already fixed by another job; finding 3 is the owner's)
- `handoffs/2026-11-22-done-cloudflare-readiness.md`
- `docs/docs/architecture/cloudflare-deployment.md`, `apps/web/package.json` (the `cf:*` scripts), `apps/web/scripts/cf-copy-legal.mjs`, `apps/web/wrangler.jsonc`, `apps/web/open-next.config.ts`, `apps/web/.env.example`, `apps/web/.gitignore`, `apps/web/src/lib/env.ts`
- The installed adapter, to confirm the reviewer's reading and look for a supported switch: `apps/web/node_modules/@opennextjs/cloudflare/dist/cli/utils/extract-project-env-vars.js`, `dist/cli/build/open-next/compile-env-files.js`, `dist/cli/templates/init.js`, and the CLI argument parsing under `dist/cli/`
- `openspec/changes/cloudflare-deployment/` (add a requirement and scenario for the guard; scenarios use exactly four hashtags)

## Work
1. **Build-secret isolation (review finding 1).** The adapter reads every `.env*` file in the app directory at build time and compiles the values into the Worker bundle. Fix it in two layers:
   - A guard script `apps/web/scripts/cf-check-env.mjs` that runs first in `cf:build`, `cf:preview` and `cf:deploy`. It lists `.env*` files in `apps/web` by name only (it must never read or print their contents) and exits non-zero with a clear message when any file other than `.env.example` is present. One explicit override, the environment variable `CF_ALLOW_ENV_FILES=1`, is allowed for `cf:preview` only, never for `cf:deploy`; the message says the bundle will then contain those values and must not be uploaded.
   - If the installed adapter has a supported option that stops env-file compilation, use it as well and cite the file and line where it is implemented. If it has none, say so; do not patch `node_modules`.
   - A check script `apps/web/scripts/cf-verify-bundle.mjs` that runs after the build: it reads the generated env module under `.open-next/` and fails if it defines any key that does not start with `NEXT_PUBLIC_` (print key names only, never values). Wire it into the `cf:*` scripts after the build step.
   - Unit-test both scripts' logic with vitest against temporary directories (pure functions exported from the scripts or from a small helper module; no real env file is read).
2. **Docs: build context.** Rewrite the build section of the deployment page: the build runs on Linux from a clean checkout with no `.env*` files except the example; `NEXT_PUBLIC_*` values are supplied as build environment variables; every server secret is a Worker secret set with `wrangler secret put` (names only in the docs). State the reason in one sentence. Say what the guard and the bundle check do.
3. **Docs: variables (finding 4).** Document every key in `serverSchema` and the public schema of `src/lib/env.ts`, each marked build-time or runtime and required, required-for-a-feature (name the feature) or optional. Include `VIDEO_PROVIDER_API_KEY`, `VIDEO_PROVIDER_BASE_URL`, the Inngest keys with their production requirement for the research pipeline, and the Ollama, keep-alive and AI timeout overrides, with the note that a deployed Worker cannot reach an Ollama server on the owner's PC through `localhost`. Add the two video keys to `.env.example` as commented optional entries with empty values. Add a test that fails when a key in the env schemas is missing from the deployment page (read the page as text and check each key name appears).
4. **Docs: claims (finding 5).** Remove the statement that the CPU limit is ample and any other capacity assurance that was not measured. Keep an explicit "not yet exercised on Cloudflare" list: a real streamed chapter generation, sign-in and legal acceptance against a real project, PDF and zip export, Sentry reporting, Inngest. Where the page quotes a platform limit, name the official source page next to it and mark the figure "as read on 2026-11-22, verify before relying on it"; where the review found two contradictory figures, state the uncertainty and do not pick one.
5. **Docs: scheduling.** Add the reviewer's point from answer 8: deploying a Worker does not switch off the Vercel crons, the path is `apps/web/vercel.json`, and the GitHub Actions schedule is best effort with a 120-second client timeout.
6. Record each fix with its root cause in your done note.

## Scope
- **Do:** the files named above, the two new scripts and their tests, the OpenSpec change.
- **Do not touch:** `next` or any dependency version, `package-lock.json`, `src/lib/legal.ts`, anything under `src/lib/engine`, `src/lib/ai`, `supabase/`, other OpenSpec changes, `.env.local` or any real env file (do not open them). In `package.json` change only the three `cf:*` script lines. Other jobs have uncommitted work in the tree: leave it alone.
- **Work in:** the existing working tree. No `wrangler` commands, no `cf:build` (it cannot run on Windows or in your sandbox), no `npm run build`, no network, no commits, no database commands, no paid calls.

## Acceptance checks
- [ ] `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web` pass (paste the totals).
- [ ] Guard tests: a directory with only `.env.example` passes; one with `.env.local` fails and the message names the file and prints no content; the override is honored for preview and refused for deploy.
- [ ] Bundle check tests: an env module with only `NEXT_PUBLIC_` keys passes; one with a server key fails and prints the key name only.
- [ ] The docs-completeness test passes and fails when a key is removed from the page (show both).
- [ ] `npx openspec validate cloudflare-deployment` exits 0.
- [ ] No brace outside a code span in the docs page (MDX), no new internal link.

## Return format
Write `handoffs/2026-11-22-done-cloudflare-review-fixes.md` from `~/.agents/templates/done-note.md`: what changed per finding with root cause, files changed, real check output, whether the adapter has a supported switch (with file and line), and what the Manager must still verify in a Linux container.

## If blocked
Stop and write the question in the done note.

## Gate
Deployment, the paid Workers plan and the `next` upgrade are the owner's decisions.
