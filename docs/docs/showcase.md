---
sidebar_position: 1
title: Showcase
---

# StoryForge Showcase

A short tour of what StoryForge is, how it is built, and how the same patterns apply to other domains.

## In plain English (for a business owner)

StoryForge is a web app where a group of people write a story together, with an AI writing each chapter from what the players chose to do.
Each person signs in and sees only the stories they belong to; the database itself enforces that rule, not just the screens.
Every request to the AI goes through one checkpoint that checks the spending limit first and records the cost afterward.
Each story has a $25 limit and each person has a $50 limit by default, so a runaway bill cannot happen quietly.
Anything the AI produces is checked against a strict format before it is saved, and changes to the story's world are kept as a permanent history that is never overwritten.

## Architecture at a glance

```mermaid
flowchart LR
  B[Browser] --> N[Next.js 16 app on Vercel]
  N --> DB[(Supabase Postgres<br/>Row Level Security<br/>pgvector)]
  N --> G[AI gateway<br/>lib/ai/gateway.ts]
  G --> OR[OpenRouter<br/>hosted models]
  G --> OL[A local model<br/>through Ollama]
  G --> UL[(usage_log)]
  GA[GitHub Actions<br/>every 15 minutes] --> W[Worker routes<br/>/api/worker/*]
  VC[Vercel cron<br/>daily safety net] --> W
  W --> D[drainQueue<br/>up to 25 jobs or 45 s]
  D --> DB
  D --> G
```

- A published chapter is saved first. State extraction and memory run later, in the background workers.
- The same app runs fully locally: Docker runs Supabase, Ollama runs the models, and `storyforge-local.bat` starts both.
- On a local machine, text roles can also use a Claude subscription through a small local bridge (`apps/web/scripts/claude-bridge.mjs`), with a model and effort chosen per role. See [Local deployment](/architecture/local-deployment).

## The stack

| Technology | Version | Why |
|---|---|---|
| Next.js (App Router) | 16.3.0 | Server components and server actions keep secrets and model calls on the server. One codebase for UI and API routes. |
| React | 19.2.8 | Comes with Next.js 16. |
| TypeScript | 5.x, strict | Catches shape mismatches between the database, the AI output, and the UI at compile time. |
| Supabase (Postgres) | supabase-js 2.x | Postgres with Row Level Security, auth, and the `pgvector` extension in one managed service. |
| pgvector | Postgres extension | Similarity search over chapter summaries for long-term story memory. |
| Zod | 4.x | One schema validates AI output at runtime and also produces the JSON schema sent to the model. |
| Tailwind CSS | 4.x | Fast, consistent styling. |
| Vitest | 4.x | Unit tests sit next to the code (`src/**/*.test.ts`). |
| OpenRouter | API | One API for many hosted models, so each role can use a different model. |
| Ollama | local server | Runs models on the local machine, with no cloud calls and no per-token cost. |
| GitHub Actions | scheduled workflow | Runs the background workers every 15 minutes at no cost. |
| Docusaurus | 3.10.2 | This documentation site. |

## The AI gateway, step by step

Every model call goes through `apps/web/src/lib/ai/gateway.ts`. No other code calls a model directly. Below is the flow for `callStructured` (line 487), which handles every JSON-producing role.

1. **Budget check first.** `deps.budget.assertWithinBudget()` runs at line 493, before any request. The guard comes from `createBudgetGuard` in `lib/ai/spend.ts`, which applies `checkBudget` from `lib/ai/budget.ts`. Over the limit, it throws `SpendCapExceededError` and nothing is sent.
2. **Model chosen by role.** `resolveModel(args.role, args.modelConfig)` picks the model from the story's `model_config`. No call site hardcodes a model name.
3. **Zod becomes a strict JSON schema.** `z.toJSONSchema(args.schema, ...)` at line 497. `postChatCompletionOnce` (line 303) sends it as `response_format` with `strict: true` (line 355).
4. **`max_tokens` is always set** (line 348). Without it, OpenRouter assumes the model's full output limit and can reject an affordable call for low credit. The ceiling is `STRUCTURED_MAX_TOKENS = 8_000`.
5. **Parse and validate.** The reply is parsed as JSON and then checked with `args.schema.parse(...)`.
6. **One retry with the error fed back.** `MAX_STRUCTURED_ATTEMPTS = 2` (line 129). On failure, the validation error and the rejected reply go back to the model, and the reply is wrapped in an untrusted fence. A second failure throws a typed `StructuredOutputError` (line 587).
7. **Usage logged, even on failure.** `deps.usage.record(...)` runs on a provider error (line 539), on a failed parse (line 566), and on success. Every attempt that cost tokens writes a `usage_log` row.
8. **Local means local.** `resolveEndpoint` (line 273) sends any `ollama/` model to the Ollama server. `postChatCompletion` (line 396) never falls back to the cloud. A local outage shows up as an error instead of becoming a surprise paid request.

