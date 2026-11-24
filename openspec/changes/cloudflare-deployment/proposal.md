## Why

The owner wants the web app deployable to Cloudflare Workers as well as
Vercel. The app is Next.js 16 on the App Router, so the supported route is the
OpenNext Cloudflare adapter (`@opennextjs/cloudflare`) deploying through
`wrangler`.

## What Changes

- Add `@opennextjs/cloudflare` and `wrangler` as devDependencies of `apps/web`.
- Add `wrangler.jsonc`, `open-next.config.ts` and the `cf:build`,
  `cf:preview` and `cf:deploy` npm scripts.
- Build the Cloudflare bundle with webpack (`next build --webpack`) because the
  Turbopack output omits the instrumentation chunk Sentry needs on Workers.
  The normal `npm run build` is unchanged.
- Serve the legal drafts from Worker static assets, because Workers have no
  runtime filesystem. `src/lib/legal.ts` keeps reading the filesystem first.
- Raise `next` and `eslint-config-next` from 16.3.0 to 16.4.6, the adapter's
  minimum supported Next.js 16 release.
- Document the deployment in `docs/architecture/cloudflare-deployment.md` and
  the variables in `.env.example`.

## Capabilities

### New Capabilities

- `cloudflare-deployment`: building and running the web app as a Cloudflare
  Worker without changing Vercel or local behavior.

### Modified Capabilities

None.

## Impact

- `apps/web`: `package.json`, `package-lock.json`, `wrangler.jsonc`,
  `open-next.config.ts`, `scripts/cf-copy-legal.mjs`, `.gitignore`,
  `.env.example`, `src/lib/legal.ts`.
- `docs/`: one new architecture page and a sidebar entry.
- No database, engine or migration changes. Nothing is deployed by this change.
