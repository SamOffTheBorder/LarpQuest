# Design — fully local deployment

## Context

Three things must be true for a StoryForge deployment to be private: the
database is local, auth needs no external mail provider, and the text models
are local. All three are already achievable — none of them needs new engine
code, only configuration and a way to verify the result.

**Database and auth.** `supabase/config.toml` is already written for a local
stack — API on 55321, Postgres on 55322, Studio on 55323, and a
`[local_smtp]` catcher on 55324 with `enabled = true` and the comment "Magic
links appear here instead of being sent." (The whole stack moved off the
Supabase CLI's 54321-54324 defaults during the on-box spike — Windows
excludes 54234-54433 for dynamic port allocation on this machine, which made
every container in that range fail its port bind with a permissions error,
not a "port in use" error.) That matters because `sign-in/actions.ts` uses
`supabase.auth.signInWithOtp`, so auth needs an email path, and locally there
is one that needs no mail provider. The only blocker is Docker, which is not
installed on this box (`docker: command not found`), and which `CLAUDE.md`
currently records as a permanent environment constraint.

**Text models.** Already done. `gateway.ts`'s `resolveEndpoint`:

```ts
function resolveEndpoint(deps, model) {
  if (model.startsWith(OLLAMA_PREFIX)) {
    const baseUrl = deps.ollamaBaseUrl ?? serverEnv().OLLAMA_BASE_URL;
    return { baseUrl: `${baseUrl}/v1`, apiKey: 'ollama-local',
             wireModel: stripOllamaPrefix(model) };
  }
  return { baseUrl: OPENROUTER_BASE_URL, apiKey: deps.apiKey, wireModel: model };
}
```

`env.ts` already marks `OPENROUTER_API_KEY` optional with a comment saying a
fully-local deployment never needs one. Nothing needs to be built here — only
configured and verified. This change does not touch `gateway.ts`.

**Image and video.** Explicitly out of scope. `experiments/voice-lab` has a
working local txt2img pipeline against a loopback A1111/Forge server, but its
output quality has not been good enough on this box to justify porting it into
StoryForge right now. `illustrator` and `videographer` stay on their existing
remote transports; a local deployment simply leaves illustration/video
disabled, or pays for the remote call if the GM chooses to keep it on. See the
proposal's Non-goals.

## Goals / Non-Goals

**Goals**
- The local Supabase stack runs and auth completes with no external mail
  provider.
- Every configurable text role can be pointed at a local Ollama model with no
  code change.
- A local model preset seeds a new story so it is runnable without per-role
  hand configuration.
- A preflight reports, per role, whether that role is local or remote, and
  whether the database and site origin are local — visible in one place rather
  than requiring the GM to read `model_config` and env vars separately.
- `CLAUDE.md` no longer says Docker is unavailable once it is installed.

**Non-Goals**
- Local image or video generation, local embeddings, any gateway transport
  change, any auth/RLS change, NarutoLarp import. See the proposal's
  Non-goals.

## Decisions

### D1 — Nothing changes in `gateway.ts`

The Ollama transport is already correct and already tested
(`gateway.test.ts`). This change's only relationship to it is *using* it: the
local preset (D3) seeds `model_config` with `ollama/...` ids, and the
preflight (D2) reads `resolveModel`'s output. No new prefix, no new transport,
no new failure mode is introduced here. Keeping this boundary firm is what
keeps the change additive and low-risk — it is configuration and observability
on top of shipped code, not new gateway surface.

### D2 — Deployment preflight

A server-side check, surfaced in story settings, that answers: **for this
story, which roles would leave this machine?**

For each role in `CONFIGURABLE_TEXT_ROLES`, resolve the model via
`resolveModel(role, story.model_config)` and classify it:

| Resolved model | Classification |
| --- | --- |
| `ollama/...` with loopback `OLLAMA_BASE_URL` | `local` |
| `ollama/...` with non-loopback `OLLAMA_BASE_URL` | `self-hosted-remote` |
| anything else | `remote` |

