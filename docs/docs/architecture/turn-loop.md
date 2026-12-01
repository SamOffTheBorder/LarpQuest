---
sidebar_position: 3
title: The Turn Loop
---

# The Turn Loop

Every turn mode, every genre, every universe uses this identical loop. There are no genre-specific variants.

```
 1. OPEN      GM (or system) opens turn, optionally sets scene
 2. SUBMIT    Players submit actions; lock on deadline or when all in
 3. ASSEMBLE  Build Context Pool from Canon + Schema + Entities + Narrative
 4. GENERATE  Narration model writes the chapter
 5. VALIDATE  Validator model checks against Canon + Schema + entity state
 6. GATE      Blocking violations → regenerate (max 2 retries) or escalate to GM
 7. PUBLISH   Chapter written to Narrative layer
 8. EXTRACT   State extraction produces JSON diffs
 9. APPLY     Diffs auto-apply or queue for GM approval (configurable)
10. INDEX     Summary + embedding generated and stored
11. NEXT      New turn opens
```

:::warning Do not skip steps 3, 5, and 8
These are what make long stories work. They are also the three that look skippable when you want to ship faster. Assembly, validation, and extraction are the loop.
:::

## The steps that matter most

### 3. Assemble

Builds the prompt from structured state rather than conversation history. This is the step that makes chapter 100 as coherent as chapter 5. See [Context Assembly](/architecture/context-assembly).

### 5. Validate

A separate, cheap, fast model audits the chapter against canon rules and entity state. It is **not** the narrator checking its own work. See [Validation & Gatekeeping](/architecture/validation-gatekeeping).

### 8. Extract

Converts the prose back into structured diffs — the return half of the state/prose cycle. Without it, state stops tracking the story and the whole thesis collapses.

## Publication is never blocked by extraction

Step 7 commits before step 8 runs. If extraction fails or returns garbage, **the chapter stays published** and extraction is queued for retry.

The reasoning: a reader waiting on a flaky structured-output call is a worse failure than state being briefly stale. State can catch up; a blocked story cannot.

## Turn state machine

```
open ──► locked ──► generating ──► published
                         │
                         ▼
                      failed ──► (retry) ──► generating
```

Transitions are enforced centrally, so an invalid one such as `published → generating` cannot happen from a stray call site.

## Failure handling

Generation is the most expensive and most fragile step. The loop is designed around it failing:

- **Submissions persist independently of generation.** A failed generation never destroys player input. A `failed` turn is retryable and reuses the original submissions verbatim.
- **Streaming with partial save.** A timeout after 4k tokens leaves recoverable text, not nothing. At 4–8k tokens per chapter, discarding partial output is real money.
- **Validation retries are capped at 2**, subject to the persisted turn attempt count, then escalate to a human rather than looping.
- **Extraction failure never blocks publication.**
- **Rollback works.** Unpublishing a chapter reverses its applied diffs via `entity_history`, writing compensating rows rather than deleting originals.

## Turn modes

The same loop, with a different prompt template and extraction targets. Modes are resolved through a dispatch table — never a conditional on genre.

| Mode | Player submits | Narrator produces | Extractor targets |
|---|---|---|---|
| `action` | Intended action | Resolution with consequences | Capabilities, injuries, resources, deaths |
| `scene` | Intent/emotional goal | A scene, unresolved | Relationships, emotional state, revelations |
| `investigation` | Line of inquiry | Information gated by clue graph | Knowledge state, evidence, suspicion |
| `dialogue` | What they say/attempt | Conversation turn | What was revealed, standing shifts |
| `montage` | Focus area | Time skip, development summary | Progression across a span |
| `freeform` | Anything | Anything | Generic diff |

Modes are switchable mid-story. A story might run `scene` for setup, `investigation` through the middle, and `action` for the climax.

**Phase 1 implemented only `freeform`.** Phase 7 registered the other five in the same dispatch table — adding them required zero changes to the loop itself, exactly as designed. See [Turn Modes](/architecture/turn-modes) for how switching works and how each mode's prompt/extraction pair is built.