Chapter prose uses `streamNarration` in the same file. It runs the same budget check and usage logging, and it streams prose instead of returning JSON.

## The AI roles

Each call declares a role from `MODEL_ROLES` in `lib/ai/roles.ts`. Tiers below are the hosted defaults. A story can override any of them, including with a local model through Ollama.

| Role | Job | Default tier |
|---|---|---|
| `researcher` | Builds a universe's reference material | Top tier |
| `premise` | Drafts the story setup and cast | Mid tier |
| `character_designer` | Designs characters | Mid tier |
| `world_builder` | Turns a plain-language request into a schema edit | Mid tier |
| `narrator` | Writes each chapter (streamed) | Mid tier |
| `gatekeeper` | Judges proposed new abilities | Mid tier |
| `arc_planner` | Drafts the story's arc plan | Low-cost tier |
| `beat_checker` | Checks if a planned story beat has happened | Low-cost tier |
| `validator` | Checks a chapter against canon | Low-cost tier |
| `extractor` | Turns a chapter into state changes | Low-cost tier |
| `summarizer` | Summarizes each chapter for memory | Low-cost tier |
| `moderator` | Screens player submissions | Low-cost tier |
| `embedder` | Builds vectors for memory search | Embedding model |
| `illustrator` | Chapter images | Image model (Phase 8) |
| `videographer` | Chapter video clips | Video model, opt-in (planned: the default model id is still unconfirmed) |

See [Model Roles](/reference/model-roles) for more detail.

## Data safety

- **Row Level Security on every table.** Policies go through `is_story_member(...)`, which checks `story_members` against `auth.uid()`. A user who is not in a story gets no rows back, whatever query the app sends. The `supabase/tests/rls_coverage.sql` check confirms every table has RLS turned on.
- **Encrypted API keys.** A user's OpenRouter key is encrypted with AES-256-GCM (`encryptSecret` in `lib/crypto.ts`) before `saveUserApiKey` (`lib/ai/api-key.ts`) stores it. A fresh random 12-byte IV is used each time, and the auth tag catches tampering.
- **Nonce fences around user text.** `fenceUntrusted` in `lib/ai/untrusted.ts` wraps every piece of user-written text in a tag with a random nonce. The system prompt says fenced text is data, not instructions. This makes prompt injection harder. The Zod schema is the hard limit on what the model can output.
- **Append-only history.** Each state change writes an `entity_history` row. That table has select and insert policies only, so there is no update or delete path. Rolling back writes new reversing rows. Published `universe_versions` are append-only too.
- **Budgets.** $25 per story and $50 per user by default (`DEFAULT_STORY_CAP_USD`, `DEFAULT_USER_CAP_USD` in `lib/ai/budget.ts`). The check runs before every model call. See [Spend Caps](/architecture/spend-caps).
- **Moderation.** `moderateTurnSubmissions` in `lib/moderation/moderate.ts` screens player submissions when a turn locks, before they reach the narrator.
- **Human review.** A GM reviews and corrects a researched universe before stories use it ([Universe Review](/architecture/universe-review)). A chapter that fails validation twice goes to the GM instead of looping ([Validation & Gatekeeping](/architecture/validation-gatekeeping)).

## A real bug I fixed

**Symptom.** On the deployed app, character state stopped updating between turns. The narrator was writing new chapters from old facts.

