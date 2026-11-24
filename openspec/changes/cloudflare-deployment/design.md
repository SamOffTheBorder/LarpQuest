## Context

Sources: https://opennext.js.org/cloudflare ,
https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/ ,
https://developers.cloudflare.com/workers/platform/limits/ .

The adapter runs Next.js on the Workers Node.js runtime (`nodejs_compat`).
`proxy.ts` is supported through the adapter's Node middleware path, which the
adapter flags as experimental.

## Decisions

- **Adapter, not `next-on-pages`.** `@opennextjs/cloudflare` is the route
  Cloudflare documents for Next.js 16 and supports the Node runtime the app
  needs (Supabase, pdfkit, Sentry).
- **Webpack for the Cloudflare build only.** With Turbopack the standalone
  output lacks `server/chunks/*` for `instrumentation.js`, so every request
  failed with `ChunkLoadError`. `open-next.config.ts` sets
  `buildCommand = 'npx next build --webpack'`; `npm run build` still uses
  Turbopack.
- **Legal drafts via the ASSETS binding.** `scripts/cf-copy-legal.mjs` copies
  `legal/*.md` into `.open-next/assets/legal`. `legal.ts` tries `readFile`
  first and falls back to `env.ASSETS` read from
  `globalThis[Symbol.for('__cloudflare-context__')]`, so no Cloudflare package
  is imported by app code and Vercel bundles are unaffected.
- **No incremental cache.** The app uses no ISR, so no R2 binding is declared.
- **Scheduling unchanged.** GitHub Actions keeps draining the worker routes
  every 15 minutes; only `WORKER_BASE_URL` changes. Cron Triggers would need a
  custom worker wrapper and are deferred.
- **`next` 16.4.6.** The adapter's peer range is `>=16.4.5` for Next 16.

## Risks

- Windows hosts cannot run the adapter build (symlink EPERM) without Developer
  Mode or WSL; Linux CI and Docker work.
- The compressed bundle is about 4.5 MiB gzip: over the Free plan's 3 MiB,
  within the 10 MiB Paid figure.
- Streaming a multi-minute chapter generation is untested against a real model.
- Sentry, pdfkit, jszip and Inngest were only verified to load, not exercised.
