## Context

Sources read for this design (2026-11-24): `storyforge-play.bat`,
`storyforge-local.bat`, `supabase/config.toml`, `supabase/migrations/` (92
files; only `pgcrypto` and `vector` extensions), `apps/web/package.json`,
`apps/web/.env.example`, `apps/web/src/lib/env.ts`,
`apps/web/src/lib/supabase/{client,server}.ts`, `apps/web/src/proxy.ts`,
`apps/web/src/lib/ai/gateway.ts`, `apps/web/src/lib/ai/roles.ts`,
`apps/web/src/lib/worker/auth.ts`, `apps/web/next.config.ts`,
`apps/web/scripts/{claude-bridge,agy-image-bridge}.mjs`,
`apps/web/scripts/run-import.ts`, `.github/workflows/{ci,workers}.yml`, the
three `.gitignore` files, `docs/docs/architecture/local-deployment.md`,
`docs/docs/architecture/campaign-import.md`, the `cloudflare-deployment`
change, and `git ls-files` / `git log --all --name-only` output.

External facts marked "verify" were not checked against current upstream
documentation during planning and must be confirmed by the implementer
against pinned versions.

How the app uses Supabase today, which drives the database choice:

- Auth is magic link only (`auth.signInWithOtp` in
  `src/app/sign-in/actions.ts`), so a mail path is required.
- Data access is PostgREST through supabase-js, under RLS keyed on
  `auth.uid()` with the `anon`, `authenticated` and `service_role` roles.
- Realtime is used for presence (`src/lib/realtime/presence.ts`) and the
  universe review job status bar.
- Storage holds chapter images, media, exports, import sources and entity
  reference images in private buckets created by migrations, with policies on
  `storage.objects`. Signed URLs are generated server-side in six places
  (`share-links.ts`, `entity-images.ts`, `export.ts`,
  `chapter-images-data.ts`).
- `NEXT_PUBLIC_SUPABASE_URL` is the only Supabase URL. It is used by the
  browser client, the server clients and `proxy.ts`, and it is inlined into
  the client bundle at build time.

## Decisions

### 1. Database stack: trimmed Supabase self-host compose

| Option | What it is | For | Against |
|---|---|---|---|
| A. Ship the Supabase CLI stack | Users run `npx supabase start` as the owner does | Already works on the owner's PC; zero new infrastructure | Development tool: fixed demo JWT secret, so the anon and service keys are identical on every install; needs Node and npx on the host; `supabase stop --no-backup` loses data; the app is still not containerized; the CLI pulls more services than needed |
| B. Compose file of Supabase self-host images (recommended) | `supabase/postgres`, Kong, GoTrue, PostgREST, Realtime, Storage API, postgres-meta, optional Studio, Mailpit; pinned tags | Same services the app already uses, so no app rewrite; per-install secrets; named volumes; one `docker compose up`; app runs in the same compose | We own a compose file and must track upstream image versions; Supabase's reference compose has more services than needed and must be trimmed |
| C. Plain Postgres | Postgres only, app talks to it directly | Smallest image set | Auth, RLS via `auth.uid()`, Storage, Realtime and every supabase-js call would need replacing; this is an engine rewrite, not packaging |

Recommendation: **B**. Keep `db`, `kong`, `auth`, `rest`, `realtime`,
`storage`, `meta`, `mailpit`; add `studio` as an opt-in profile; drop
analytics (Logflare), vector, supavisor, imgproxy and edge functions. The
reference files (Kong config and the database init SQL that creates the
Supabase roles and schemas) are copied from Supabase's `docker/` directory at
a pinned release into `docker/supabase/`, with the upstream Apache-2.0 notice
kept. Verify: whether the pinned images still accept the legacy HS256
`anon`/`service_role` JWT keys the app uses, or require the newer publishable
and secret key format; pin to a release that accepts what the app sends.

Option A stays the developer path (`storyforge-play.bat`) and is documented as
not for sharing.

### 2. Compose layout

Core services (always on):

