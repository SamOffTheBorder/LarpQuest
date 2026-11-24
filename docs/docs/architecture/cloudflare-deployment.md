---
sidebar_position: 20
---

# Cloudflare deployment

The web app can run as a Cloudflare Worker using OpenNext and Wrangler. The shared Next.js upgrade also affects local and Vercel builds; regression review and owner approval remain open.

## How the build works

Build on Linux from a clean checkout with no `.env*` files except `.env.example` in the app or monorepo root. Supply `NEXT_PUBLIC_*` values as build environment variables; set every server secret as a Worker secret using `npx wrangler secret put NAME`. The adapter compiles environment files into the Worker bundle, so local credentials must be absent from the build context.

`npm run cf:build` checks file names, builds with the OpenNext adapter and webpack, checks the generated environment module for keys that do not start with `NEXT_PUBLIC_`, and copies legal drafts into the assets folder. The guard never reads environment file contents. `npm run cf:preview` and `npm run cf:deploy` perform the same checks before preview or deployment. Preview alone accepts `CF_ALLOW_ENV_FILES=1`; its bundle will contain those file values and must not be uploaded. The bundle check still rejects server keys, even for preview.

`wrangler.jsonc` declares the Worker name, compatibility flags, assets and self-reference bindings, and observability. It holds no secrets or account identifiers. The adapter creates symlinks; the previous Windows build failed with `EPERM`. Linux builds have been reported successful.

## Variables

Public values are build-time inputs; server settings below are runtime inputs. For local preview, supply server values through the gitignored `.dev.vars`. Configure deployed server secrets through `wrangler secret put`.

| Variable | Timing | Requirement and purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Build | Required: site origin for redirects. |
| `NEXT_PUBLIC_SUPABASE_URL` | Build | Required: Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Build | Required: Supabase public key. |
| `NEXT_PUBLIC_SENTRY_DSN` | Build | Optional: browser error reporting. |
| `SUPABASE_SERVICE_ROLE_KEY` | Runtime | Required: server access to Supabase. |
| `ENCRYPTION_MASTER_KEY` | Runtime | Required: base64-encoded 32-byte encryption key. |
| `WORKER_SECRET` | Runtime | Required: scheduled worker authentication. |
| `OPENROUTER_API_KEY` | Runtime | Required for platform-funded OpenRouter calls; optional when no such calls are made. |
| `CLAUDE_BRIDGE_URL` | Runtime | Local use only; do not set on Cloudflare. A story using the Claude subscription cannot run on the hosted site. |
| `CLAUDE_BRIDGE_TOKEN` | Runtime | Local use only; do not set on Cloudflare. It authenticates the local helper. |
| `AGY_IMAGE_BRIDGE_URL` | Runtime | Local use only; do not set on Cloudflare. Address of the local Antigravity image helper. |
| `AGY_IMAGE_BRIDGE_TOKEN` | Runtime | Local use only; do not set on Cloudflare. It authenticates the local image helper. |
| `OLLAMA_BASE_URL` | Runtime | Optional override for Ollama; defaults to `http://localhost:11434`. A deployed Worker cannot reach an Ollama server on the owner's PC through `localhost`. |
| `OLLAMA_KEEP_ALIVE` | Runtime | Optional Ollama model retention override; default `30m`. |
| `AI_REQUEST_TIMEOUT_MS` | Runtime | Optional provider request timeout override; default 900000 milliseconds. |
| `CRON_SECRET` | Runtime | Required for Vercel Cron authentication; optional for other schedulers. |
| `INNGEST_EVENT_KEY` | Runtime | Required in production for the research pipeline; optional for local Inngest development. |
| `INNGEST_SIGNING_KEY` | Runtime | Required in production for the research pipeline; optional for local Inngest development. |
| `VIDEO_PROVIDER_API_KEY` | Runtime | Required for configured direct video generation; optional when the feature is unused. |
| `VIDEO_PROVIDER_BASE_URL` | Runtime | Required for direct video generation; optional when video is unused. The built-in fallback is a placeholder host. |
| `SENTRY_DSN` | Runtime | Optional: server error reporting. |
| `CREATOR_SESSION_SECRET` | Runtime | Optional: signs the viewer audience cookies and derives voter digests for creator links and polls. Minimum 32 characters; set by the owner. Without it the creator audience features report unavailable and the rest of the app starts normally. |

## Limits and evidence

The prior local build reported approximately 4.5 MiB compressed and 21 MiB uncompressed. The reported Paid Worker size figures conflict: 10 MiB compressed in [Cloudflare's OpenNext guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) and 64 MiB uncompressed in [Workers limits](https://developers.cloudflare.com/workers/platform/limits/). These figures were read on 2026-11-22; verify before relying on them. Their different measurements leave the applicable limit uncertain; plan selection requires verification.

The same [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) page reports a 30-second Paid default CPU limit and a 10-millisecond Free CPU limit, as read on 2026-11-22; verify before relying on them. No real chapter workload has been measured on Cloudflare. The route setting `maxDuration = 60` is a Vercel setting, and the adapter reports Node middleware support as experimental.

A Manager-reported `node:22-bookworm` container test on 2026-11-22 found that a checked build with no local env files exited 0 and its env module had no keys in any mode. With a planted `.env.local`, the checked build exited 1 at the guard and printed the file name only. With the guard bypassed in the same container, the adapter build exited 0 and did compile the planted key into `.open-next/cloudflare/next-env.mjs`; the bundle check then exited 1 and printed the key name only. Both layers are therefore needed, and both were shown to work on a real build.

## Scheduling

GitHub Actions configures a 15-minute schedule in `.github/workflows/workers.yml`; execution is best effort, and its client timeout is 120 seconds. Set `WORKER_BASE_URL` to the Worker URL and keep `WORKER_SECRET` equal to the Worker secret. Cloudflare Cron Triggers would require a custom scheduled handler. Deploying a Worker does not switch off existing Vercel crons in `apps/web/vercel.json`; decide whether to retain them, especially if both deployments share a database.

## First deploy

1. After owner approval, choose a Workers plan after verifying limits, install dependencies in `apps/web`, and authenticate Wrangler. Alternatively use Workers Builds with `apps/web` as root, `npm run cf:build` as build command and `npx opennextjs-cloudflare deploy` as deploy command.
2. Set the required Worker secrets and public build variables described above.
3. Add the Worker URL and custom domain to the Supabase authentication redirect URLs and set `NEXT_PUBLIC_SITE_URL` to the same origin before building.
4. From a clean Linux build context run `npm run cf:deploy`.
5. Verify the legal pages, magic-link sign-in and acceptance, signed-out redirect, worker route authentication, and the manually triggered scheduler workflow before repointing scheduled traffic.

## Known gaps

- Not yet exercised on Cloudflare: a real streamed chapter generation; sign-in and legal acceptance against a real project; PDF and zip export; Sentry reporting; Inngest.
- `src/lib/import/campaign-folder.ts` uses `fs` for local import tooling and is not expected to run on Workers.
- Incremental static regeneration would need a cache binding.
