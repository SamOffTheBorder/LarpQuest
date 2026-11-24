# Done note: model and role research (2026-11-22)

Read-only job. No project source edited, no paid calls, nothing sent outward but generic web searches. Model facts come from the OpenRouter model list snapshot (`or-models.json`, 476 models, USD per token converted to per 1M) and the web sources named inline. Cost per chapter = 30k in + 5k out. Items marked **UNVERIFIED** are not confirmed by a source.

## 1. Role call map

15 roles in `apps/web/src/lib/ai/roles.ts` (`MODEL_ROLES`; defaults at lines 81-119, fast preset 156-181, local preset 214-235). Resolution is `resolveModel(role, config)` with fallback to `DEFAULT_MODELS`. Structured calls go through `callStructured` (Zod, 2 attempts, 8000 max tokens). Narration goes through `streamNarration` (`gateway.ts:797`, 8000 max tokens). Context assembly budget is 24k tokens (`lib/engine/context.ts:136`), so narrator input is up to about 24k plus prompt, output typically 4-8k.

Default models: narrator, premise, character_designer, world_builder, gatekeeper = `anthropic/claude-sonnet-4.5`; researcher = `anthropic/claude-opus-4.1`; arc_planner, beat_checker, validator, extractor, summarizer, moderator = `anthropic/claude-haiku-4.5`; embedder = `openai/text-embedding-3-small`; illustrator = `google/gemini-2.5-flash-image`; videographer = `kling-v2.1` (direct provider, placeholder). Fast preset: narrator/premise/character_designer/world_builder = `openrouter/free`; validator/gatekeeper/moderator/researcher = local dolphin3-abliterated 8B; extractor/summarizer = local qwen3-abliterated 14B; arc_planner/beat_checker stay Haiku 4.5. Local preset: text roles qwen3 14B or dolphin3 8B; embedder, illustrator, videographer absent (no local value).

| Role | Call site | Runs | Output | Default model |
|---|---|---|---|---|
| narrator | `lib/engine/turns.ts:772`, `baseline.ts:118`, `chapter-revision.ts:180` | Critical path, once per turn; re-called on validation block (max 2 retries) | Streamed prose | sonnet-4.5 |
| moderator | `lib/moderation/moderate.ts:104` (from `turns.ts:671`) | At turn lock; fail-open | Structured JSON, small | haiku-4.5 |
| gatekeeper | `lib/engine/gatekeeper.ts:161` (from `turns.ts:1178`, `:758`) | Before narration, only if player proposals exist | Structured | sonnet-4.5 |
| validator | `lib/ai/validator-call.ts:119` (`turns.ts:832`) | After narration, before `publish_chapter` | Structured, chapter in + canon | haiku-4.5 |
| extractor | `lib/engine/extraction-worker.ts:139` | Post-publish queue | Structured diffs, chapter in | haiku-4.5 |
| summarizer | `lib/memory/generate.ts:69`, `arc-compaction.ts:80`, `lib/engine/universes.ts:149,160` | Post-publish memory worker; universe at setup | Structured, small out | haiku-4.5 |
| embedder | `gateway.ts:662/681/693`; callers `generate.ts:91`, `arc-compaction.ts:99`, `retrieval.ts:46` | Post-publish, and per turn at retrieval | Vector (1536) | text-embedding-3-small |
| beat_checker | `lib/engine/beat-check.ts:177` (`turns.ts:896`) | Post-publish; no-op without pending beats | Structured | haiku-4.5 |
| illustrator | prompts `lib/engine/image-prompts.ts:214`; render `media-gateway.ts:126` (from `chapter-illustration.ts:210`) | Post-publish queue; opt-in per story | Structured, then image | gemini-2.5-flash-image |
| videographer | `media-gateway.ts:230-279` | Opt-in, Inngest, off by default | Video | kling-v2.1 |
| researcher | `lib/research/pipeline.ts:44` (8 stages), `lib/engine/world-advisor.ts:187` | Setup, GM click | Structured, large | opus-4.1 |
| arc_planner | `lib/engine/world-authoring.ts:545` (also via `premise.ts`) | GM click, premise approval | One large JSON | haiku-4.5 |
| premise | `lib/engine/premise.ts:177` | Setup, before story exists | Structured | sonnet-4.5 |
| character_designer | `app/stories/[storyId]/entities/actions.ts:69` | Player/GM click; accepts reference image URLs | Structured | sonnet-4.5 |
| world_builder | `lib/ai/schema-editor-call.ts:121`, `world-pitch-call.ts:76` | GM click | Structured | sonnet-4.5 |

