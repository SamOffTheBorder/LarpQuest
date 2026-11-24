# Done note: cloudflare-readiness

**By:** Builder subagent (Claude Sonnet 5.5)  **Date:** 2026-11-22  **Handoff:** Manager's prompt (no handoff file)

## Result
Partly done as a verified build: the Cloudflare build succeeds and smoke-tests under `wrangler dev` in a Linux container, but it was not run on native Windows (blocked by symlink EPERM) and nothing was deployed.

## What was done
- OpenSpec change `openspec/changes/cloudflare-deployment/` (proposal, design, spec, tasks, `.openspec.yaml`).
- `apps/web/package.json`: devDependencies `@opennextjs/cloudflare ^1.20.18`, `wrangler ^4.166.0`; scripts `cf:build`, `cf:preview`, `cf:deploy`.
- FLAGGED: `next` 16.3.0 to 16.4.6 and `eslint-config-next` to 16.4.6 (adapter peer range `>=16.4.5`). Vercel will now build 16.4.6.
- `apps/web/package-lock.json` regenerated on Linux (large reformat diff; Windows-generated lock failed Linux `npm ci` with `Missing: diff@9.0.0`).
- `apps/web/wrangler.jsonc`, `apps/web/open-next.config.ts` (webpack build command for Cloudflare only), `apps/web/scripts/cf-copy-legal.mjs`.
- `apps/web/.gitignore`: `/.open-next`, `.dev.vars`, `.wrangler`.
- `apps/web/src/lib/legal.ts`: falls back to the ASSETS binding when `readFile` fails (no Cloudflare import in app code).
- `apps/web/.env.example`: Cloudflare section.
- `docs/docs/architecture/cloudflare-deployment.md` plus `docs/sidebars.ts` entry.
- No other dependency added beyond the adapter and wrangler.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npm test` (apps/web, PowerShell) | pass | 117 files, 1184 tests passed, exit 0 |
| `npm run typecheck` | pass | exit 0 |
| `npm run build` | pass | exit 0 |
| `npx openspec validate cloudflare-deployment` | pass | "Change 'cloudflare-deployment' is valid", exit 0 |
| `npm run build` in `docs/` | pass | "Generated static files", exit 0 |
| Cloudflare build (Docker `node:22-bookworm`) | pass | exit 0; Total Upload 20968 KiB / gzip 4611 KiB |
| `wrangler dev` smoke test, placeholder env | pass | `/`, `/sign-in`, `/terms`, `/privacy`, `/acceptable-use` 200; `/stories` 307; unauthenticated `/api/worker/extract` 401; authenticated call reached the handler and failed only on placeholder Supabase DNS |
| Linux `npm ci` with new lockfile | pass | |

Build warnings: wrangler compat date 2025-12-01 "consider updating"; experimental Node middleware (`proxy.ts`); harmless esbuild "Duplicate key axisIndex" from a vendor chunk.

Bundle vs limits: 4.5 MiB gzip is over Free (3 MiB), within Paid. Cloudflare's pages conflict (OpenNext notes 10 MiB compressed; platform limits say 64 MiB uncompressed). Both fit on Paid.

## Failed or skipped
- Native Windows `opennextjs-cloudflare build` fails with `EPERM ... symlink`; needs Developer Mode, WSL or Linux CI. Verified only in Docker Linux.
- Earlier `npm test` failures ("Vitest failed to find the runner", all 117 files) were caused by running from Git Bash with a lowercase drive path (`c:/Users/...`), which duplicates the vitest module instance. Running from PowerShell with the normal path passes. Not a code issue.
- Not deployed, no login, no Cloudflare contact. A real model stream, a real Supabase and a real browser sign-in were not tested.
- Sentry, pdfkit, jszip and Inngest only confirmed to load.
- `src/lib/import/campaign-folder.ts` uses `fs`; not examined (out of scope), not expected on Workers.
- `maxDuration = 60` exports in worker routes have no effect on Workers.
- Docker container `cfwork` removed; no wrangler/workerd process left.

## Facts and sources
- https://opennext.js.org/cloudflare
- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://developers.cloudflare.com/workers/platform/limits/
- Turbopack drops the instrumentation chunk from standalone output, so Cloudflare uses `next build --webpack`.

## Questions for the owner
- Workers Paid plan? The Free plan cannot run this app (size and 10 ms CPU).
- Custom domain, or the `workers.dev` URL?
- Move the crons to Cloudflare Cron Triggers (needs a custom worker wrapper), or keep GitHub Actions with a new `WORKER_BASE_URL`?
- Is the `next` 16.3.0 to 16.4.6 bump acceptable for Vercel too?
- Linux CI or Windows Developer Mode for building locally?
- If ISR is ever added, an R2 incremental cache is needed.

## Review
**Reviewer:** not yet reviewed (Codex B or Manager should review).

## Next
Review, then owner decisions above; first deploy per the docs page.
