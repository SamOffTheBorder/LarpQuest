# Handoff: review Cloudflare deployment readiness

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `cloudflare-deployment` review 1

## Goal
Decide whether the Cloudflare readiness work is safe to keep: it must not change behavior on Vercel or locally, must not leak secrets, and its claims about what works on Cloudflare must be supported by evidence.

## Read first
- `handoffs/2026-11-22-done-cloudflare-readiness.md` (what was done, checks, risks, questions)
- `openspec/changes/cloudflare-deployment/`
- `docs/docs/architecture/cloudflare-deployment.md`
- Changed files: `apps/web/package.json`, `package-lock.json` (large diff, see below), `wrangler.jsonc`, `open-next.config.ts`, `scripts/cf-copy-legal.mjs`, `.gitignore`, `.env.example`, `src/lib/legal.ts`, `docs/sidebars.ts`
- `CLAUDE.md` and `apps/web/AGENTS.md` (Next.js 16 notes), `apps/web/next.config.ts`, `src/proxy.ts`, `src/lib/env.ts`, `vercel.json`, `.github/workflows/`

## What the Builder (a Claude Sonnet helper) reports
- `npm run cf:build` succeeds only in a Linux container; on native Windows the adapter's symlink step fails with EPERM. Smoke test under `wrangler dev` with placeholder environment values: public pages 200, `/stories` 307, worker route 401 without its token.
- Bundle 4,611 KiB gzip: over the Workers Free limit, within Workers Paid.
- `next` and `eslint-config-next` were raised from 16.3.0 to 16.4.6 because the adapter requires at least 16.4.5. This also changes what Vercel and local development run.
- `package-lock.json` was regenerated on Linux.
- The Cloudflare build uses `next build --webpack` (the Turbopack output omitted the Sentry instrumentation chunk); the normal `npm run build` is unchanged.
- `src/lib/legal.ts` falls back to reading legal drafts from the Worker's assets when the filesystem read fails.
- Not exercised on Cloudflare: a real streamed chapter generation, Sentry reporting, PDF and zip export, Inngest, and `src/lib/import/campaign-folder.ts` (uses `fs`).

## Questions to answer
1. **No behavior change off Cloudflare.** Read the diff of `src/lib/legal.ts`: is the fallback reachable only when the filesystem read fails, with identical output otherwise? Does anything else in the diff change Vercel or local behavior?
2. **The `next` bump.** Read `apps/web/node_modules/next/package.json` and the changelog or docs under `node_modules/next/dist/docs/` for anything between 16.3.0 and 16.4.6 that affects this app (`proxy.ts`, async `cookies()`, caching defaults, the generated global types that broke CI in commit `a4e8208`). Is `eslint-config-next` consistent? Is the bump needed or could the adapter version be pinned to one that accepts 16.3.0?
3. **The lockfile.** Is the regenerated `package-lock.json` consistent with `package.json` (run `npm ls --all` or `npm install --package-lock-only --dry-run` offline if your sandbox allows; report if it does not)? Does it drop Windows-only optional native packages that local development needs (for example the `@next/swc`, `lightningcss`, `@tailwindcss/oxide`, `esbuild`, `rollup` and `sharp` Windows binaries)? Look for those names in the lock and say what you find.
4. **Secrets and ids.** Do `wrangler.jsonc`, `open-next.config.ts`, `.env.example`, the docs page or any log contain a real key, token, project ref or account id? Is every runtime variable in `src/lib/env.ts` documented, and are build-time versus runtime variables described correctly for Workers?
5. **Config correctness.** `wrangler.jsonc`: compatibility date and flags, assets binding, name, no route or account binding committed. `open-next.config.ts`: sensible defaults, no cache binding that does not exist. Scripts: do `cf:build`, `cf:preview`, `cf:deploy` do what the docs say; can `cf:deploy` run by accident from `npm run build` or CI?
6. **Honesty of the claims.** For each "works" claim in the done note and docs page, is there evidence in the done note? List claims that are stated but not shown. Are the limits that matter for a multi-minute streamed generation stated correctly and with sources?
7. **`fs` on Workers.** Grep `apps/web/src` for `node:fs`, `fs/promises`, `path` joins on `process.cwd()` and similar. Which run in request handlers that would execute on a Worker, and do they fail safely?
8. **Scheduling.** The docs say what happens to the Vercel crons and the GitHub Actions schedule: is it accurate against `vercel.json` and `.github/workflows/workers.yml`?
9. **Docs build.** MDX hazards (braces outside code spans), broken internal links.

## Scope
- **Do:** read; run `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web`. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, config or spec file. No builds, no `wrangler` commands, no network calls, no `supabase` commands.

## Return format
Write `handoffs/2026-11-22-done-cloudflare-readiness-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, the real output of your checks, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat the verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None. Deployment itself is the owner's step.