| Service | Image | Notes |
|---|---|---|
| `db` | `supabase/postgres` (pinned, PG 17 to match `config.toml`) | Not published. Named volume `db-data` |
| `auth` | `supabase/gotrue` (pinned) | Site URL and redirect allow list come from `instance/.env` |
| `rest` | `postgrest/postgrest` (pinned) | |
| `realtime` | `supabase/realtime` (pinned) | |
| `storage` | `supabase/storage-api` (pinned) | File backend on named volume `storage-data` |
| `meta` | `supabase/postgres-meta` (pinned) | Needed by Studio; can be dropped if Studio is never enabled |
| `kong` | `kong` (pinned) | The single Supabase gateway, published on `BIND_ADDRESS:55321` |
| `mailpit` | `axllent/mailpit` (pinned) | UI published on `BIND_ADDRESS:55324` |
| `migrate` | same `supabase/postgres` image, one-shot | Applies `supabase/migrations/` (decision 5) |
| `app` | built locally from `docker/app.Dockerfile` | Next.js standalone server on port 3100 |
| `scheduler` | small pinned `curlimages/curl` or busybox image | Drains worker routes (decision 8) |

Profiles (opt-in): `studio` (Supabase Studio behind Kong basic auth),
`research` (Inngest), `ollama` (GPU Ollama), `demo` (seed job).

Start order is enforced with health checks: `db` healthy, then `auth` and
`storage` healthy (they create the `auth` and `storage` schemas the
migrations reference, including the buckets inserted into `storage.buckets`),
then `migrate` completes successfully, then `app` and `scheduler` start.

### 3. One Supabase URL inside and outside the container

Problem: the app's server code calls Supabase at `NEXT_PUBLIC_SUPABASE_URL`.
In a browser that URL is `http://localhost:55321`; inside the `app`
container `localhost` is the container itself. Two side effects make a
separate server URL more than a one-line change:

- `@supabase/ssr` derives the auth cookie name from the URL host by default
  (`sb-<first host label>-auth-token`), so a browser on `127.0.0.1` and a
  server on `kong` would read and write different cookies.
- Server-generated Storage signed URLs embed the client's base URL, so an
  internal host would hand the browser links it cannot open.

Options:

- **3a (recommended): shared network namespace.** `app` runs with
  `network_mode: service:kong`, and Kong listens on 55321 inside its own
  namespace as well as publishing it. `http://localhost:55321` then reaches
  Kong from both the browser and the app server, and the app's port 3100 is
  published on the `kong` service. No app code changes. In LAN mode the URL is
  `http://<lan-ip>:55321`; server calls hairpin through the host's published
  port. Verify the hairpin on Docker Desktop (Windows, macOS) and Docker Engine
  (Linux).
- **3b (fallback): server-only URL.** Add `SUPABASE_INTERNAL_URL` to the
  server env schema, use it in `server.ts` and `proxy.ts`, set an explicit
  cookie name on all three clients, and rewrite the host of server-generated
  signed URLs to the public URL. About ten call sites plus tests.

Implement 3a; fall back to 3b only if the LAN hairpin fails on a supported OS.

### 4. App image and public build-time values

- `next.config.ts` sets `output: 'standalone'` only when
  `NEXT_OUTPUT=standalone`, so `npm run build`, Vercel and the Cloudflare build
  are unchanged. `outputFileTracingIncludes` adds `legal/*.md` (read from the
  filesystem by `src/lib/legal.ts`) and pdfkit's font data. Verify pdfkit
  data paths in the traced output with a PDF export smoke test.
- `docker/app.Dockerfile` is multi-stage on a pinned `node` LTS image:
  `npm ci`, `next build`, then copy `.next/standalone`, `.next/static` and
  `public` into a runtime stage that runs as a non-root user.
- `NEXT_PUBLIC_*` values are inlined at build time, and each install has its
  own anon key and site URL. The first release therefore builds the app image
  on the user's machine (`docker compose build`, with build args read from
  `instance/.env`). Changing the site URL or bind mode means a rebuild; setup
  says so. A prebuilt image with runtime public configuration is a later
  change.
