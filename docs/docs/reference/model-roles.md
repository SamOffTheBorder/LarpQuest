---
sidebar_position: 1
title: Model Roles
---

# Model Roles

:::danger Never use one model for everything
Roles have genuinely different requirements. Using the expensive creative model for validation wastes money on a narrow structured task; using the cheap model for narration produces prose users will not tolerate.
:::

Models are assigned by role and configurable per-universe and per-story. Text calls can use OpenRouter, Ollama, or the local Claude subscription helper.

| Role | Requirements | Notes |
|---|---|---|
| **Researcher** | Web search, long context, strong synthesis | Runs once at universe creation. Expensive, worth it. |
| **Arc planner** | Structured output, one large JSON | Drafts / revises the story-trajectory arc plan on request. GM-only, low frequency; the local preset uses a local strict model. |
| **Beat checker** | Fast, cheap, classification | Runs after publication only when scheduled beats need checking. |
| **Premise** | Creative, structured output | Drafts a story premise before turn 1. Runs before any story exists, so it resolves through role defaults — the project preset the GM chose at intent time (hosted hybrid, or local Ollama). |
| **Narrator** | Creative, long output (4–8k tokens) | The prose model. Users will care most about this one. |
| **Validator** | Fast, cheap, structured output | Narrow task. Do not use the expensive model here. |
| **Extractor** | Structured output, reliable JSON | Emits state diffs. Schema-constrained. |
| **Summarizer** | Mid-tier, cheap | Runs on every chapter. |
| **Gatekeeper** | Reasoning-capable | Evaluates proposed new capabilities. Quality matters. |
| **Embedder** | Embedding model | Retrieval. |
| **Moderator** | Fast, cheap, classification | Runs once per turn lock, on the critical path to generation. |
| **Character designer** | Structured output | Creates character sheets on request. |
| **World builder** | Structured output | Proposes world schema edits on request. |
| **Illustrator** | Image generation | Renders images; the summarizer writes the image prompt text. See [Media Generation](/architecture/media-generation). |
| **Videographer** | Video generation | Parked; see [Media Generation](/architecture/media-generation). |

## Cost profile

The roles differ enormously in how often they run:

- **Researcher** runs once per universe. Cost is amortized across an entire campaign.
- **Premise** runs a handful of times at story creation — once per generate or re-roll — and never again.
- **Narrator** runs once per draft, generally with a large output; actual costs have not been compared in a bake-off.
- **Summarizer** and **Embedder** run once per chapter on small inputs.
- **Validator** runs once per nonempty public or private rule batch per draft; a blocking verdict can cause another draft and validation pass.
- **Gatekeeper** runs only for actions needing a new ruling. Saved and suppressed actions cost no calls. By default each unruled action has its own call; the optional advanced Gatekeeper batch switch combines two or more into groups of at most eight. A single action retains its per-action call. Submitted structured attempts use the `gatekeeper` usage role, subject to recorder failures.
- **Arc planner** runs when a GM presses "Draft with AI" / "Edit with AI", plus in the background at premise approval. Its model depends on configuration.
- **Beat checker** runs at most once per published chapter, and not at all for a story with no scheduled beats. One cheap classification call.


For new, unruled actions with successful first attempts (excluding moderation and all other roles):

| Actions | Default / switch off | Batch switch on |
|---|---|---|
| 1 | 1 | 1 (per-action) |
| 2 | 2 | 1 |
| 4 | 4 | 1 |
| 9 | 9 | 2 |

Reusing saved rulings adds no Gatekeeper calls. Invalid batch output can add one retry, followed by per-action fallback calls if both attempts fail. Structured calls record reported usage for submitted attempts, subject to recorder failures and missing costs. Transport/authentication/timeout/budget failures do not trigger that fallback. Fallback is not pinned across turn retries, so each retried batch may spend up to two batch attempts again before per-action fallback. This switch changes no model default or other role's calls.

The optional `passes.canon` key (`separate` or `combined`, absent meaning `separate`) controls compression when a config is passed to universe creation. On successful first attempts, supplied public canon costs two summarizer calls in `separate` mode or one in `combined`; public plus private canon costs four or two, respectively. Later version publication does not pass a config and always uses separate compression: two calls for public canon, four for public plus private. An omitted bible costs zero. Public and private canon are never sent in the same call. If a combined output is invalid twice, two combined attempts followed by two separate calls make four requests for that audience when fallback succeeds on its first attempts. Transport, authentication and budget errors abort publication with no fallback. Stored shapes are the same in both modes, and the key has no control in the settings UI yet. The `passes` keys are independent, so a config may carry any of them alone.