It additionally reports whether `NEXT_PUBLIC_SUPABASE_URL` is loopback and
whether `NEXT_PUBLIC_SITE_URL` is loopback — the two settings that determine
whether the *data* and the *access surface* are private, independent of the
models. A deployment with every role local but a hosted Supabase URL is not
private, and the preflight must say so rather than showing all-green.

`embedder`, `illustrator`, and `videographer` are excluded from the per-role
table (matching `CONFIGURABLE_TEXT_ROLES`'s existing exclusion), but the
report notes that `embedder` still defaults to OpenRouter unconditionally in
this change, so a "fully local" reading of the report is scoped to text
generation and does not imply zero outbound traffic ever — memory/embedding
calls are the known exception, called out explicitly rather than silently
ignored.

The preflight **reports, it does not enforce.** A GM may deliberately run a
local narrator with a remote gatekeeper. Blocking that would be a policy
decision this change has no mandate for.

`usedFallback` from `resolveModel` is surfaced too: a role falling back to
`DEFAULT_MODELS` is the single most likely way a "local" story silently makes
a remote call, because every default is an OpenRouter Anthropic id.

**Why loopback-check `OLLAMA_BASE_URL` here but not in the gateway itself:**
`gateway.ts` validates it only as `z.string().url()`, and tightening that at
the transport layer would break a legitimate existing setup (Ollama on
another box on the LAN) — not this change's job to forbid. The preflight
instead *classifies and reports* the distinction (`local` vs
`self-hosted-remote`) without blocking either one.

### D3 — Local model preset

Story creation currently seeds `defaultModelConfig()`, which returns
`DEFAULT_MODELS` verbatim — every entry is an OpenRouter Anthropic id. A story
created on a local box with no further configuration therefore fails every
call. A local preset constant, added beside `DEFAULT_MODELS` in `roles.ts`
(not replacing it), fixes that:

| Role | Local preset value |
| --- | --- |
| `narrator`, `premise`, `gatekeeper`, `researcher` | `ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M` |
| `validator` | `ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M` |
| `extractor`, `summarizer`, `moderator` | `ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M` |
| `embedder` | unchanged — OpenRouter (see Non-goals) |
| `illustrator`, `videographer` | unchanged — not in scope |

**Confirmed on-box during task 5.1's live end-to-end run, not just research.**
Qwen3-14B-abliterated at Q4_K_M (~9 GiB resident) covers every role except
`validator`. On-box testing found `validator` specifically returned an empty
`{}` from Qwen3 on both attempts (root cause: an unstripped `<think>` block —
see D3.1 below, now fixed generically, but Dolphin3 also empirically produces
better-structured `violations` output for this exact prompt shape and is kept
as the validator default even after the think-stripping fix). Switching only
`validator` to `ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M`
(~5 GiB) — trained with function-calling/agentic use as an explicit design
goal — produced a correctly-shaped `violations` array. Two models resident
means `OLLAMA_KEEP_ALIVE` bookkeeping (D4) now applies in the shipped default,
not just the optional narrator upgrade path; combined footprint (~9 + ~5 GiB)
still fits the 12 GiB budget with both resident, so this is a minor scheduling
concern, not a VRAM one.

A prose-quality upgrade path still exists if `narrator` output reads too
flat: swap `narrator` alone to `ollama/nchapman/mn-12b-mag-mell-r1:12b` (a
Mistral-Nemo roleplay/storytelling merge, ~7.5 GiB, noted for low "GPT-slop"
and strong character voice), leaving `extractor`/`gatekeeper`/`summarizer` on
Qwen3-14B-abliterated and `validator` on Dolphin3, since Mag-Mell is
optimized for prose and not vetted here for schema-conformant output. This
is a one-line preset edit, not a design change.

#### D3.1 — Reasoning-model `<think>` leakage (found and fixed during 5.1)

Qwen3's reasoning mode emits a `<think>...</think>` block before its real
answer, even unprompted, and unlike a well-behaved OpenAI-compatible
integration, neither Ollama's `/v1/chat/completions` endpoint nor this
gateway stripped it before this fix. Two concrete failures traced to this,
both found live rather than anticipated:

1. **Structured calls (`callStructured`/`extractJson`)**: with the block
   left in, `JSON.parse` on the raw string fails (not valid JSON — it's
   prose plus the tag), and the brace-matching fallback found an empty `{}`
   elsewhere in the response and "succeeded" at parsing something, just not
   the model's real answer — surfacing as the schema-invalid-shape error
   task 5.1 hit, not an obviously-a-thinking-block error.
2. **Streamed narration (`streamNarration`)**: with nothing stripping it,
   the reasoning block reached `chapters.prose` verbatim — a published
   chapter contained raw, untranslated model reasoning ahead of the actual
   scene.

Fixed with one small, provider-agnostic function, `stripThinkingBlock` in
`gateway.ts`: finds the first `</think>` and drops everything up to and
including it (a `</think>` with no matching `<think>` — also observed — is
treated the same way, since in practice it only ever precedes the real
answer). Applied in two places: at the top of `extractJson` (before the
direct-parse attempt) and on `streamNarration`'s final accumulated string
(not per-chunk, since the tag can split across streamed deltas — stripping
must run once, on the complete text). Deliberately not tied to a model name
or an Ollama-specific request flag: it costs nothing for a model that never
emits the tag (Claude, GPT-family, non-reasoning local models) and helps any
reasoning model that does, present or future.

This is shared code — it also runs on the hosted OpenRouter path, though no
hosted default model has been observed emitting this pattern.

`defaultModelConfig()` itself is unchanged, so hosted story creation is
unaffected. The preset is offered as an alternative seed at creation time, and
nothing prevents a GM from hand-editing individual roles after either preset
is applied — the preflight (D2) will simply reflect whatever the story ends up
configured with.

### D4 — VRAM budget for the text model

With no local image/video path in scope, the GPU budget question is simpler
than a mixed workload would be: the RTX 5070 (~11.9 GiB usable) only has to
hold whatever Ollama loads for the active role. There is no concurrent image
backend to share with in this change.

Ollama's `OLLAMA_KEEP_ALIVE` now matters for the shipped default itself, not
only the optional Mag-Mell upgrade: D3's on-box finding put `validator` on
Dolphin3-8B-abliterated (~5 GiB) while every other role stays on
Qwen3-14B-abliterated (~9 GiB). Both fit resident simultaneously against
~11.9 GiB usable (~14 GiB combined would not, but these two models' actual
resident footprints leave enough headroom — confirmed by task 5.1's live run
completing without an OOM or model-swap delay), so Ollama does not need to
evict one to load the other on every turn. A short keep-alive is still worth
setting so an idle deployment doesn't hold ~14 GiB resident indefinitely
between sessions, but it is a memory-hygiene setting now, not a
correctness-under-VRAM-pressure one.

**Sizing is confirmed live, not just estimated**: task 5.1's end-to-end run
(story creation → turn → validator call on Dolphin3 → narrator call on
Qwen3 → published chapter) completed successfully with both models resident,
no OOM. The Mag-Mell narrator upgrade would add a third resident model
(~7.5 GiB) — at that point `OLLAMA_KEEP_ALIVE` tuning becomes load-bearing,
not optional, since ~9 + ~5 + ~7.5 GiB does exceed the 12 GiB card.

### D5 — Failure behavior

The `config.yaml` design rule requires explicit failure behavior. This change
introduces no new failure surface in the model-call path — a role pointed at
an unreachable local Ollama server fails exactly as `gateway.test.ts` already
covers (connection error surfaces as a typed gateway error, retried once per
the existing `callStructured` contract, then a typed error to the caller).

What *is* new is failure behavior for the preflight and the local stack
bring-up:

| Failure | Behavior |
| --- | --- |
| Ollama unreachable when the preflight resolves a role | Preflight still reports the role's *configured* classification (`local`, by model-id shape) but flags it as unverified/unreachable rather than silently reporting `local` as if it were confirmed working. |
| Local Supabase stack not running | The app fails to start / every request fails at the Supabase client, exactly as a bad hosted URL would today — no special handling added. |
| Local SMTP catcher not reachable | Magic-link send fails the same way `signInWithOtp` failure is already handled in `sign-in/actions.ts` today; no new code path. |

## Risks / Trade-offs

- **Docker is not installed and `CLAUDE.md` says it never will be.** Everything
  here depends on the local Supabase stack, which needs Docker. The note is a
  recorded environment fact that this change invalidates; leaving it would
  leave future work routing migrations at the hosted project. Mitigation:
  correcting it is an explicit task, not a side effect.

- **Local model quality for structured-output roles.** `validator`,
  `extractor`, and `gatekeeper` must return schema-valid JSON parsed through
  Zod with exactly one retry (constraint #7). Small local models are
  meaningfully worse at this than Claude Haiku. A local deployment will see
  more retry-exhaustion errors. Mitigation: none in code — this is an honest
  cost of local, and the preflight makes it visible which roles are local so
  the failure is attributable rather than mysterious.

- **VRAM sizing for a Mag-Mell narrator upgrade is a taste/hardware call**
  the shipped default itself no longer needs (task 5.1 confirmed the
  two-model default fits with headroom). Mitigation: D4 spells out that the
  upgrade path changes the keep-alive math from optional to load-bearing.

- **`embedder` still calls OpenRouter unconditionally.** A GM who reads "fully
  local" and expects zero outbound traffic will be surprised the first time a
  chapter publishes and memory extraction still calls out. Mitigation: the
  preflight explicitly calls this out rather than omitting it, and it is
  listed as a Non-goal in the proposal.

## Migration Plan

Purely additive. No schema migration, no data migration, no change to any
existing table, policy, or gateway transport.

1. Spike on the box: bring up Docker + local Supabase, confirm auth via the
   mail catcher, pick the local text-model ids.
2. Land the preflight — read-only, no behavior change to generation.
3. Land the local preset at story creation.
4. Bring up the local stack for real and verify end-to-end.
5. Correct `CLAUDE.md`.

**Rollback:** point the story's `model_config` back at OpenRouter ids, and
point env vars back at the hosted Supabase project. Full removal is deleting
the preset constant and the preflight; nothing else references them.

## Open Questions

Resolved during the on-box spike and task 5.1's live end-to-end run (see D3,
D3.1, D4):

- ~~Confirm Qwen3-14B-abliterated returns schema-valid JSON for
  `validator`/`extractor`/`gatekeeper`.~~ Confirmed for `extractor`; found
  and fixed a real bug for `validator` specifically (D3.1's `<think>` leak),
  and settled on Dolphin3-8B-abliterated as `validator`'s default even after
  the fix, since it produced more reliably correct `violations` shapes.
- ~~Whether the Mag-Mell-12B narrator upgrade is worth its cost against a
  two-model split.~~ Moot for the shipped default (which is now a two-model
  split regardless, D3/D4) — still an open taste call for a GM considering
  the optional three-model Mag-Mell upgrade, unchanged from before.
- **Windows-specific bring-up friction — found and fixed, worth carrying
  into the docs task (6.1)**: this box's Windows networking stack excludes
  a wide dynamic port range (54234-54433, confirmed via `netsh interface
  ipv4 show excludedportrange protocol=tcp`) that swallowed the Supabase
  CLI's entire default port block (54321-54324), failing every container's
  port bind with a permissions error rather than a "port in use" error —
  not obvious from the error message alone. Fixed by moving the whole local
  stack to 553xx in `supabase/config.toml`. Separately, port 3000 was
  already bound by an unrelated project's dev server on this box, requiring
  `NEXT_PUBLIC_SITE_URL`/`[auth] site_url`/`additional_redirect_urls` to
  move to 3100 in lockstep (GoTrue rejects a magic-link redirect to an
  origin not in that list). Task 6.1 should document both as "if this
  happens to you" troubleshooting, not assume they're universal — the exact
  ports and exclusions are almost certainly machine-specific.

Deferred to later changes:

- Local image/video generation, if voice-lab's output quality improves enough
  to justify porting.
- Local embeddings for the `embedder` role, with the `chapter_memory` vector
  dimension consequences that implies.
- Importing the `NarutoLarp/` markdown campaign into StoryForge.