Notes: `premise`, `embedder`, `illustrator`, `videographer` are not in `CONFIGURABLE_TEXT_ROLES`. `roles.ts:64` still says only narrator and extractor run in Phase 1, which is stale. `turn-loop.md` line 90 says no validator exists, but code runs one at `turns.ts:832`.

**Same-input sequential roles.** (a) Four separate post-publish calls over the same chapter prose: extractor, summarizer, illustrator prompt-writer, beat_checker. (b) Pre-publish chain per turn: moderator, then gatekeeper (conditional), narrator, validator. (c) `universes.ts:149` and `:160` are two parallel summarizer calls over the same canon bible.

**Roles with no call site:** none found. Videographer is only reachable when video is enabled and `VIDEO_PROVIDER_API_KEY` exists.

**Roles differing mainly in name/tier:** premise, character_designer, world_builder (Sonnet, structured authoring); arc_planner, beat_checker, validator, extractor, summarizer, moderator (Haiku, small structured).

## 2. Merge and removal candidates (evidence only)

| Candidate | Evidence | Constraint to respect |
|---|---|---|
| Split `illustrator` into prompt-writer (text) and renderer (image) | `image-prompts.ts:214` runs a text/JSON call under `illustrator`, which resolves to an image-output model. One setting controls two unlike jobs. | Zod parse + retry; usage_log per call |
| Fold illustrator prompt-writing into the summarizer or extractor call | Same chapter input, runs after the same publish | Extraction must not block publication; bigger schema means more Zod retries, and a failure would delay summary/memory |
| Merge beat_checker into extractor | Same input, post-publish, queue-based | Same; beat_checker is a no-op without beats, so merging adds cost to every extraction |
| Merge premise / character_designer / world_builder | Same Sonnet default, same structured-authoring shape | Different schemas; only the role/model setting would merge, call sites stay |
| Merge arc_planner into premise or world_builder | Called from `premise.ts`, same authoring tier | None found |
| Merge moderator and validator | Both Haiku small structured | Moderator runs at lock on player input, validator on narrator output; different inputs, so a merge would not share a call |
| Collapse the two universe summarizer calls | Same input, parallel | Output schemas unknown, not inspected |
| Videographer | Off by default, placeholder model, no OpenRouter route | Not removable without owner decision |

## 3. Jev

- **Id in the list:** only `typesafe/jev-router`. `~typesafe/jev-latest` is not an id in the list, and `openrouter.ai/~typesafe/jev-latest` returned 404. Alias unverified.
- **Listing:** context 1,000,000; max completion 128,000; prompt and completion price `-1` (variable, no price of its own; bills the routed model). Inputs: text, image, audio, file, video. Output: text only. Supported parameters include `structured_outputs`, `response_format`, `tools`, `tool_choice`, `reasoning`, `reasoning_effort`, `verbosity`, `seed`, `temperature`. Description: picks the model and reasoning effort per request. OpenRouter's page says not available for EU in-region routing.
- **Web reports (vendor-heavy):** TypeSafe AI launched Jev 2026-09-15 (seed $40M, DCVC). It is described as a "System One" decision model that returns typed values with calibrated probabilities (Choice, Score and similar primitives, up to 255 choices) rather than writing prose. Direct pricing reported as $0.042 per 1M input, output free, with the reporter noting this may be subsidized; latency 70-500 ms; "20-200x faster, 40-400x cheaper" claims are vendor claims. Sources: https://emergent.sh/news/what-is-jev, https://www.testingcatalog.com/icymtypesafe-ai-launches-jev-for-structured-ai-decisions.md, https://www.theregister.com/a/5296711.
- **Fit (evidence, not decision):** suits classify, score, route, choose jobs: moderator verdict, gatekeeper verdict, beat_checker (did beat X happen), possibly validator flags if the schema reduces to Choice/Score. Cannot do narration, extraction diffs, or authoring.
- **UNVERIFIED:** whether the OpenRouter router id is the System One model or an LLM router; live provider, throughput, uptime (endpoints API returned empty); rate limits; content policy for violent or mature fiction; effective price through OpenRouter; whether `response_format` json_schema is honored in the way `callStructured` expects.