Story owners and GMs can also choose a chapter format independently of mode. `standard` keeps each mode's existing prompt. `campaign` appends one shared structure requiring player choices, Reality Checks, per-PC sections, STATUS tracking, and grounded next-step options. Because format is orthogonal to mode, an `action` turn and a `scene` turn receive the same campaign-format tail. See [Turn Modes](/architecture/turn-modes#chapter-format-is-separate-from-turn-mode).

## What's actually built

The turn loop includes validation and gatekeeping; validation uses a model when applicable rules require it. See [Validation & Gatekeeping](/architecture/validation-gatekeeping).

**Open → submit → lock** (`src/lib/engine/turns.ts`): `openTurn` is guarded by a Postgres advisory lock plus a partial unique index (`turns_one_live_per_story`) so two concurrent opens can't both succeed — the database enforces the one-live-turn invariant, not application code. `lockTurn` refuses a turn with zero submissions.

Lock records an independent moderation outcome and a canonical hash of each submission's content, proposals and `take_as_fact`, including duplicate submissions. Generation requires a completed pass/flag and a matching hash before model spend. The hash excludes author/entity attribution, row IDs and timestamps. Account or entity deletion can detach attribution without changing the turn row, its proof or a live moderation claim, so an active generation can publish with its recorded outcome intact. Ordinary edits/additions on an idle failed turn clear proof and are moderated on retry. Missing legacy proof and expired locked moderation can be recovered through the recover action or generation route; a live moderation lease is never canceled by retry/recover.

