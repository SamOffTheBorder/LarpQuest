## Why

The owner wants to hand StoryForge to other people and publish it in a GitHub
organization (owner, 2026-11-24): "make sure we have a proper install for
Docker so that I can give it to other people", with private material
(generated images, the stories and chapters themselves) kept out of anything
shared, and "I want a demo out."

Today the only local install is the owner's Windows launcher
(`storyforge-play.bat`, `storyforge-local.bat`). It needs Node on the host,
runs `next dev`, uses the Supabase CLI development stack with its well-known
demo keys, and asks the user to paste a service key by hand. It does not run on
macOS or Linux, and it is not a safe thing to give to someone else.

The repository is also not ready to publish. The current GitHub remote is
public, and its history already contains a real campaign (`NarutoLarp/`),
real-life photos of players (`GenImages/Photos/`), renders named after real
players, about 970 internal handoff notes, an unrelated Roblox project
(`sync/`, `sourcemap.json`) and an unread 22-byte file named
`StoryForgeLoginTest`. Several app tests and scripts contain player names and
default to the private `NarutoLarp` folder.

## Build-plan phase

Phase 8 (Polish) and post-phase operations. All eight build-plan phases are
implemented (92 migrations through `20261123000031`). This change is packaging
and repository hygiene only. It adds no engine behavior, no AI role, no table
and no migration, and it adds no genre, universe or media-type conditional.
The few code changes are deployment plumbing (listed under Impact). Items that
would pull new engine scope forward are listed as non-goals.

## What Changes

- A Docker Compose install that runs on Windows, macOS and Linux with Docker
  as the only required prerequisite: the web app built as a production image,
  a trimmed set of pinned Supabase self-host images, a one-shot migration
  service, a scheduler that drains the worker routes, and Mailpit for
  sign-in mail.
- First-run setup that generates every secret on the user's machine
  (database password, JWT secret and signed keys, encryption key, worker
  secret, bridge tokens, Studio password) into a git-ignored `instance/.env`.
  Nothing secret ships in the repository, and setup never overwrites an
  existing instance file.
- Loopback-only binding by default, an explicit opt-in for LAN access, and no
  published database port.
- Optional compose profiles for world research (Inngest), a GPU Ollama
  container and Supabase Studio. The Claude and Antigravity subscription
  bridges stay host programs, with a bind-host setting so the container can
  reach them on every OS. Voice Lab is not shipped.
- A public/private boundary: the public repository is built from an
  allow-list export. Private campaigns, chapters, images, photos, secrets and
  operations notes live outside it. A pre-push guard blocks private paths,
  image files, environment files, secrets, large files and a private
  name list kept outside the repository.
- A small demo: a fictional example campaign seeded by the existing
  deterministic importer, readable with no keys at all and playable with a
  free OpenRouter key, a local Ollama model or the person's own Claude
  subscription.
- Documentation of the three options for the already-public history, with
  what each needs from the owner. None of them is executed by this change.

## Non-goals

- Rewriting git history, force-pushing, changing repository visibility,
  creating the organization or pushing anything. These are owner actions.
- A Voice Lab container (Python with a GPU; voice samples are private).
- Deploying to Cloudflare or Vercel. Those paths stay unchanged.
- An instance-administrator role or a "first account owns the instance"
  table. That would need new persisted state, a migration and RLS, which is
  engine scope and not packaging.
- A local embedder. It needs a vector-dimension migration for
  `chapter_memory` (see `docs/architecture/local-deployment.md`).
- Password sign-in, TLS termination or internet exposure.
- A prebuilt public image with runtime public configuration. The first
  release builds the app image on the user's machine.
- A stub narrator that touches `gateway.ts`. A stub is listed only as a
  deferred option in the design.

## Capabilities

### New Capabilities

- `self-host-install`: installing and running StoryForge from a clean
  checkout with Docker Compose on Windows, macOS and Linux, with
  machine-generated secrets, automatic migrations and safe defaults.
- `public-private-boundary`: what may enter the public repository, where
  private material lives, and the guard that enforces it.
- `demo-instance`: a seeded fictional example story that can be read without
  any key and played without paid keys.

### Modified Capabilities

None. `local-deployment` (the Supabase CLI launcher path) keeps working
unchanged and is documented as the developer path.

## Impact

- New, outside `apps/web/src`: `docker/` (compose file, Kong config, pinned
  Supabase init SQL with attribution, app Dockerfile), `scripts/self-host/`
  (setup, migrate, add-user, bridges launcher), `scripts/public-export/`
  (allow-list, export, guard), `.githooks/pre-push`, `storyforge.sh` and
  `storyforge.cmd` wrappers, `examples/demo-campaign/`.
- Small `apps/web` changes: `next.config.ts` standalone output behind an
  environment switch with file-tracing includes for `legal/` and pdfkit data;
  `scripts/claude-bridge.mjs` and `scripts/agy-image-bridge.mjs` gain a
  bind-host setting; `scripts/run-import.ts` loses its private default
  folder; tests and scripts that name real players are changed to fictional
  names.
- Root `.gitignore`: `instance/`, `campaigns/`, `GenImages/`, `handoffs/`
  (in the public export).
- Docs: a self-host install page, a public/private page and a demo page.
- No database, migration, RLS, engine, AI-role or model-routing changes.
  Vercel, Cloudflare and `storyforge-play.bat` behavior is unchanged.