## 4. Candidates by job

Prices per 1M tokens in/out from the list. "Chapter" = cost at 30k in / 5k out.

### 4.1 Narration (streamed prose)

| Tier | Id | Price | Chapter | Notes |
|---|---|---|---|---|
| Premium | `anthropic/claude-opus-5.5` | 4 / 20 | $0.22 | Quality unverified for Nov 2026 |
| Premium | `google/gemini-4-neon` | 3 / 15 | $0.165 | |
| Premium | `anthropic/claude-sonnet-5.5` | 2 / 10 | $0.11 | 1M context; same family as current default |
| Mid | `x-ai/grok-4.7` | 2 / 6 | $0.09 | Policy for mature fiction unverified |
| Mid | `openai/gpt-6.1-terra` | 1 / 5 | $0.055 | |
| Mid | `deepseek/deepseek-v4-pro-0813` | 1.32 / 3.96 | $0.059 | |
| Mid | `google/gemini-3.8-flash` | 0.825 / 4.125 | $0.045 | |
| Mid | `mistralai/mistral-large-4-0` | 0.7 / 2.1 | $0.032 | |
| Cheap | `z-ai/glm-5.3` | 0.07 / 1.4 | $0.009 | |
| Cheap | `deepseek/deepseek-v4.1-flash` | 0.05 / 0.199 | $0.0025 | |
| Fiction-tuned | `aion-labs/aion-2.0` | 0.8 / 1.6 | $0.032 | Described as roleplay/storytelling tuned, strong at tension |
| Fiction-tuned | `aion-labs/aion-3.5` | 3 / 6 | $0.12 | No structured outputs |
| Fiction-tuned | `thedrummer/cydonia-24b-v4.1` | 0.3 / 0.5 | $0.0115 | Described as uncensored creative writing |

No creative-writing ranking (EQ-Bench, OpenRouter category rankings) was retrieved, so **quality ordering is UNVERIFIED** and these tiers are by price only. Content policy for violent or mature fiction is **UNVERIFIED** for all except the tuned models' own descriptions (uncensored claims).

### 4.2 Cheap, fast structured JSON

All support `structured_outputs` unless noted.

| Id | Price | Notes |
|---|---|---|
| `anthropic/claude-haiku-5.5` | 0.1 / 0.5 | Same family as current Haiku default; chapter-sized call about $0.0055 |
| `openai/gpt-6-luna` | 0.1 / 0.5 | |
| `deepseek/deepseek-v4.1-flash` | 0.05 / 0.199 | |
| `nvidia/nemotron-3.5-lightning` | 0.07 / 0.2 | |
| `inference-net/schematron-v2-turbo` | 0.03 / 0.15 | Extraction-oriented per its listing |
| `z-ai/glm-5.3-flash` | 0.15 / 0.5 | |
| Free: `inclusionai/ling-3.2-flash:free`, `baidu/ernie-5.5-flash-preview:free`, `particle-ai/particle-1:free` | 0 / 0 | Reliability and data-logging terms UNVERIFIED |