- `NEXT_PUBLIC_SENTRY_DSN` and `SENTRY_DSN` default to empty so no one else's
  install reports to the owner's Sentry project. The build already skips
  source-map upload without `SENTRY_AUTH_TOKEN`; verify it still exits 0 in
  the container.

### 5. First-run setup, secrets and migrations

Entry points: `storyforge.sh` (macOS, Linux) and `storyforge.cmd` (Windows)
with subcommands `setup`, `up`, `down`, `logs`, `add-user`, `bridges`,
`demo`. They only call Docker; no host Node is needed for the core install.

`setup` runs a one-shot pinned `node` container executing
`scripts/self-host/setup.mjs`, which:

- refuses to run if `instance/.env` exists, unless `--rotate` is passed for a
  named secret that is safe to rotate (bridge tokens, Studio password);
- asks for, or takes flags for, the bind mode (`loopback` default, `lan`) and
  the site host;
- generates with `crypto.randomBytes`: `POSTGRES_PASSWORD`, `JWT_SECRET`
  (at least 32 bytes), `ENCRYPTION_MASTER_KEY` (32 bytes base64, as
  `env.ts` expects), `WORKER_SECRET` (and `CRON_SECRET` with the same value),
  `CREATOR_SESSION_SECRET`, Realtime `SECRET_KEY_BASE`, the Studio dashboard
  password, `CLAUDE_BRIDGE_TOKEN`, `AGY_IMAGE_BRIDGE_TOKEN`, and the Inngest
  event and signing keys;
- signs `ANON_KEY` and `SERVICE_ROLE_KEY` as HS256 JWTs with `JWT_SECRET`;
- writes `instance/.env` with mode 600 where the filesystem supports it, and
  prints where it is and that it must never be committed or shared;
- never prints secret values to the console except the Studio password once,
  if the `studio` profile was chosen.

`migrate` runs `scripts/self-host/migrate.sh` with `psql` from the database
image. It creates `supabase_migrations.schema_migrations` if absent, with the
same columns the Supabase CLI uses, then applies each
`supabase/migrations/*.sql` file not yet recorded, in filename order, each in
its own transaction with `ON_ERROR_STOP`, and records the version. A failure
stops the run, names the file and leaves later files unapplied; `app` does not
start because it depends on `migrate` completing successfully. Re-running is a
no-op when nothing is new, which makes upgrades `git pull` then `up`. The
script never edits or deletes migration rows.

### 6. Accounts without an instance-admin table

StoryForge has no instance-level administrator. Ownership is per story
(`stories.owner_id`, `story_members` roles owner, gm, player, spectator).
"First account becomes owner" is met without new state: the person who ran
`setup` holds `instance/.env` and is the operator; the first account they
create owns every story it creates, as today.

- Loopback mode: signup is open (only the local machine can reach it) and
  magic links go to Mailpit at `http://127.0.0.1:55324`.
- LAN mode: setup sets `GOTRUE_DISABLE_SIGNUP=true`, and the operator adds
  people with `storyforge add-user <email>`, which calls the GoTrue admin API
  with the service key from inside the compose network. LAN mode requires real
  SMTP settings, because anyone who can open Mailpit can read every magic link
  and sign in as anyone (see flags).
- An instance-admin role, if the owner wants one, is a separate engine change
  with its own migration and RLS.

### 7. Subscription bridges and local models

The Claude bridge needs a signed-in `claude` CLI and the image bridge a
signed-in `agy` CLI on the host, so both stay host programs. Neither is part
of the core install.

- `storyforge bridges` starts both with host Node, reading their tokens and
  ports from `instance/.env`, so the tokens survive restarts and match the app
  without the "start everything together" constraint the `.bat` launcher has.
- New settings `CLAUDE_BRIDGE_HOST` and `AGY_IMAGE_BRIDGE_HOST` (default
  `127.0.0.1`) set the bind address. When the bind is not loopback, the bridge
  refuses to start without a token and ignores `*_ALLOW_NO_TOKEN`.