## Configuration

Claude subscription text models use `claude-code/<model>[@<effort>]`, for example `claude-code/opus@high`; omit the effort suffix to use the program's default. The offered models are `fable`, `opus`, `sonnet`, and `haiku`. Effort levels are `low`, `medium`, `high`, `xhigh`, and `max`. Full model IDs are also accepted if they meet the model-string grammar. This choice is unavailable for embeddings, images, and video.

Model strings are stored in `stories.model_config`. Five tiers group the roles: writer (narrator), judge (moderator, gatekeeper, validator, beat checker), bookkeeper (extractor, summarizer), author (premise, character designer, world builder, arc planner, researcher), and artist (illustrator). Embedder and videographer are outside the tiers. An explicit role override wins over its tier, which wins over the default for `defaults_version`. The only supported version is `legacy`; an absent version also uses legacy defaults. No defaults changed in this work. Presets seed explicit role settings: hosted defaults, local Ollama, all-free OpenRouter, and the dynamically selected fast-free profile. Presets are configuration choices, not new default versions.

The independent pass switches are `passes.gatekeeper` (`per_action` by default or `batch`), `passes.canon` (`separate` by default or `combined`), and `passes.validator` (`standard` by default or `compact`).

Compact validation asks for one answer per unique rule ID, using closed IDs and a reason code. The rule engine still decides severity and suppression. Capability IDs come from the story?s entity schema; a standalone story without a schema has none. This contract does not change validator call counts. Whether it helps a cheap model or providers accept it for stories with hundreds of entities remains a bake-off question.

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

Applying a profile or resetting defaults replaces model settings, including embedder and videographer overrides, but preserves all three pass switches. To revert Gatekeeper batching, select Off (`per_action`) in Advanced; to revert compact validation, select Standard there. To revert canon compression, set `passes.canon` to `separate` or remove the key from the configuration. Canon has no settings UI control. Resetting models does not reset these switches.

The **story-creation screen** offers the same tiers and advanced overrides (see [Story Creation](/architecture/story-creation#models-are-configured-here-too)). Tier choices sit above the selected base preset, and explicit roles sit above tiers for blank and premise-based stories. Guided creation does not carry tier choices yet: guided research uses its local/hosted preset, and the GM can set story tiers after creation.

After a story is saved, clearing a tier makes its roles fall back to their legacy defaults when no explicit role override remains; the original creation preset is not restored.

## Experimental judge model

The optional `typesafe/jev-router` is experimental and limited to the judge tier and its role overrides. Its identity as the intended System One model, structured-output reliability, content policy, rate limits, and routed price are unresolved; direct vendor pricing does not establish the router price. If the provider omits a cost, recorded spending and caps may undercount it. Availability has not been verified.

The restriction is enforced when a call resolves its model, using trimmed, case-insensitive matching after removing one colon suffix; local `ollama/` and extra provider prefixes remain distinct IDs.

Saving settings drops a disallowed hidden role override. Deployment preflight previews the refusal before a provider call, with the message `Experimental model is not allowed for role <role>.`.

Before it could become a default, evidence must confirm identity, policy and usable limits, 100% eventual schema passes, at least 95% known-answer agreement, no missed mandatory moderation blocks or dice binding or secret violations, and competitive latency and cost across three repeats. An eligible non-router fallback is also required. The owner decides whether to promote it after reviewing the evidence.

## Routing rules

1. **No call site hardcodes a model string.** Every call declares its role; the gateway resolves the model.
2. **Every structured output is parsed through a Zod schema** before it reaches the database.
3. **A schema validation failure retries once** with the error appended to the prompt, then raises a typed error. A model that fails a schema twice usually fails it persistently.
4. **Every submitted model attempt records usage**, subject to best-effort recording and missing provider costs; see [Spend caps](/architecture/spend-caps) for the limits.

## Media routing

Image rendering uses `media-gateway.ts` and the illustrator role. Video generation is parked; its role and configuration are retained. See [Media Generation](/architecture/media-generation).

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

The key source is recorded on the call. Story-less calls (universe research, canon-bible compression) use the platform key for remote calls. Reported costs can appear in `usage_log` regardless of which key was used, subject to the recording limits described in [Spend caps](/architecture/spend-caps); the key determines which account is billed.
