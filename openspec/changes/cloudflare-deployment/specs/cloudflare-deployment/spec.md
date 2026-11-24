## ADDED Requirements

### Requirement: Cloudflare Worker build

The repository SHALL provide scripts in `apps/web` that build the app into a
Cloudflare Worker with the OpenNext Cloudflare adapter and preview or deploy
it with `wrangler`. The build MUST NOT deploy, authenticate or contact a
Cloudflare account unless the deploy script is run explicitly.

#### Scenario: Build produces a Worker bundle

- **WHEN** `npm run cf:build` runs on Linux in `apps/web`
- **THEN** it exits 0 and writes `.open-next/worker.js` and
  `.open-next/assets`

#### Scenario: Build artifacts are not committed

- **WHEN** a Cloudflare build has been run
- **THEN** `.open-next`, `.wrangler` and `.dev.vars` are ignored by git

### Requirement: Vercel and local behavior unchanged

Adding the Cloudflare target MUST NOT change `npm run dev`, `npm run build`,
or the Vercel deployment. Webpack SHALL be used only by the Cloudflare build
command.

#### Scenario: Standard build is unaffected

- **WHEN** `npm run build` runs in `apps/web`
- **THEN** it uses the Next.js default bundler and exits 0

### Requirement: Legal documents without a filesystem

The legal pages and legal-acceptance recording SHALL work on Workers, where no
runtime filesystem exists, by reading the drafts from the Worker's static
assets when the filesystem read fails.

#### Scenario: Legal page renders on Workers

- **WHEN** `/terms` is requested from the Worker
- **THEN** it responds 200 with the terms text

#### Scenario: Filesystem is still preferred

- **WHEN** the legal file exists on disk
- **THEN** it is read from disk and the assets binding is not used

### Requirement: No secrets in repository files

Deployment configuration SHALL contain no secret values and no real project
identifiers; secrets are supplied as Worker secrets or `.dev.vars`.

#### Scenario: Configuration is placeholder-only

- **WHEN** `wrangler.jsonc` and `.env.example` are inspected
- **THEN** they contain only placeholders and variable names

### Requirement: Documented first deploy

The documentation SHALL describe the build, every variable, the limits that
affect streamed chapter generation, scheduling, and the owner's first-deploy
steps.

#### Scenario: Docs build passes

- **WHEN** `npm run build` runs in `docs/`
- **THEN** it exits 0 with no broken links

### Requirement: Isolate environment files from Cloudflare builds

Cloudflare scripts MUST reject environment files in the app or monorepo root, except `.env.example`, before building. Preview alone MAY allow `CF_ALLOW_ENV_FILES=1` with a warning that its bundle must not be uploaded. Every build MUST reject generated environment modules containing keys without the `NEXT_PUBLIC_` prefix.

#### Scenario: A local environment file is present

- **WHEN** a deploy starts with `.env.local` in the app or repository root
- **THEN** the guard names the file and stops before building even if the override is set

#### Scenario: A server key is compiled

- **WHEN** the generated environment module contains a server key
- **THEN** bundle verification names the key and fails without printing its value