- The app reaches them at `http://host.docker.internal:8791` and `:8792`;
  `kong` (which owns the shared namespace) gets
  `extra_hosts: host.docker.internal:host-gateway` so the name resolves on
  Linux too.
- Docker Desktop (Windows, macOS): verify that a host program bound to
  `127.0.0.1` is reachable through `host.docker.internal`. Linux: it is not,
  so `bridges` binds the Docker bridge gateway address (detected, usually
  `172.17.0.1`, or the compose network gateway), never `0.0.0.0` by default.
- The documented caveat stays: Claude Code adds the working folder name, the
  date, the model and the subscriber's email to the model's context.
- Ollama: host install by default (Docker on macOS has no GPU access). The
  same reachability rule applies: on Linux, `OLLAMA_HOST` must be the gateway
  address, not `0.0.0.0`, which would expose an unauthenticated model server
  to the LAN. The `ollama` profile runs `ollama/ollama` with NVIDIA GPU access
  for Linux and Windows users who prefer a container.

### 8. Background work

`/api/worker/extract`, `/api/worker/memory` and `/api/worker/deadlines` are
drained by GitHub Actions (`workers.yml`, every 15 minutes) for the hosted
deployment. The `.bat` launcher has no drain loop and the Inngest functions
have no cron trigger, so local extraction depends on something calling these
routes (finding, not verified at runtime; not changed for the `.bat` path by
this change). The `scheduler` service posts to each route every 60 seconds
with `Authorization: Bearer $WORKER_SECRET`, the existing worker auth
(`src/lib/worker/auth.ts`). Publication never waits on it, matching the
"never block publication on extraction" rule.

### 9. Optional parts

| Part | Default | How to turn on | Without it |
|---|---|---|---|
| World research (Inngest) | off | `research` profile; app gets `INNGEST_BASE_URL` and the generated keys; verify Inngest 4 self-host flags (`inngest start` with event and signing keys, SDK URL `http://kong:3100/api/inngest` because of the shared namespace) | "Build the world" queues jobs that nothing runs; the UI already shows queued jobs |
| Local models (Ollama) | off | host Ollama, or `ollama` profile | Use OpenRouter (free or paid key) or the Claude bridge |
| Claude subscription | off | `storyforge bridges` with a signed-in `claude` | Other model routes |
| Images | off | OpenRouter key with an image model, or the agy bridge | Illustrator is opt-in per story already |
| Video | off | `VIDEO_PROVIDER_*` env | Unchanged |
| Memory embeddings | off without a key | `OPENROUTER_API_KEY` | Memory search of older chapters is skipped, as today |
| Supabase Studio | off | `studio` profile | Use `psql` through `docker compose exec db` |
| Voice Lab | not shipped | Stays in git-ignored `experiments/` | The Voice Lab tab reports the service unavailable, as today |

### 10. Ports and bind addresses

All published ports bind `BIND_ADDRESS`, default `127.0.0.1`: app 3100, Kong
55321, Mailpit UI 55324, Studio 55323 (profile). Postgres is not published.
`lan` mode sets `BIND_ADDRESS=0.0.0.0` (or a chosen interface), disables
signup and requires SMTP. There is no TLS; anything beyond a trusted LAN
needs a reverse proxy or tunnel, which is out of scope. GoTrue's site URL and
redirect allow list are generated from the chosen host so magic links do not
fail silently (the failure mode documented in `local-deployment.md`).

### 11. Public and private material

The public repository is built from an **allow-list**, not by deleting from
the current tree. Everything not listed stays private.

