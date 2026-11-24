---
sidebar_position: 22
---

# Local deployment

StoryForge can run entirely on one machine — local database, local auth, and
local text generation via [Ollama](https://ollama.com) — with no OpenRouter
key, no hosted Supabase project, and no outbound traffic except one exception
(memory extraction's `embedder` role, see below). Nothing in the engine
changes for this: `gateway.ts`'s `resolveEndpoint` already routes any model
string prefixed `ollama/` to a local Ollama server instead of OpenRouter, and
`env.ts` already makes `OPENROUTER_API_KEY` optional. This page is
configuration and a verification checklist, not new engine behavior.

## Prerequisites

- **Docker Desktop**, running (`docker info` returns a server version). The
  local Supabase stack is a set of Docker containers defined in
  `supabase/config.toml`.
- **Ollama**, running (`ollama serve`, or its background service) with at
  least the local preset's models pulled:
  ```
  ollama pull huihui_ai/qwen3-abliterated:14b-q4_K_M
  ollama pull huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M
  ```
  These are the two models the shipped local preset resolves to — see
  [Which models, and why](#which-models-and-why) below.

## Bring-up sequence

From the repo root:

```
npx supabase start
```

This starts the local stack and prints an `API_URL`, `ANON_KEY`, and
`SERVICE_ROLE_KEY` — copy these into a new
`apps/web/.env.development.local` (**not** `.env.local` — see
[Why a separate env file](#why-a-separate-env-file) below):

```
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=<API_URL from supabase start>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY from supabase start>
SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY from supabase start>
OLLAMA_BASE_URL=http://localhost:11434
ENCRYPTION_MASTER_KEY=<node -e "console.log(require('crypto').randomBytes(32).toString('base64'))">
WORKER_SECRET=<node -e "console.log(require('crypto').randomBytes(24).toString('base64'))">
```

Leave `OPENROUTER_API_KEY` unset entirely — the app starts and generates
without it as long as every configured role resolves to an `ollama/...`
model.

Then, from `apps/web`: `npm run dev`, and sign in at the site URL above. The
magic link the sign-in form sends is never emailed — it's caught by
Supabase's local mail server (Mailpit), printed as part of `supabase start`'s
own output under `MAILPIT_URL` (defaults to `http://127.0.0.1:54324`).

A double-clickable launcher, `storyforge-local.bat` at the repo root,
automates all of the above. It checks Docker, Ollama, Node and the `claude`
command, runs `supabase start`, generates `.env.development.local` on first
run, then opens three console windows: the Claude bridge
(`apps/web/scripts/claude-bridge.mjs`), Inngest (`npm run dev:inngest`, which
runs the universe research pipeline; without it "Build the world" queues its
jobs and nothing picks them up) and the web UI. The web UI runs on port 3100,
not 3000, and the launcher opens `http://localhost:3100`. Closing the three
windows stops the app; Supabase keeps running until `npx supabase stop`. See
the launcher's own comments for what it assumes.

### Launching with Voice Lab

`storyforge-voice-lab.bat` at the repo root starts two existing launchers in
separate windows: `storyforge-local.bat` and
`experiments/voice-lab/voice-lab.bat`. It refuses to start either if one of
the two files is missing. The Voice Lab launcher checks for its Python
environment (`tts-service/.venv`) and Node, then starts the text-to-speech
service and the Voice Lab web UI (`http://localhost:5173`); the combined
launcher sets `VOICE_LAB_NO_BROWSER=1` so only StoryForge opens a browser.

A GM reaches Voice Lab from the story page through the **Voice Lab** button,
which opens `/stories/<storyId>/voice-lab`. That page checks the Voice Lab
service at `http://localhost:8000/health`, syncs the story's active character
entities (`/api/stories/<storyId>/voice-lab/snapshot`) and embeds the Voice Lab
UI in a frame. The `experiments/` folder is git-ignored, so the standalone
Voice Lab app is not part of the tracked repository; the StoryForge side of
the integration is.

## Using your Claude subscription

You can use your Claude subscription for StoryForge's text roles on this computer. Install the Claude Code program and sign in on this computer, then start StoryForge with `storyforge-local.bat`. The launcher starts a small local helper program (the Claude bridge, listening on `http://127.0.0.1:8791`) and passes it a new token for that session. If `claude` is not on the path, the launcher warns that subscription roles will fail. This option works on this computer, not on a hosted site.

Story settings shows the bridge's health in the deployment preflight badge: "Claude bridge available" with a version, or "Claude bridge unavailable" with the step to fix it (start with `storyforge-local.bat`, or run `node scripts/claude-bridge.mjs` in `apps/web`).

In a story's Model settings, choose **Use my Claude subscription for everything**. Pick **Recommended mix**, or choose a model and an effort level; **Default** uses the program's default effort. You can also choose a Claude subscription model and effort for an individual text tier or role. Explicit role choices take precedence over tiers.

If the subscription usage limit is reached, the turn fails with a clear message and can be retried after the limit resets; submissions are retained. Calls record zero cost, so spend caps do not see subscription usage. Embeddings, images and video do not use the subscription. When no OpenRouter key is configured, memory search of older chapters is skipped if the memory search model uses OpenRouter, as all memory search models do today.

The helper cannot stop the Claude Code program from adding its working folder name, the date, the model name and the owner's email address to what the model sees. The model is told never to mention them, but could still repeat them in prose.

## Which models, and why

The shipped local preset resolves most configurable text roles to
`huihui_ai/qwen3-abliterated:14b-q4_K_M` (~9 GiB resident), with two
exceptions. `validator`, `gatekeeper`, and `researcher` resolve to
`huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M` (~5 GiB) instead. This
split was found necessary during live verification, not assumed up front:
Qwen3 reliably handles narration, but returned an empty `{}` for
`validator`'s `{violations: [...]}` shape on this box, failed `gatekeeper`'s
stricter verdict schema often enough to block turns once every character
action started being routed through the Gatekeeper (the
`character-action-labels-and-gatekeeping` change), and later `researcher`
joined once the World Advisor made it a strict-schema caller. Dolphin3 —
trained with function-calling/agentic use as an explicit design goal —
produces the correct shape reliably for all three. Both models fit resident
in Ollama simultaneously within a 12 GiB card's budget.

Two more exceptions are **`arc_planner`** (the "Draft with AI" / "Edit with
AI" arc-plan actions on the World tab, plus the background starter draft at
premise approval) and **`beat_checker`** (the post-publish scheduled-beat
check). The local preset keeps both on a hosted model, not either Ollama
model. `arc_planner`: a full arc-plan generation is a single large one-shot
JSON call rather than the short per-turn strict-schema calls Dolphin3
handles, and on this box it exceeded the 180-second provider timeout on the
8B model. `beat_checker`: a one-shot structured classification the 8B strict
model is unreliable at, run once per published chapter and off the critical
path — the same reasoning. A GM who wants either fully local, and is willing
to accept the latency / reliability trade, can override the role to an Ollama
model in Model Settings — only the defaults are hosted.

If a Gatekeeper call still fails to parse after its retry, the turn does not
fail: the verdict degrades to `allow_with_limits` with a note telling the
narrator the ruling was unavailable and to use its own judgment within the
character's established capabilities. A hosted story on a capable model
effectively never hits this; it exists so a weak local model cannot hard-block
play.

A GM who wants stronger prose specifically from the narrator can swap that
one role to `ollama/nchapman/mn-12b-mag-mell-r1:12b` (Mag-Mell, a
Mistral-Nemo roleplay/storytelling merge) via the model picker in story
settings — this is a per-story override, not a change to the shipped
default, since Mag-Mell has not been vetted for the structured-output roles.
Adding a third resident model this way means Ollama's `OLLAMA_KEEP_ALIVE`
setting starts to matter for avoiding load/unload thrash between turns —
worth a short value (a few minutes) if you take this path.

### The `<think>` leak, and why it's fixed for every model

Qwen3 runs in a reasoning mode that emits a `<think>...</think>` block before
its real answer, unprompted. Early testing found this leaking two places: an
unstripped block left nothing for the JSON-parsing fallback to find but an
unrelated empty `{}` (this was the actual root cause of the validator
failure above, not a schema mismatch), and a published chapter's prose once
contained the raw reasoning text verbatim. Both are fixed generically in
`gateway.ts` (`stripThinkingBlock`) — applied to any structured-output parse
and to the final narration text, regardless of which model produced it. This
costs nothing for a model that never emits the tag (Claude, GPT-family,
Dolphin3) and protects against any future reasoning model that does.

## The privacy preflight

Story settings shows a report — not a gate — of which configured roles
currently resolve to a local model versus a remote one, and whether the
database and site origin are loopback addresses. A story can be "mostly
local" (e.g. one role left on a remote default) and the preflight will name
that role specifically rather than showing a single pass/fail badge. It also
always flags that `embedder` (chapter-memory extraction) calls OpenRouter in
this deployment mode regardless of every other role's setting — see
[What stays remote](#what-stays-remote).

## What stays remote

- **`embedder`** (chapter-memory embeddings) always calls OpenRouter.
  `gateway.ts`'s `embedText` posts to a hardcoded OpenRouter endpoint on a
  separate code path from the structured/narration calls — routing it
  locally is a separate future change with its own vector-dimension
  migration consequences for `chapter_memory` (Ollama's embedding models
  don't share OpenAI's embedding dimensions).
- **`illustrator`/`videographer`** (chapter illustration and video) stay on
  their existing remote/direct-provider transports. Both are opt-in and off
  by default regardless of deployment mode.

Neither of these blocks anything: memory extraction runs after chapter
publication, never before it (see [the turn loop](/architecture/turn-loop)),
so a network hiccup on the `embedder` call delays memory indexing, not play.

## Troubleshooting

**A container fails to start with a port-bind "permissions" error, not a
"port in use" error.** Windows can reserve wide, dynamic TCP port ranges
that silently overlap the Supabase CLI's default ports (54321-54324). Check
with:
```
netsh interface ipv4 show excludedportrange protocol=tcp
```
If any of 54321-54324 falls inside a listed range, move the whole local
stack to a clear range (e.g. 553xx) in `supabase/config.toml`'s `[api]`,
`[db]`, `[studio]`, and `[local_smtp]` sections, and update
`.env.development.local`'s `NEXT_PUBLIC_SUPABASE_URL` to match.

**`http://localhost:3000` shows something unexpected, or the sign-in
redirect fails.** Another process (another project's dev server, a
different app) may already be bound to port 3000. Run the app on a
different port (`next dev -p 3100`) and update three places to match:
`.env.development.local`'s `NEXT_PUBLIC_SITE_URL`, and
`supabase/config.toml`'s `[auth] site_url` and `additional_redirect_urls` —
GoTrue (the local auth server) rejects a magic-link redirect to any origin
not in that list, so a mismatch here fails sign-in silently rather than
loudly.

## Why a separate env file

`apps/web/.env.local` commonly holds real hosted credentials (a live
Supabase project, an ngrok tunnel for the site URL) for a deployment already
in use. Editing it in place to point at a local stack risks losing that
configuration. Next.js's own env file precedence
(`.env.development.local` → `.env.local` → `.env.development` → `.env`, first
match wins per variable) means a `.env.development.local` file overrides
`.env.local` for `next dev` without ever touching it — this is what
`storyforge-local.bat` generates, and what this page's bring-up steps
assume.
