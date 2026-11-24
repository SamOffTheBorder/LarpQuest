---
sidebar_position: 1
title: Model Roles
---

# Model Roles

:::danger Never use one model for everything
Roles have genuinely different requirements. Using the expensive creative model for validation wastes money on a narrow structured task; using the cheap model for narration produces prose users will not tolerate.
:::

Models are assigned by role, configurable per-universe and per-story, routed through OpenRouter — with one exception, noted below.

| Role | Requirements | Notes |
|---|---|---|
| **Researcher** | Web search, long context, strong synthesis | Runs once at universe creation. Expensive, worth it. |
| **Arc planner** | Structured output, one large JSON | Drafts / revises the story-trajectory arc plan on request. GM-only, low frequency. Hosted by default even in the local preset — the 8B local strict model was timing out on a full plan. |
| **Beat checker** | Fast, cheap, classification | Runs once after each chapter publishes, off the critical path, only when the story has pending scheduled beats. Judges whether any beat's narrative trigger the chapter satisfies. Hosted by default (like Arc planner). |
| **Premise** | Creative, structured output | Drafts a story premise before turn 1. Runs before any story exists, so it resolves through role defaults — the project preset the GM chose at intent time (hosted hybrid, or local Ollama). |
| **Narrator** | Creative, long output (4–8k tokens) | The prose model. Users will care most about this one. |
| **Validator** | Fast, cheap, structured output | Narrow task. Do not use the expensive model here. |
| **Extractor** | Structured output, reliable JSON | Emits state diffs. Schema-constrained. |
| **Summarizer** | Mid-tier, cheap | Runs on every chapter. |
| **Gatekeeper** | Reasoning-capable | Evaluates proposed new capabilities. Quality matters. |
| **Embedder** | Embedding model | Retrieval. |
| **Moderator** | Fast, cheap, classification | Runs once per turn lock, on the critical path to generation. |
| **Illustrator** | Image generation | Renders manga-panel images from chapter content. Phase 8. |
| **Videographer** | Video generation | Renders an anime-style clip per chapter. Phase 8, opt-in, off by default. Not routed through OpenRouter — see below. |

## Cost profile

The roles differ enormously in how often they run:

- **Researcher** runs once per universe. Cost is amortized across an entire campaign.
- **Premise** runs a handful of times at story creation — once per generate or re-roll — and never again.
- **Narrator** runs once per turn, with the largest output. This dominates the bill.
- **Summarizer** and **Embedder** run once per chapter on small inputs.
- **Validator** runs once per turn, plus once per retry.
- **Gatekeeper** runs only when a player proposes something new — rare, so a reasoning-capable model is affordable here.
- **Arc planner** runs only when a GM presses "Draft with AI" / "Edit with AI", plus once in the background at premise approval. Low frequency, capable hosted model.
- **Beat checker** runs at most once per published chapter, and not at all for a story with no scheduled beats. One cheap classification call.

## Configuration

Model strings are stored in `stories.model_config`. Five tiers group the roles: writer (narrator), judge (moderator, gatekeeper, validator, beat checker), bookkeeper (extractor, summarizer), author (premise, character designer, world builder, arc planner, researcher), and artist (illustrator). An explicit role override wins over its tier, which wins over the legacy default. Existing per-role settings retain their behavior.

```json
{
  "narrator": "...",
  "validator": "...",
  "extractor": "...",
  "summarizer": "...",
  "gatekeeper": "...",
  "embedder": "..."
}
```

A missing role and tier fall back to that role's legacy default and record the fallback. Unknown configuration keys are rejected. Known incompatible text/image tier choices are rejected; custom, local, and unlisted IDs have unverified modality.

The story owner or GM sets tiers in **Model settings**; individual role overrides remain under Advanced. Explicit overrides continue to win after a tier changes, and the form offers a scoped clear action. Text pickers offer the current free OpenRouter list, local Ollama models, and custom IDs. The artist picker accepts an image model ID. Embedder and parked videographer values remain outside the controls and are preserved when saving tier or role edits.

Applying a profile or resetting defaults replaces the entire saved configuration with the selected profile, including any embedder and videographer overrides.

The **story-creation screen** offers the same tiers and advanced overrides (see [Story Creation](/architecture/story-creation#models-are-configured-here-too)). Tier choices sit above the selected base preset, and explicit roles sit above tiers for blank and premise-based stories. Guided creation does not carry tier choices yet: guided research uses its local/hosted preset, and the GM can set story tiers after creation.

After a story is saved, clearing a tier makes its roles fall back to their legacy defaults when no explicit role override remains; the original creation preset is not restored.

## Routing rules

1. **No call site hardcodes a model string.** Every call declares its role; the gateway resolves the model.
2. **Every structured output is parsed through a Zod schema** before it reaches the database.
3. **A schema validation failure retries once** with the error appended to the prompt, then raises a typed error. A model that fails a schema twice usually fails it persistently.
4. **Every call writes a `usage_log` row** — including calls that fail after the provider has already billed tokens, so cost reporting is not understated by failures.

## The video-generation exception

**Illustrator** stays on the `gateway.ts` path where OpenRouter serves an image-output model. **Videographer** does not — no current-generation video model is available through OpenRouter, so it calls a direct provider API through a separate `media-gateway.ts`. This is the one role that doesn't route through OpenRouter's chat-completions contract, because image and video generation return binary/URL output rather than token-priced text, and video generation is asynchronous rather than a single request/response. The role-resolution and `usage_log` contract above still applies identically — only the transport differs, and it's isolated entirely inside `media-gateway.ts`. See [Phase 8](/phases/phase-8-polish) for why.

## Phase 1 scope

Only **narrator** and **extractor** are populated in Phase 1. The full role table exists as typed constants from the start, so later phases fill in entries rather than introducing the concept.

## API key handling

- Encrypted at rest with AES-256-GCM; master key in the environment, never in the database
- Decrypted server-side per request, never sent to the client
- Per-story and per-user spend caps with a hard stop
- Running cost shown in the UI at all times

The application refuses to start without the master key — preventing the failure mode where keys get written unencrypted because an environment variable was missing.

### Bringing your own OpenRouter key

A user saves their own OpenRouter key at **Settings → OpenRouter**. It is encrypted and stored as a single user-scoped row; only its last-4 fingerprint is ever shown again.

When a story generates, the gateway resolves which key to bill in this order:

1. The **GM** member's saved key
2. failing that, the story **owner**'s saved key
3. failing that, the platform `OPENROUTER_API_KEY`

The source is recorded on the call. Story-less calls (universe research, canon-bible compression) always use the platform key. Costs are still written to `usage_log` and shown in per-story spend views regardless of which key was used — OpenRouter reports the cost either way; this only changes which account the spend lands on.