| Class | Examples found today | Public? | Kept out by |
|---|---|---|---|
| Engine source, migrations, tests | `apps/web`, `supabase/migrations`, `supabase/tests` | Yes, after scrub | Allow-list includes; fixtures renamed to fictional names |
| Architecture docs, OpenSpec | `docs/`, `openspec/` | Yes, after scrub | Allow-list; one docs page and some archived changes name players or NarutoLarp and need a scrub pass |
| Build plan, GM rule framework | `STORYFORGE_BUILD_PLAN.md`, `gm-rules/` | Owner decision; `gm-rules/lessons-from-past-campaigns.md` names players | Allow-list per file |
| Story structure format and the example | campaign folder format, `examples/demo-campaign/` | Yes | Allow-list |
| Real campaigns (structure, GM notes, chapters, entities) | `NarutoLarp/` (tracked despite ignore rule), `BlackCloverLarp/`, `HunterXHunterLarp/` | No | Private repo or a folder outside the repo, passed to the importer as a path; `campaigns/` ignored; guard path deny-list |
| Chapters and story data created in the app | database rows | No | Live only in the `db-data` volume; never exported into the repo |
| Generated images and media | `GenImages/Renders/`, Storage buckets | No | `storage-data` volume; `GenImages/` ignored; guard blocks image files outside `docs/static` and `examples/` |
| Real-life photos | `GenImages/Photos/` (14 tracked in history) | No, and not in any git repository | Folder outside any repo; guard blocks image files |
| Secrets | `apps/web/.env*`, `instance/.env`, bridge tokens | No | Ignore rules; generated per install; guard blocks `.env*` except `.env.example` and secret-shaped strings |
| Possible credential | `StoryForgeLoginTest` (22 bytes, not read) | No | Not on the allow-list; owner checks it and rotates if it is a credential |
| Operations notes | `handoffs/` (973 files; 406 contain the user's home path, 59 name players), `AUTOPILOT.md`, logs | No | Private operations repo; `handoffs/` ignored in the export |
| Unrelated project | `sync/`, `sourcemap.json` (Roblox West Port code) | No | Not on the allow-list |
| Business plans | `LAUNCH_PLAN.md`, `FUTURE_IDEAS.md` | Owner decision | Not on the allow-list until approved |
| Legal drafts | `legal/` | Owner decision (drafts written for a hosted service) | Allow-list per file |
| Voice Lab and voice samples | `experiments/` | No | Already ignored; outside the export |

Mechanisms:

1. **Export.** `scripts/public-export/allowlist.txt` and `export.mjs` copy
   allowed paths into a folder outside the working repository and run the
   guard on it. The script never runs git commands, never pushes and never
   deletes. The first commit and push of the export are owner actions.
2. **Ignore rules** in the public tree: `instance/`, `campaigns/`,
   `GenImages/`, `experiments/`, `handoffs/`, `*.local`, `.env*`
   (except `.env.example`).
3. **Private material outside.** A private organization repository (or a
   plain folder such as `../LarpQuest-private/`) holds campaigns, handoffs and
   operations notes. The importer takes the campaign folder as an argument;
   `run-import.ts` no longer defaults to `NarutoLarp`.
4. **Pre-push guard.** `scripts/public-export/guard.mjs` fails on: denied
   paths; image, audio and video files outside `docs/static/` and
   `examples/`; `.env*` other than `.env.example`; files over 1 MB; strings
   shaped like JWTs, OpenRouter keys (`sk-or-`) or Anthropic keys
   (`sk-ant-`); the user's home path; and any term in a private list read
   from outside the repository (default `~/.storyforge/private-terms.txt`),
   so the player names themselves are never published. It runs from
   `.githooks/pre-push` (enabled with `git config core.hooksPath .githooks`)
   and in CI. CI cannot see the private term list unless the owner stores it
   as an encrypted repository secret; without it CI runs the other rules.

### 12. The history that is already public

The current remote (`SamOffTheBorder/LarpQuest`, public) has the private
material above in its history on `master`, `docs/interview-showcase` and
`work/storyforge-2026-11-23` (the last not pushed yet). No `.env` file was
ever committed; commit author emails are GitHub noreply addresses.

| Option | What happens | Needs from the owner | Residual exposure |
|---|---|---|---|
| 1. New organization repository from a clean export (recommended) | Create the org and an empty repo; push the allow-list export as a fresh history; make the old repo private or archive it | Create the org (or approve an agent doing it with `gh`); choose a licence; approve the allow-list and the scrub list; decide the old repo's fate (private, archived, or deleted, the owner's call under hard rule 1); approve the first push | Anyone who already cloned or forked the old repo keeps the history. Making a public repo private does not make its existing public forks private; check the fork count first |
| 2. Rewrite the existing history | `git filter-repo` removes the paths, then force-push every branch and tag; ask GitHub Support to purge cached views and pull-request refs | Approve a force-push to the public remote; accept that every existing clone breaks; contact GitHub Support | Same clone and fork caveat; more disruptive than option 1 and leaves the internal history mixed in |
| 3. Leave it | Keep the old repo public and publish going forward | Explicitly accept that real photos of players and a real campaign stay public | Full. Not recommended: the photos show real people who may not have agreed |

