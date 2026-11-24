## 1. Adapter and configuration

- [x] 1.1 Add `@opennextjs/cloudflare` and `wrangler` devDependencies; raise `next` and `eslint-config-next` to 16.4.6.
- [x] 1.2 Add `wrangler.jsonc`, `open-next.config.ts` and the `cf:*` scripts.
- [x] 1.3 Ignore `.open-next`, `.wrangler`, `.dev.vars`.
- [x] 1.4 Build with webpack in the Cloudflare build only.

## 2. Runtime fixes

- [x] 2.1 Copy legal drafts into Worker assets (`scripts/cf-copy-legal.mjs`) and fall back to them in `src/lib/legal.ts`.

## 3. Documentation

- [x] 3.1 Document variables in `.env.example`.
- [x] 3.2 Add `docs/docs/architecture/cloudflare-deployment.md` and its sidebar entry.

## 4. Verification

- [x] 4.1 Cloudflare build exits 0 on Linux (Docker) and smoke-tests under `wrangler dev`.
- [x] 4.2 `npm test`, `npm run typecheck`, `npm run build` pass; docs build passes.