Speed and Zod-pass reliability were **not measured or sourced**.

### 4.3 Heavier authoring (researcher, premise, world_builder, arc_planner, gatekeeper)

`anthropic/claude-opus-5.5` (4/20), `anthropic/claude-sonnet-5.5` (2/10), `openai/gpt-6.2-sol` (2/10), `google/gemini-4-neon` (3/15), `moonshotai/kimi-k3.1-pro` (0.24/8.402, chapter-sized about $0.049), `z-ai/glm-5.3` (0.07/1.4). Ranking evidence not retrieved.

### 4.4 Image generation

Access route for all: OpenRouter `/chat/completions` with `modalities: ['image','text']`, as `media-gateway.ts:95-170` already does. All below accept image input. `media-gateway.ts` currently sends only text, so none of them gets reference images today.

| Id | image_output per 1M | Per-image cost | Notes |
|---|---|---|---|
| `google/gemini-2.5-flash-image` (current) | 30 | about $0.039 (1,290 tokens x $30/M; Google Vertex docs) | Max 3 reference images per prompt per Google docs; retiring 2027-03-15 per one aggregator, UNVERIFIED |
| `google/gemini-3.1-flash-lite-image` | 30 | about $0.034 for 1K output (Google pricing page, via search) | Input images reported as 1120 tokens by one source and 560 by another |
| `google/gemini-3.1-flash-image` | 60 | UNVERIFIED | |
| `google/gemini-nano-banana-2.1` | 30 | UNVERIFIED | Newest, created 2026-10 |
| `google/gemini-3-pro-image` | 120 | UNVERIFIED (one forum report: about 2,000 output tokens vs 1,120 documented for 1K) | |
| `openai/gpt-5.4-image-2` | 30 | UNVERIFIED | |
| `openai/gpt-5-image-mini` | 8 | UNVERIFIED | |

Resolution options, per-image tokens for newer models, character-consistency quality, and fantasy-violence policy are **UNVERIFIED**. Character consistency would depend on passing reference images, which is a code change outside this job. Higgsfield (a tool available in this environment) was not evaluated.

### 4.5 Embeddings

The OpenRouter list file has no embedding models (no `embed` ids, no embeddings modality), and `openai/text-embedding-3-small` is not in it, so the embeddings catalog could not be queried from the file. Web: OpenRouter lists `openai/text-embedding-3-small` at $0.02/M, batch variant $0.01/M, 8,192 input limit (https://openrouter.ai/openai/text-embedding-3-small). A third-party calculator lists bge-en-icl, bge-multilingual-gemma2, e5-mistral-7b-instruct and Qwen3-Embedding-8B at about $0.01/M (aggregator, unconfirmed). OpenRouter's article https://openrouter.ai/blog/insights/best-embedding-models-2026/ exists but its list was not retrieved. Constraint: columns are `vector(1536)` (migrations `20260819000001`, `20260819000006`), so any replacement must output 1536 dims or support truncation, or a migration and re-embed of all chapters is needed. Native dimensions of the alternatives are **UNVERIFIED**.

## 5. Open questions and unverified items

1. Is `typesafe/jev-router` the System One model or a router over LLMs, and does `~typesafe/jev-latest` exist?
2. Jev schema fit: can moderator, gatekeeper and beat_checker outputs be expressed as Choice/Score? Rate limits and content policy unknown.
3. No quality evidence for narration models (creative-writing rankings, mature or violent fiction policy).
4. No measured speed or Zod-pass rate for the cheap JSON models.
5. Per-image cost for newer Gemini/GPT image models, resolution options, reference-image limits and consistency quality.
6. Embedding alternatives and their native dimensions; whether embeddings are routable through OpenRouter for non-OpenAI models.
7. The code does not send reference images in `generateImage`; `roles.ts` placeholder comments for illustrator/videographer (lines 72-79) say a live-availability check is pending.
8. Stale docs: `turn-loop.md` line 90 and `roles.ts:64`.