Moderation completes and its outcome is recorded before generation, including Gatekeeper and narration, can run. See [Moderation and recovery](/architecture/validation-gatekeeping#moderation-and-recovery) for recovery details.

A detached author cannot authorize an unaudited `take_as_fact` bypass. If deletion races context loading and the bypass audit cannot satisfy its foreign keys, the action goes through the Gatekeeper. A missing entity continues to use the existing unclaimed-entity narration path. The hash-scope migration translates only currently matching old hashes, changing no other turn field; unmatched proof remains pending verification on retry.

**Generate** is a two-part flow, not one function call:

1. A route handler, `stories/[storyId]/turns/[turnId]/generate/route.ts`, opens a Server-Sent Events stream. It locks the turn (or, on retry, skips straight to generation), then calls `generateTurn`/`retryTurn`.
2. `generateTurn` assembles context, calls `streamNarration`, and forwards each accumulated chunk back through the SSE stream as it arrives — so the browser shows prose live rather than a static "writing…" message. The stream shows elapsed time and an advisory ETA; a successful generation records a diagnostic duration after publication. On success it calls the `publish_chapter` database function, which writes the chapter, advances the turn to `published`, bumps the story's `current_turn`, and enqueues extraction — all as one transaction.

The route handler's request stays open for the full duration of generation. This is deliberate: a Server Action or route handler isn't guaranteed to keep running after its response is sent, so generation is always fully awaited within the request lifecycle. An interrupted `generating` turn would have no path back to `failed` (retry only accepts `failed`), so nothing here is fired-and-forgotten.

**Extract** (`src/lib/engine/extraction-worker.ts`) is a pull-based worker, not a background process the app starts itself. `publish_chapter` only inserts a row into `extraction_queue` — nothing calls the extractor synchronously. A separate route, `POST /api/worker/extract` (bearer-token authenticated via `WORKER_SECRET`), claims one queued job via `claim_extraction_job` (which also recovers stale claims — a crashed worker's abandoned row becomes claimable again after a timeout) and applies its diffs. **Nothing currently calls this route on a schedule** — it needs a cron trigger (Vercel Cron, a Supabase scheduled function, etc.) wired up as a deploy-time decision, or it can be called manually. Until that's wired up, chapters accumulate at `extraction_status: pending` until someone calls the route.

## Model calls per turn

This table belongs beside the loop because calls depend on its branches. Counts are provider requests on successful first attempts, for one turn with P player actions; they exclude retries and separate continuation turns. Let N be the actions that need a fresh Gatekeeper ruling, at most P. Saved rulings on a retried turn, audited `take_as_fact` actions, and applicable exception bypasses do not call Gatekeeper.

| Role and source | `per_action` | `batch` |
|---|---|---|
| Moderator (`moderation/moderate.ts`, `engine/turns.ts`) | 1 for a submission set needing moderation; 0 when recorded proof is reused | Same |
| Gatekeeper (`engine/turns.ts`, `engine/gatekeeper.ts`) | N | 0 for N=0; 1 for N=1; otherwise ceiling of N / 8 |
| Narrator (`engine/turns.ts`, `ai/gateway.ts`) | 1 per draft | Same |
| Validator (`engine/validator.ts`, `ai/validator-call.ts`) | Per draft, 1 per nonempty public rule batch, plus 1 for a nonempty private batch | Same |
| Beat checker (`engine/turns.ts`, `engine/beat-check.ts`) | 1 after publication when a live arc has an eligible pending or armed beat; otherwise 0 | Same |
| Extractor (`engine/extraction-worker.ts`) | 1 when the queued extraction runs | Same |
| Summarizer and embedder (`engine/memory-worker.ts`, `memory/generate.ts`, `memory/arc-compaction.ts`) | 1 each when chapter memory runs; an arc boundary can add 1 of each | Same |
| Image prompts and renders (`engine/image-prompts.ts`, `engine/chapter-illustration.ts`) | After publication, an enabled chapter prompt job makes 1 summarizer request yielding 1–3 prompts, then 1 illustrator request per admitted render attempt, including failed renders | Same |

A structured-output schema failure can add one retry per structured request. A blocking validation verdict can regenerate narration and repeat validation up to two times, subject to the persisted turn attempt count rather than a fresh allowance on each manual retry; private canon and rules can require a separate private validator batch. Exceptions suppress validator flags after evaluation and do not generally remove validator calls. A twice-invalid Gatekeeper batch adds its retry and then falls back to per-action calls for that batch; transport, authentication, timeout and budget errors do not trigger fallback. No applicable rules means no validator request for that batch. The beat check is skipped only when no eligible pending or armed beat exists on a live arc. Worker retries and optional image regeneration can add further calls.

Canon compression is separate from turn calls (`engine/universes.ts`). At initial universe creation, when the config is passed, `separate` makes 2 summarizer calls for each supplied audience and `combined` makes 1: public only costs 2 or 1, public plus private 4 or 2. Later version publication does not pass the config and always uses `separate`: public only costs 2, public plus private 4. An omitted bible costs 0. A twice-invalid combined output falls back to the two separate calls for that audience, for 4 requests if those succeed first time. The audiences are never combined in one request.

Usage records capture reported costs and tokens where available; missing provider costs are recorded as zero. A bake-off has not been run, so comparative per-call costs and savings remain unknown. See [Spend caps](/architecture/spend-caps) and [Model bake-off](/architecture/model-bakeoff).

**Rollback** (`rollback_chapter` database function, migration `20260813000004`) reverses a chapter's `entity_history` rows in reverse chronological order, as new compensating rows — never by deleting or editing the originals. The chapter itself stays visible in the reader, marked with a "Rolled back" badge rather than removed; only its entity effects are undone. If a field the chapter set has since been changed by a later chapter or a manual edit, that field is left alone and reported as a conflict rather than overwritten — verified against real tables in `supabase/tests/rollback_conflict.sql`.

Rollback is one of five post-publication controls (hide, rollback, archive, in-place edit, purge). They share the same diff-reversal logic but differ in what they touch and what can be undone — see [Chapter Lifecycle After Publication](/architecture/chapter-lifecycle).

**GM notes** (`**GM note …:**` paragraphs in a chapter's prose) are stripped from every recent chapter before it enters the Narrator's context, and shown to owner/GM only as collapsible asides in the reader — never to players, never in an export, never to a model. See [Context Assembly](/architecture/context-assembly#gm-notes-are-not-story-and-never-enter-context).
# Fight stop count and automatic continuation

`readPreviousFightStop` reads the last fight line after the last exact `## STATUS` line of the previous chapter, clamps its stop number to one through five, and returns null for a finished or malformed fight. The prompt receives only this number. Turning-point eligibility also checks the combat-pause lookup, so player-steered pause settings cannot trigger an automatic continuation.