Independent of the option chosen, making the old repository private soon
reduces exposure of the photos. That is an owner action and does not depend
on any task in this change. No agent rewrites history, changes visibility or
pushes as part of this change.

### 13. Demo

Smallest demo that needs no paid key:

- `examples/demo-campaign/`: a new fictional campaign (working title
  "Lanternfall", already the example name in `campaign-import.md`) in the
  campaign folder format: rules, three to five characters with sheets, a few
  NPCs, factions and locations, and three published chapters. Written fresh;
  no real names; reviewed against the private term list.
- `storyforge demo` (the `demo` profile) creates a demo user through the
  GoTrue admin API and runs `run-import.ts <user-id> examples/demo-campaign`
  in a one-shot app-image container. The import is deterministic (per
  `campaign-import.md`), so seeding makes no model calls. The acceptance
  check is zero `usage_log` rows after seeding; if any import step does call
  a model, that step is skipped for the demo or the import is fixed in a
  separate change, not here.
- Tier 0, no key: sign in through Mailpit and read the seeded story, its
  chapters, characters and world.
- Tier 1, no paid key: play a turn with one of the existing routes: a free
  OpenRouter account key with the `openrouter/free` preset (zero cost), host
  Ollama with the local preset, or the person's own Claude subscription
  through the bridge. With no route configured, the existing turn failure is
  shown and the submission is kept, so it can be retried.
- Deferred: a stub narrator (a tiny OpenAI-compatible container reached
  through `OLLAMA_BASE_URL`). Narration is plain text and would work, but the
  structured roles (validator, gatekeeper, extractor and others) need
  schema-valid JSON for their own schemas, and the gateway does not tell the
  endpoint which role is calling. Only the Gatekeeper degrades gracefully on
  a parse failure. Doing this well touches the gateway, so it is not part of
  this change.
- "Demo out" may instead mean a hosted public URL. The Cloudflare build exists
  but is not deployed and is waiting on another person; a hosted demo is a
  separate decision (open question 5).

### 14. AI roles, RLS and failure behavior

- AI roles: none added or changed. Model routing stays in `gateway.ts`
  dispatch through `localRouteFor`; no conditionals on genre, universe or
  media type are introduced.
- RLS: no new tables. The compose database must pass
  `supabase/tests/rls_coverage.sql` like the CLI database does.
- Failure behavior:
  - Setup with an existing `instance/.env`: refuses and exits non-zero
    without touching the file.
  - Migration failure: `migrate` exits non-zero naming the file; `app` does
    not start; already applied migrations stay recorded; a fixed re-run
    resumes from the failed file.
  - A service unhealthy at start: compose reports the dependency; `storyforge
    up` prints the failing service's last log lines.
  - Bridge down: the existing preflight badge shows "Claude bridge
    unavailable"; turns on that route fail and stay retryable.
  - Model unavailable, timeout or invalid output: unchanged engine behavior
    (one retry with the parse error, then a typed error; failed turns keep
    their submissions).
  - Scheduler cannot reach the app: it logs and retries on the next tick;
    queued extraction waits, publication is unaffected.

## Flags (for the owner; not decisions)

