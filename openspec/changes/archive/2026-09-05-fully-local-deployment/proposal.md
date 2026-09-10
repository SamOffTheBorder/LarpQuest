## Why

StoryForge today cannot be run privately. Every deployment path in the repo
assumes a hosted Supabase project, an OpenRouter key, and a public origin —
`apps/web/.env.local` currently points `NEXT_PUBLIC_SITE_URL` at an ngrok
tunnel and `NEXT_PUBLIC_SUPABASE_URL` at a hosted project. A GM who wants to
run a campaign for themselves, on their own machine, with no link to hand out
and no story content leaving the box, has no supported way to do it.

Most of the work is already done and unexercised:

- **Text generation is already local-capable.** `gateway.ts`'s
  `resolveEndpoint` routes any role whose resolved model carries the `ollama/`
  prefix to a local Ollama server instead of OpenRouter, and `env.ts` already
  makes `OPENROUTER_API_KEY` optional precisely so a fully-local deployment
  needs no key. The story model picker already surfaces a "Local (Ollama)"
  group from `ollama-models.ts`. None of this is currently reachable as a
  coherent deployment because nothing seeds a story's `model_config` with
  local models and nothing verifies the resulting configuration is offline.

- **The database and auth already have a local path, unused.**
  `supabase/config.toml` already configures a full local stack — Postgres,
  Studio, and a local SMTP catcher on port 54324 so `signInWithOtp` magic
  links appear in a local inbox instead of being emailed. The only blocker is
  Docker, which is not installed on this box, and which `CLAUDE.md` currently
  records as a permanent constraint.

This change makes "run the whole thing on my machine, share nothing" a
first-class, verifiable deployment mode for text generation, the database, and
auth.

**Build-plan phase:** Phase 8 (Polish). It adds no engine capability and
reorders nothing. Every capability it touches — the AI gateway and role table
(Phase 1) — is already shipped. This is a deployment-surface change on top of
it.

## What Changes

- **A documented, verifiable local deployment mode.** A new `local-deployment`
  capability covers: running the Supabase stack locally via the existing
  `supabase/config.toml` (which already configures a local SMTP catcher on
  port 54324 so the magic-link auth in `sign-in/actions.ts` works with no mail
  provider), pointing `NEXT_PUBLIC_SITE_URL` at localhost, and a **preflight
  check that reports, per role, whether that role currently resolves to a
  local model or would leave the machine.** A GM can answer "is this story
  actually private?" without reading code.

- **A local model preset for story creation.** Story creation currently seeds
  `defaultModelConfig()`, which is entirely OpenRouter Anthropic ids — so a
  brand-new story on a local box fails every call rather than running locally.
  This change adds a documented local preset (Ollama ids for every
  configurable text role) selectable at story creation, so a local-first GM
  gets a runnable story without hand-editing seven roles.

- **`CLAUDE.md`'s "No Docker or psql in this environment" note is corrected.**
  That note currently steers all migration work toward `supabase db push`
  against the hosted project. Once Docker is installed it is false and
  actively misleading, and the local stack it forbids is the prerequisite for
  everything here.

## Capabilities

### Added Capabilities
- `local-deployment`: running StoryForge's text generation, database, and auth
  entirely on one machine with no outbound model or database traffic — local
  Supabase stack, local auth via the SMTP catcher, a local model preset, and a
  per-role preflight that reports whether each configured role is local or
  remote.

### Modified Capabilities
None. `ai-gateway`'s existing Ollama transport already covers everything this
change needs from the gateway; no gateway behavior changes.

## Non-goals

- **No local image or video generation.** `illustrator` and `videographer`
  stay on their existing OpenRouter/direct-provider transports, unchanged.
  `experiments/voice-lab` has a working local image pipeline against a
  loopback A1111/Forge server, but its output quality on this box has not been
  good enough to justify porting it — that stays parked as a future change if
  the local image path improves. `chapter-illustration` and `chapter-video`
  are already opt-in and off by default; a local deployment simply leaves them
  disabled or pointed at the existing remote transport if the GM chooses to
  keep paying for them.

- **No local embeddings.** The `embedder` role keeps its OpenRouter default in
  this change. Ollama serves embedding models, but `gateway.ts`'s `embedText`
  posts to a hardcoded `OPENROUTER_BASE_URL` on a different code path from
  `callStructured`, and routing it locally is a separable change with its own
  vector-dimension migration consequences for `chapter_memory`.

- **No migration of the existing NarutoLarp markdown campaign into
  StoryForge.** `NarutoLarp/` is a hand-maintained markdown GM setup that has
  never run through the app. Importing it is a distinct data-migration change
  and is not attempted here.

- **No porting of any voice-lab code.** Nothing from `experiments/voice-lab`
  is moved into `apps/web` in this change.

- **No change to auth, RLS, `story_members` gating, or multiplayer.** A local
  deployment runs the same schema and the same policies as a hosted one — it
  is single-user by virtue of being the only account on the box, not by
  bypassing membership. Nothing here weakens a security boundary.

- **No vendoring of Ollama or any model weights.** Ollama is a documented
  external prerequisite, installed and managed by the user.

- **No removal of the hosted path.** OpenRouter and hosted Supabase remain
  fully supported; this change adds a mode, it does not replace one.