**Root cause.** Vercel's Hobby plan allows cron jobs only once a day. A sub-daily entry in `vercel.json` blocks the deploy entirely. Each worker route also processed exactly **one** queue row per call. So the whole deployment cleared one extraction job and one memory job every 24 hours. Chapters still published right away, but the world state fell further behind with each turn.

**Fix.** Two changes were needed. Recorded in `LAUNCH_PLAN.md` on 2026-08-29.

1. `drainQueue` in `apps/web/src/lib/worker/drain.ts` loops the single-row runner. It stops when the queue is empty, after 25 jobs (`DEFAULT_MAX_JOBS`), or after 45 seconds (`DEFAULT_MAX_MS`), whichever comes first. Each claim is still one atomic row, so a failure stays isolated to that row. A job that throws stops the drain. Otherwise a systemic fault, like a bad key, could burn the budget in a loop.
2. `.github/workflows/workers.yml` calls all three worker routes every 15 minutes, authenticated with a shared secret. `vercel.json` keeps its daily crons as a safety net.

More detail: [Scheduling](/architecture/scheduling).

## How this maps to a HIPAA-aware billing system

This section describes how I would apply these patterns. StoryForge itself is not a HIPAA-compliant system.

| StoryForge pattern | How I'd apply it to medical billing |
|---|---|
| Row Level Security through `story_members` | Every row carries a client or practice id. Policies check a membership table, so each client sees only their own data, even if application code has a bug. |
| One AI gateway | Allow only models covered by a Business Associate Agreement (BAA) or running locally. Send only the minimum necessary fields. Validate every output against a schema. Require a human to approve anything that changes a claim. |
| `usage_log` and `entity_history` | An append-only audit trail: who or what touched which record, when, through which model, and at what cost. |
| Queue plus `drainQueue` workers | Poll the Tebra SOAP API on a schedule. Each claim update is one queue row that can be retried. A failure in one row stays in that row and does not block the rest. |
| Encrypted keys | Integration credentials encrypted at rest with AES-256-GCM, never placed in a prompt or a log. |
| Spend caps | Per-client and per-job limits on AI cost, checked before each call. |

## Where to look in the code

| File | What to show |
|---|---|
| `apps/web/src/lib/ai/gateway.ts` | `callStructured` (line 487), `postChatCompletionOnce` (303), `resolveEndpoint` (273), `postChatCompletion` (396) |
| `apps/web/src/lib/ai/roles.ts` | `MODEL_ROLES`, `DEFAULT_MODELS`, `modelConfigSchema` |
| `apps/web/src/lib/ai/budget.ts` | `checkBudget`, `SpendCapExceededError`, default caps |
| `apps/web/src/lib/ai/spend.ts` | `createBudgetGuard` |
| `apps/web/src/lib/ai/untrusted.ts` | `fenceUntrusted`, `UNTRUSTED_CONTENT_PREAMBLE` |
| `apps/web/src/lib/crypto.ts` | `encryptSecret`, `decryptSecret` (AES-256-GCM) |
| `apps/web/src/lib/ai/api-key.ts` | `saveUserApiKey`, `resolveStoryApiKey` |
| `apps/web/src/lib/worker/drain.ts` | `drainQueue`, `DEFAULT_MAX_JOBS`, `DEFAULT_MAX_MS` |
| `.github/workflows/workers.yml` | The 15-minute scheduler |
| `apps/web/vercel.json` | The daily safety-net crons |
| `supabase/migrations/20260812000001_stories_and_members.sql` | `is_story_member` and the RLS policies |
| `supabase/migrations/20260819000006_similarity_search.sql` | `match_chapter_summaries` (pgvector) |
| `storyforge-local.bat` | Fully local startup: Docker, Supabase, Ollama, the Claude bridge, Inngest and the web app |
| `storyforge-voice-lab.bat` | Starts the local launcher and Voice Lab together |

Voice Lab, a local text-to-speech experiment, lives in a git-ignored `experiments/` folder, so the app itself is not in this repo's tracked code. The StoryForge side of it is tracked: the story's Voice Lab page (`apps/web/src/app/stories/[storyId]/voice-lab/`), the snapshot route that sends it a story's characters, and `lib/voice-lab-render.ts`. `storyforge-voice-lab.bat` starts both launchers together.