- **Licence.** There is no `LICENSE` file, so a public repository is "all
  rights reserved": others may read it but not legally run, modify or share
  it. Choose before the first public push. The vendored Supabase docker files
  are Apache-2.0 and need their notice kept.
- **Claude subscription terms.** Serving a personal Claude subscription to
  other people through the bridge may conflict with Anthropic's consumer
  terms. Recommend documenting the bridge as for the subscriber's own use on
  their own machine, and reading the current terms before advertising it.
- **Antigravity terms.** Same question for the image bridge and Google's
  terms.
- **OpenRouter free models.** Rate limits apply, and free-model providers may
  log or train on prompts. Say so in the demo docs; chapters sent to them are
  no longer private.
- **Abliterated local models.** The shipped local preset uses abliterated
  (safety-removed) models. Fine for the owner's table; worth a deliberate
  choice before a public release recommends them by default.
- **Bind addresses.** Default loopback only. LAN mode is plain HTTP with no
  TLS.
- **Mailpit in LAN mode.** Mailpit shows every magic link to anyone who can
  open it, which is account takeover on a shared network. LAN mode requires
  SMTP and keeps Mailpit on loopback.
- **Default passwords.** None ship; every secret is generated. The Supabase CLI
  stack's well-known demo keys must never back an exposed instance; the docs
  say the `.bat` path is for development on one machine.
- **Studio.** Full database administration. Off by default, loopback only,
  behind a generated password.
- **Sentry.** DSNs are environment-only today; the public build must leave
  them empty so other installs do not report to the owner's project.
- **Legal drafts.** `legal/` was written for a hosted service. On a
  self-hosted install the operator, not the owner, is responsible for user
  data.
- **Players' likeness.** Renders named after real players are in history and
  in `GenImages/Renders/`.

## Phase check

Nothing here implements later-phase engine work; all phases are complete.
Four items were considered and kept out because they would add engine scope:
an instance-admin table (migration and RLS), a local embedder (vector
dimension migration), a stub narrator that needs role-aware responses
(gateway change), and runtime public configuration for a prebuilt image.

## Open questions (each with a recommendation)

1. **Repository strategy.** Recommend option 1: a new organization
   repository from a clean allow-list export, and make the old repository
   private.
2. **Licence.** Recommend deciding before the first push. AGPL-3.0 if hosted
   forks should share their changes; Apache-2.0 or MIT for the widest reuse;
   a source-available licence if commercial use should stay with you.
3. **"Story structure" in public.** Recommend: the campaign format, the GM
   rule framework (scrubbed) and the fictional example are public; a real
   campaign's structure (entity lists, GM notes) stays private with its
   chapters.
4. **"Get as much stuff off of a local model as possible."** This can mean
   "run as much as possible on local models" or "move as much as possible
   away from local models". Recommend supporting both, as the routing already
   does, and making the demo need no paid key and no GPU. Please confirm which
   you meant so the docs lead with the right default.
5. **What "a demo out" means.** Recommend the self-hosted seeded demo first,
   plus a short docs page with screenshots; a hosted public demo after the
   Cloudflare work lands.
6. **Friends on the same network.** Recommend loopback-only for the first
   release; LAN mode with SMTP as the second step.
7. **Bridges for other people.** Recommend the subscription bridges stay
   operator-only and are documented that way.
8. **Accounts.** Recommend no instance-admin table; the operator adds users
   in LAN mode with `add-user`.
9. **Old repository and photos.** Recommend making it private now, separately
   from this change.
10. **`StoryForgeLoginTest`.** Not read. Please check it and rotate the
    credential if it is one.
11. **`LAUNCH_PLAN.md`, `FUTURE_IDEAS.md`, `legal/`,
    `STORYFORGE_BUILD_PLAN.md`.** Recommend keeping the two plan files
    private and publishing the build plan and legal drafts only after a read.
12. **Prebuilt image on GitHub Container Registry.** Recommend later; build
    locally first.
13. **Default local preset in the public release.** Recommend shipping a
    neutral default and documenting the abliterated models as an option.
