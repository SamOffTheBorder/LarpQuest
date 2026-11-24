# Done: model role audit (which roles to keep, merge or replace with algorithms)

- Date: 2026-11-24
- Lane: Reviewer/planner (Claude subagent). This was read-only research.
- Scope kept: no code edits, no database commands, no model calls, no web spending, no `.env*` reads, no git writes, no build. This file is the only write.
- Paths are relative to `apps/web/src/` unless they start with `supabase/`, `docs/`, `scripts/` or `STORYFORGE_BUILD_PLAN.md`.
- Prices: neither the code nor the docs record a per-call price for any role. `docs/docs/reference/model-roles.md:38` says narrator costs "have not been compared in a bake-off". Every cost below is therefore "price unknown", and the comparisons count calls, not dollars.

---

## 1. Recommended target (lead)

Today a chapter uses up to 11 text roles. The target is **4 model calls per typical turn**:

1. **Gatekeeper.** Batch mode is the default, so all of a turn's new actions go in 1 call. The moderator's checks are folded into the same call.
2. **Narrator.** Unchanged.
3. **Validator.** Only the semantic rules go to the model. The mechanical rules become code.
4. **Bookkeeper.** One post-publish call does the work of four calls today: state diffs, the chapter summary, the image prompts and the fired beats.

Plus, unchanged and optional: the illustrator (1 to 3 image calls).

Removed from the per-turn path:

- **Moderator:** a code pre-filter first, then a field in the gatekeeper call.
- **Embedder (both uses):** the Postgres full-text search that already exists.
- **Beat checker:** merged into the bookkeeper.
- **Image-prompt summarizer:** merged into the bookkeeper.
- **Separate memory summarizer:** merged into the bookkeeper.
- **Arc summarizer:** chapter summaries joined by code.

### Calls per turn, before and after

The typical turn has 3 players, 3 new entity actions, a first draft that passes, no GM-only rules or private canon, illustrations on, no pending beat and fewer than 50 chapters (arithmetic in section 3).

| Stage | Today, default (per-action gatekeeper) | Today, batch gatekeeper on | Target |
|---|---|---|---|
| Moderator | 1 | 1 | 0 (code pre-filter, plus a field in the gatekeeper call) |
| Embedder, retrieval query | 1 | 1 | 0 (Postgres FTS) |
| Gatekeeper | 3 | 1 | 1 |
| Narrator | 1 | 1 | 1 |
| Validator | 1 | 1 | 1 (only the semantic rules) |
| **Before publication (players wait)** | **7** | **5** | **3** |
| Extractor | 1 | 1 | merged |
| Memory summarizer | 1 | 1 | merged |
| Embedder, summary vector | 1 | 1 | 0 |
| Image-prompt summarizer | 1 | 1 | merged |
| Bookkeeper (new merged call) | n/a | n/a | 1 |
| **After publication, text and embedding** | **4** | **4** | **1** |
| **Text and embedding total** | **11** | **9** | **4** |
| Illustrator (optional, image) | 1 to 3 | 1 to 3 | 1 to 3 |
| **Grand total** | **12 to 14** | **10 to 12** | **5 to 7** |
| Add with a pending beat | +1 beat_checker | +1 | +0 (inside the bookkeeper) |

The worst case drops from about 43 calls (about 77 with a fight continuation) to about 16 (about 30). Section 3 gives the arithmetic.

### Owner decisions needed (nothing below is approved)

- **OD-1. Switch the gatekeeper default to batch.** The switch already exists (`lib/ai/roles.ts:217-221`; documented in `docs/docs/reference/model-roles.md:41-55`). Quality risk: one call rules on up to 8 actions at once.
- **OD-2. Moderator.** Replace it with a deterministic pre-filter and fold the remaining check into the gatekeeper. The alternative is to keep a separate call that runs only when the filter trips.
- **OD-3. Retrieval.** Drop embeddings from the turn path in favour of Postgres full-text search, with embeddings kept as an optional extra. This is a quality trade (section 4, embedder).
- **OD-4. Add a merged "bookkeeper" structured output** with per-section fallback. This needs an OpenSpec change, because it changes the extraction, memory, image-prompt and beat-check contracts.
- **OD-5. Paid tests.** Every quality measurement in section 4 needs real model calls on fixtures: the bakeoff harness in `scripts/bakeoff/`, plus a known-answer set. The owner must approve each run (hard rule 3). No run was made for this audit.
- **OD-6. Jev.** Do not adopt it before the paid bakeoff evidence listed in section 7.

---

## 2. Role inventory (current behaviour)

There are 16 roles in the role table. Tiers come from `lib/ai/roles.ts`:

| Tier | Roles |
|---|---|
| writer | narrator |
| judge | moderator, gatekeeper, validator, beat_checker |
| bookkeeper | extractor, summarizer, voice_caster |
| author | premise, character_designer, world_builder, arc_planner, researcher |
| artist | illustrator |
| no tier | videographer, embedder |

A model is resolved by explicit role first, then tier, then the legacy default (`resolveModelChoice`, `lib/ai/roles.ts:463`).

Default models per profile:

- **Legacy (`roles.ts:139-178`):**
  - researcher: `opus-4.1`
  - premise, character_designer, world_builder, narrator, gatekeeper: `sonnet-4.5`
  - arc_planner, beat_checker, validator, extractor, summarizer, voice_caster, moderator: `haiku-4.5`
  - embedder: `openai/text-embedding-3-small`
  - illustrator: `gemini-2.5-flash-image`
  - videographer: `kling-v2.1`
- **Fast (`roles.ts:344-370`):**
  - researcher, validator, gatekeeper, moderator: local Dolphin3 8B
  - arc_planner, beat_checker: hosted haiku-4.5
  - premise, character_designer, world_builder, narrator: `openrouter/free`
  - extractor, summarizer, voice_caster: local Qwen3 14B
- **Fast-free (`lib/ai/performance-profiles.ts:47-72`):**
  - researcher, premise, character_designer, world_builder, narrator: hosted free model
  - arc_planner, beat_checker, validator, gatekeeper, moderator: local "strict" model (Dolphin preferred), else hosted
  - extractor, summarizer, voice_caster: local "bookkeeping" model (Qwen preferred), else hosted
- **Claude subscription (`roles.ts:549`):** judge and bookkeeper tiers on haiku at low effort; the rest on sonnet at medium.

Price for every model in every profile: price unknown.

### Per-turn and per-chapter roles

**moderator**

- Does: rates and screens all of a turn's submissions in one call.
- Input / output: every submission in the turn → pass, flag or block verdicts.
- Call site: `lib/moderation/moderate.ts:105-115`, called from `engine/turns.ts:748` (`claim_moderated_generation`) and `turns.ts:752-756` (a retry from failed).
- When: once per turn. No call when there are no submissions (`moderate.ts:98-100`).
- Blocks publication: yes, it runs before generation. A schema failure fails open to "flag", degraded (`moderate.ts:63-67,118-121`).

**embedder (retrieval query)**

- Does: embeds the query text for chapter-memory retrieval.
- Input / output: all submissions joined → one vector.
- Call site: `lib/memory/retrieval.ts:46-49`, called from `engine/turns.ts:1437-1454`.
- When: once per turn, if the query is non-empty and `contextPolicy.retrievedChapters > 0`.
- Blocks publication: yes, it is part of building the context. It is skipped with a warning when `shouldSkipRetrieval` is true (`lib/memory/retrieval-policy.ts:3-5`).

**gatekeeper**

- Does: rules on proposed new capabilities and actions.
- Input / output: actions plus entity, canon and context → a verdict per action.
- Call site: `engine/gatekeeper.ts:323-331` (single) and `:287-289` (batch).
- When: once per turn (`turns.ts:781`); not re-run on a retry (`turns.ts:777-780`). Calls go per action by default, or in batches of up to 8 (`gatekeeper.ts:263`).
- Blocks publication: yes.
  - Cached rulings and suppressed actions cost no call (`gatekeeper.ts:167,170-176`).
  - A failed batch falls back to per-action calls (`gatekeeper.ts:295-302`).
  - A failed per-action call becomes `allow_with_limits` (`gatekeeper.ts:142-149,345-346`).

**narrator**

- Does: writes the chapter prose.
- Input / output: the full turn context → streamed prose.
- Call site: `engine/turns.ts:795` (`streamNarration`).
- When: once per draft, up to 3 drafts.
- Blocks publication: yes.

**validator**

- Does: checks a draft against the rule packs.
- Input / output: the draft plus a rule batch and canon → violations.
- Call site: `lib/ai/validator-call.ts:196`, via `engine/validator.ts:112-115`, from `turns.ts:855-868`.
- When: per draft, 1 call for member rules plus 1 for the private batch when GM-only rules or private canon exist (`validator.ts:95-96`). No call for an empty batch (`validator-call.ts:187-189`).
- Blocks publication: yes. A blocking verdict forces a redraft, at most `MAX_BLOCK_RETRIES = 2` times (`validator.ts:26,128`).

**beat_checker**

- Does: decides whether scheduled story beats fired.
- Input / output: the last 16k characters of prose plus pending beats → the beats that fired.
- Call site: `engine/beat-check.ts:174-188`, from `turns.ts:925-933`.
- When: once per published chapter. No call when no beats are eligible (`beat-check.ts:140-142`).
- Blocks publication: no, it runs after publication in an isolated catch.

**extractor**

- Does: turns prose into state diffs.
- Input / output: prose with GM notes stripped, all entities and extraction targets → diffs.
- Call site: `engine/extraction-worker.ts:132-146`.
- When: once per chapter, from the queue.
- Blocks publication: no (constraint 2). Diffs are applied by code (`:155`) through the `apply_entity_update` RPC (`:166-172`).

**summarizer (chapter memory)**

- Does: writes the chapter memory summary.
- Input / output: the chapter → `{what_happened, who_was_involved, what_changed}`.
- Call site: `lib/memory/generate.ts:68-79`.
- When: once per chapter, from `memory_queue`.
- Blocks publication: no.

**embedder (summary)**

- Does: embeds the chapter summary for later retrieval.
- Input / output: summary text → vector.
- Call site: `lib/memory/generate.ts:91-95`.
- When: once per chapter.
- Blocks publication: no.

**summarizer (image prompts)**

- Does: writes image prompts for the chapter.
- Input / output: prose plus touched entities → 1 to 3 prompts (`engine/image-prompts.ts:80-81`).
- Call site: `engine/image-prompts.ts:206-220`.
- When: once per chapter. Skipped for a hidden chapter (`:179`) or when illustration is off (`:181`).
- Blocks publication: no.

**illustrator**

- Does: renders the chapter images.
- Input / output: each prompt → an image.
- Call site: `engine/chapter-illustration.ts:139-152` (loop over the prompts), `:212` (`generateImage`).
- When: 1 to 3 calls per chapter.
- Blocks publication: no.

**summarizer and embedder (arc)**

- Does: compresses 12 chapter summaries into one arc summary.
- Input / output: 12 chapter summaries → arc summary plus its vector.
- Call site: `lib/memory/arc-compaction.ts:79-86` (summary) and `:99-103` (embedding).
- When: on the 12th chapter of each arc from chapter 50 on, so chapters 61, 73, and so on (`arc-compaction.ts:20-21,33-48`).
- Blocks publication: no.

### Author-time roles (never per turn)

**premise**

- Does: generates the story premise.
- Call site: `lib/.../premise.ts:170-177`.
- When: at story creation and each re-roll (`model-roles.md:37`).

**character_designer**

- Does: drafts entities.
- Call site: `entities/actions.ts:68-71`.
- When: when the GM presses the button.

**world_builder**

- Does: schema editing and world pitches.
- Call site: `schema-editor-call.ts:121-122` and `world-pitch-call.ts:75-76`.
- When: when the GM presses the button.

**arc_planner**

- Does: drafts and edits the arc.
- Call site: `world-authoring.ts:555-562`.
- When: on "Draft with AI" or "Edit with AI", plus once in the background at premise approval (`model-roles.md:42`).

**researcher**

- Does: builds the universe bible.
- Call site: `research/pipeline.ts:42-45` and `world-advisor.ts:180-187`.
- When: once per universe (`model-roles.md:36`).

**summarizer (canon compression)**

- Does: compresses public and private canon.
- Call site: `universes.ts:196-197, 216-217, 227-228`.
- When: when a universe version is published; 2 to 4 calls (`model-roles.md:57`).

**narrator (baseline and revision)**

- Does: writes the baseline chapter and GM revisions.
- Call site: `baseline.ts:118` and `chapter-revision.ts:180`.
- When: on GM action.

**voice_caster**

- Does: assigns voices.
- Call site: `voice-lab/cast-voices.ts:101-102`.
- When: on voice-lab use.

**videographer**

- Does: generates chapter video.
- Call site: `inngest/functions/generate-chapter-video.ts:100`.
- When: on demand; parked (`model-roles.md:30`).

### Shared mechanics behind every structured call

- Every structured call goes through `callStructured` (`lib/ai/gateway.ts:514-645`). The parameters are temperature 0.1 and a fixed `STRUCTURED_MAX_TOKENS` (`:555-556`), and the budget is checked on every attempt (`:529`).
- After a parse failure there is one retry with the Zod error and the previous response appended (`:605-619`). Then a typed `StructuredOutputError` is raised.
- Usage is recorded on every attempt, including parse failures (`:595-603`) and HTTP failures after submission (`:576-579`). A retry therefore costs a full second call.

---

## 3. Calls per turn: arithmetic

### Typical turn (current code)

**Before publication:**

| Stage | Calls | Source |
|---|---|---|
| Moderator | 1 | `moderate.ts:105` |
| Embedder, query | 1 | `retrieval.ts:46` |
| Gatekeeper | 3 (one per new action, per-action default) | `gatekeeper.ts:323` |
| Narrator | 1 | `turns.ts:795` |
| Validator | 1 (member rules only; no private batch) | `validator.ts:112-115` |
| **Total** | **7** | |

**After publication, through the queues:**

| Stage | Calls | Source |
|---|---|---|
| Extractor | 1 | `extraction-worker.ts:132` |
| Memory summarizer | 1 | `generate.ts:68` |
| Summary embedder | 1 | `generate.ts:91` |
| Image-prompt summarizer | 1 | `image-prompts.ts:206` |
| Illustrator | 1 to 3 | `chapter-illustration.ts:139-152` |
| Beat checker | 0 (no pending beat) | `beat-check.ts:140` |
| **Total** | **5 to 7** | |

Totals:

- Turn total: 7 + 5 to 7 = **12 to 14**, of which 11 are text or embedding calls and 1 to 3 are image calls.
- With batch gatekeeper: 3 gatekeeper calls become 1, so **10 to 12**.
- With one pending beat: add 1 to either total.

### Worst case (current code)

Assumptions:

- 3 drafts (2 validator blocks).
- GM-only rules or private canon, so 2 validator calls per draft.
- Every structured call needs its parse retry.
- One pending beat.
- An illustrated chapter with 3 prompts.
- An arc-boundary chapter.

The fight-continuation case is shown separately.

**Before publication:**

| Stage | Arithmetic | Calls |
|---|---|---|
| Moderator | 1 call × 2 attempts | 2 |
| Embedder, query | no retry in `embedText` (`gateway.ts:672-713`) | 1 |
| Gatekeeper, per-action | 3 actions × 2 attempts | 6 |
| Gatekeeper, batch with fallback | batch 2 attempts + 3 per-action × 2 attempts | 8 |
| Narrator | 3 drafts × 1 (streamed, no parse retry) | 3 |
| Validator | 3 drafts × 2 batches × 2 attempts | 12 |
| **Subtotal** | per-action / batch with fallback | **24 / 26** |

The gatekeeper is not re-run on a redraft (`turns.ts:777-780`). The validator's 2 batches are the member and private batches (`validator.ts:112-115`).

**After publication:**

| Stage | Arithmetic | Calls |
|---|---|---|
| Extractor | 1 × 2 attempts | 2 |
| Memory summarizer | 1 × 2 attempts | 2 |
| Summary embedder | 1 | 1 |
| Image-prompt summarizer | 1 × 2 attempts | 2 |
| Illustrator | 3 images | 3 |
| Beat checker | 1 × 2 attempts | 2 |
| Arc boundary: summary | 1 × 2 attempts | 2 |
| Arc boundary: embedding | 1 | 1 |
| **Subtotal** | | **15** |

Totals:

- Per-action gatekeeper: 24 + 15 = **39**.
- Batch gatekeeper with fallback: 26 + 15 = **41**.
- A full worker job retry (a failed queue item reclaimed after it goes stale) would repeat that worker's calls on top. That is not counted here.

**Fight continuation.** `continueFight` (`turns.ts:909-919`, `993-`) creates a new turn and runs the generation path again without moderation (`turns.ts:984-988`).

- The gatekeeper cache key includes `turn_id` (`gatekeeper.ts:170-176`), so its rulings are probably recomputed on the new turn. This is an inference; the path was not traced end to end.
- One continuation therefore adds the worst-case total minus the moderator's 2: about 37 to 39 calls.
- Worst case with one continuation: **about 76 to 80**.

**Hidden roll.** It adds **0** calls today. The gatekeeper has a hidden-check prompt (`gatekeeper.ts:67`), but `turns.ts` passes no `checks`. The dice themselves are already code (`engine/resolution-models.ts:69,76`; `engine/dice-random.server.ts:5`).

### Target worst case (same assumptions)

**Before publication:**

| Stage | Arithmetic | Calls |
|---|---|---|
| Gatekeeper, batch | 2 attempts | 2 |
| Narrator | 3 drafts | 3 |
| Validator | 3 drafts × 2 batches (member, private) × 2 attempts | 12 |
| **Subtotal** | | **17** |

The private batch is kept because it is a security boundary. The validator still gives 12 because the semantic rules remain on the model.

**After publication:**

| Stage | Arithmetic | Calls |
|---|---|---|
| Bookkeeper | 2 attempts | 2 |
| Per-section fallback, worst case | 1 section re-asked × 2 attempts | 2 |
| Illustrator | 3 images | 3 |
| Arc summary | 0 (code) | 0 |
| **Subtotal** | | **7** |

Totals:

- **About 24**, or about 16 of them text calls if the retry rate is the same.
- The headline figure in section 1 (about 16) excludes images and the bookkeeper fallback.
- With a continuation: about 24 + 22 = **about 46**, or about 30 text calls.
- The validator is the biggest remaining cost in the worst case. The most effective lever is to cut redrafts: deterministic rules run before the narrator streams, so the narrator prompt names the dead and destroyed entities up front.

---

## 4. Verdict per role

| Role | Verdict | Summary |
|---|---|---|
| moderator | Replace with an algorithm, then merge | Code pre-filter; any residual check rides in the gatekeeper call |
| embedder | Replace with an algorithm (optional extra) | Postgres FTS replaces both per-chapter uses |
| gatekeeper | Keep, batch by default, add code pre-checks | Reasoning call; cut its volume, not its existence |
| narrator | Keep | The product; skip a redraft by catching mechanical violations before streaming |
| validator | Keep, but shrink: half its rules become code | 3 rules move to code; the semantic rules stay |
| beat_checker | Merge into the bookkeeper | `fired_beats` field |
| extractor | Merge into the bookkeeper | `diffs` field |
| summarizer (chapter memory) | Merge into the bookkeeper | `summary` field |
| summarizer (image prompts) | Merge into the bookkeeper | `image_prompts` field |
| summarizer (arc) | Replace with an algorithm | Join the 12 chapter summaries in code |
| summarizer (canon compression) | Keep; `passes.canon = combined` as default | Author-time only |
| illustrator | Optional (already) | Optional per story |
| videographer | Optional (already parked) | Parked |
| premise, character_designer, world_builder, arc_planner, researcher, voice_caster | Keep the role ids; configure as one "author" tier | Not per chapter |

### moderator: replace with an algorithm, then merge

**Deterministic pre-filter (code, server side):**

- A per-story content-rating word and phrase list, stored as data so there are no genre branches.
- Prompt-injection patterns ("ignore previous", role tags, fenced system text).
- Length and character-class limits.
- Results:
  - A clean submission passes with no model call.
  - A hit on a hard pattern is blocked or flagged by code.
  - An ambiguous hit is escalated.

**Escalation:** add a `moderation: {verdict, reason}` field per action to the gatekeeper's batch output. The gatekeeper already reads every submission. This replaces a separate call.

**Keep the fail-open-to-flag behaviour** (`moderate.ts:63-67`) and the `moderator` usage role id when an escalation runs, so `usage_log` stays truthful (constraint 6).

**Quality lost:**

- Keyword lists miss paraphrased or contextual violations.
- Merging couples the safety verdict to a call that is also doing rules work.

**Measure (paid test, OD-5):**

- A labelled set of submissions: clean, clearly blocked, borderline, injection.
- Recall on "block" must equal the current moderator's (zero missed mandatory blocks, the same bar as the Jev criteria in `model-roles.md:98`).
- Report the false-flag rate.

**Constraint risks:**

- The rating list must be data per story or universe, never an `if genre` (constraint 1).
- Moderation must stay on the server; see section 5.
- Moderation currently runs before the gatekeeper, and the gatekeeper is skipped for cached actions. A merged field means a cached ruling would skip moderation, so the code pre-filter must run on every submission regardless.

### embedder: replace with an algorithm, embeddings as an optional extra

What already exists:

- Postgres full-text search on chapters (`supabase/migrations/20260823000003_search_indexes.sql:15-18`, `chapters.search_vector`: summary weight A, prose weight B).
- The same on entities (`:22-25`).
- GIN indexes (`:28-29`).
- `websearch_to_tsquery` RPCs (`:50`; also `20260825000001:65`, `20260905000003:473`, `20261122000001:12`).
- pgvector is used only for `match_chapter_summaries` and `match_arc_summaries` (`20260819000001_chapter_memory.sql:17,25,104`).
- `pg_trgm` was not found in the migrations.

**Algorithm:** retrieve the top-K chapter summaries by `ts_rank_cd(search_vector, websearch_to_tsquery(query))`. Then boost by:

- entity-id overlap: the turn's acting and targeted entities against `chapters.entity_ids`;
- recency decay.

Arc summaries get the same treatment. This needs a small migration: a tsvector column on `arc_summaries` with RLS unchanged.

The result:

- Both per-chapter embed calls go (query and summary).
- The vector stays an optional "semantic boost" for stories that opt in.

**Quality lost:** lexical search misses paraphrase ("the swordsman" against "Zoro"). Entity-id overlap covers most of that in this app, because entities are first-class.

**Measure (paid test only for the baseline embedding run):**

- On 3 long existing stories, take 20 to 30 turns each.
- Compare the top-5 sets from FTS plus entity boost against the current vector retrieval: overlap@5.
- Have the GM grade "did it surface the chapter that mattered".
- The FTS side costs nothing.

**Constraint risks:** none to the core rules. Retrieval must keep honouring hidden chapters and GM-only visibility. The existing search RPCs already go through RLS, so check them.

**Latent bug found (inference, not run):**

- `shouldSkipRetrieval` returns false for `ollama/` embedder ids (`lib/memory/retrieval-policy.ts:3-5`), and the test expects that (`retrieval-policy.test.ts:8-9`).
- `embedText` always POSTs to the OpenRouter base URL (`lib/ai/gateway.ts:40,685`).
- So a story set to an `ollama/` embedder would send that id to OpenRouter and fail on every turn and chapter.
- `deployment-preflight.ts:27-28,106` documents "embedder always calls OpenRouter". The policy and the gateway disagree. Log this as a bug if the owner wants it fixed.

**A local embedding model is possible:**

- Ollama exposes an embeddings endpoint, for example `nomic-embed-text` or `bge-small`.
- It needs a gateway change: route `ollama/` in `embedText`.
- The vector dimension changes, so the `vector(N)` columns and the ivfflat indexes need a migration, and all existing vectors need re-embedding.
- Price: free locally, but it costs local CPU and GPU.
- A browser-side embedding model (for example transformers.js) is not acceptable for stored vectors; see section 5.

### gatekeeper: keep, batch by default, add code pre-checks

It stays a model call, because ruling whether "I unlock X" fits canon is a reasoning task (`STORYFORGE_BUILD_PLAN.md:69`: "Reasoning-capable ... Quality matters").

Cut its volume, in order:

1. **Batch by default (OD-1).** 3 calls become 1; 9 become 2.
2. **Deterministic pre-checks before any call:**
   - an action that only uses capabilities already recorded in entity data (ability-unlock progression);
   - take-as-fact and suppressed actions (already free, `gatekeeper.ts:167`);
   - exact-duplicate actions within a turn;
   - hidden rolls: the resolution models are already code (`resolution-models.ts:69,76,91`), so roll and grade without the model.
3. **Carry rulings across a fight continuation.** The continuation is a new `turn_id` (`gatekeeper.ts:170-176`). Key the cache on story plus submission plus input hash, or copy rulings in `continue_fight_turn`.

**Quality lost:**

- Batching: one call's attention is spread across up to 8 actions.
- Pre-checks: none if they are exact-match only.

**Measure (paid test):** a known-answer set of actions. Compare batch and per-action verdict agreement; the target is at least 95%, mirroring `model-roles.md:98`.

**Constraint risks:**

- Pre-checks must dispatch through the progression-model table, not branch on universe (constraint 1).
- The fallback verdict `allow_with_limits` stays.

### narrator: keep

Prose is the product (`STORYFORGE_BUILD_PLAN.md:65`).

The only saving is avoiding redrafts: run the deterministic validator rules (below) against the planned context before streaming, and inject a "must not" list into the narrator prompt. This lowers the block rate. Measure the block rate before and after on fixtures (paid).

### validator: keep, but shrink (half its rules become code)

`STANDARD_RULE_PACK` (`engine/rules/standard-pack.ts`) is already evaluated by a code engine for applicability (`engine/rule-engine.ts:31,47`; `engine/rules/exceptions.ts`). The checks themselves are prose sent to the model.

**Move to code (entity status plus name and alias mention matching in the draft):**

- `dead_entity_acts`: an entity whose status is dead is the grammatical agent near an action verb. The simplest form is a name mention outside quoted or flashback context. Flag it; do not hard-block on a heuristic alone.
- `destroyed_stays_destroyed`: the same, for an entity whose status is destroyed.
- `capability_gating` under ability unlock: a named capability that is not in the actor's unlocked list.

**Keep on the model:**

- `canon_contradiction`
- `intent_not_addressed` (warn)
- the semantic part of `simultaneous_location`

The location test is half code (two location fields differ) and half semantic (whether the text puts the entity there).

**Keep the compact contract** (`validator-call.ts:97-131,192`), which is cheaper output.

**Keep the member and private split** (`validator.ts:95-96,112-115`). It stops GM-only canon reaching a call whose output members could infer. It is a security boundary, not overhead.

**Quality lost:** code checks are narrower (pronouns, nicknames, flashbacks). Mitigations:

- Use code as a pre-filter that can both clear and flag.
- Escalate flagged cases to the model in the existing call, as extra context rather than an extra call.

**Measure (paid test for the baseline):**

- Seed drafts with known violations (a dead character speaks, a destroyed item is used, a locked ability is used).
- Compare code detection with the current model detection, plus false positives on clean drafts.

**Constraint risks:**

- The name and alias list must come from entity data, not hard-coded vocabulary (constraint 1).
- The code checks are deterministic, so they can also run in tests for free.

### beat_checker, extractor, summarizer (memory and image prompts): merge into one "bookkeeper" call after publication

All four run after publication, read the same chapter prose, and return small structured outputs.

**Combined output shape (one Zod schema, `.strict()`):**

```ts
{
  diffs: EntityDiff[],                        // current extractor schema, unchanged
  summary: { what_happened: string, who_was_involved: string, what_changed: string },  // chapterSummarySchema
  image_prompts?: string[] /* 1..3 */,        // omitted when hidden or illustration off
  fired_beats?: { beat_id: string, evidence: string }[]  // omitted when no eligible beats
}
```

**Input:** prose with GM notes stripped (as the extractor does now), touched entities, extraction targets and eligible beats. The beat-check window is the last 16k characters (`beat-check.ts:120`).

**Image prompts:** include the section only when `hidden_at` is null and illustration is on, because the current guards are `image-prompts.ts:179,181`. A hidden chapter must never send prose to the image path. Since extraction does read hidden chapters today, decide whether a hidden chapter gets a bookkeeper call without the image section, or keeps the separate path.

**Fallback:** if the combined output fails twice, re-ask only the failed sections with today's single-purpose schemas. The cheapest form is to validate each section separately and re-ask just the invalid ones. Apply the valid sections immediately.

**Usage role:** log the call under a single new `bookkeeper` role id, or keep `extractor` as the logged role with a pass marker. Either way, add the role to the role table and the tier, because constraint 6 requires a declared role.

**Quality lost:**

- One prompt doing four jobs, so diff accuracy may drop.
- A longer output, so the risk of hitting `STRUCTURED_MAX_TOKENS` rises (`gateway.ts:555-556`).

**Measure (paid test):**

- On 20 to 30 published chapters, compare merged and separate outputs: diff precision and recall, summary GM grade, beat agreement.
- Accept if diffs are within 5% of separate recall.

**Constraint risks:**

- Rule 2 is preserved, because the call is after publication.
- Rule 3: diffs still flow through `apply_entity_update` and write `entity_history` (`extraction-worker.ts:166-172`).
- Rule 7: Zod parse with one retry.
- Rule 8: usage logged for every attempt.
- Queues: today `publish_chapter` fills three queues (extraction, memory, image prompt) (`image-prompts.ts:22-26`). Merging means one queue or one worker that settles all three rows. The stale-claim recovery must cover the merged job.

### summarizer (arc): replace with an algorithm

An arc summary is a compression of 12 chapter summaries (`arc-compaction.ts:65-69`).

**Algorithm:** join the 12 `what_changed` fields with chapter numbers, de-duplicate entity mentions, and truncate to a token budget. Index it with FTS (see embedder).

**Quality lost:** less fluent distant-history context. This is low impact, because it only matters past chapter 50 and occurs once per 12 chapters.

**Measure:** a GM read of three arcs.

**Risk:** none.

### illustrator and videographer: optional (already)

Illustration is opt-in per story (`isIllustrationEnabled`, `image-prompts.ts:181`; `chapter-illustration.ts:135`).

To cap cost, add a `max_images_per_chapter` setting of 1. That is code, and cuts up to 3 calls to 1. Price unknown.

### Author-time roles: keep the role ids, configure as one "author" tier

None of these run per chapter.

The tier mechanism already lets one setting drive all five author roles (`roles.ts:463`). Expose "author tier" as the single knob in settings and keep the per-role overrides under "advanced". That keeps `usage_log` role ids truthful (constraint 6) while presenting fewer roles to the user.

Canon compression: default `passes.canon` to `combined`, which halves those calls (`model-roles.md:57`).

---

## 5. What can run in the player's browser (and what cannot)

### Can move to the browser

These are display, convenience, or work on data the player is already allowed to see:

- **Dice animation and the outcome display** for open rolls. The roll stays server-generated: show the server's faces, never let the client roll.
- **Submission drafting aids:**
  - a character and length counter;
  - a local copy of the moderation word list as a "this will probably be flagged" warning before submitting (advisory only; the server repeats it);
  - autocomplete of entity names from entities the player can already see.
- **Search and filter of chapters the player can already read.** For example, MiniSearch or FlexSearch in a web worker over the loaded public chapters. This replaces a server round trip for "find where X happened".
- **Rendering:** markdown, entity cards, history timelines and the diff view of `entity_history` the player can see.
- **Narration streaming display and text-to-speech playback** of public prose.
- **Optional:** WebGPU or WASM small models for client-only conveniences, such as rephrase suggestions while drafting a submission. Their output is just text the player then submits, and it goes through the full server pipeline.

### Cannot move to the browser (and why)

- **Anything that needs an API key.** OpenRouter keys are server-side (`resolveUserApiKey` / `resolveStoryApiKey`). Sending them to a browser exposes them (hard rule 7, secrets).
- **GM-only data.** Private canon, GM-visibility rules, GM notes and hidden chapters are separated today precisely so members never receive them:
  - `validator.ts:95-96` (the private batch);
  - extraction strips GM notes;
  - `image-prompts.ts:177-179`: hidden prose "must never leave the system".
  - Any check that needs them must run on the server.
- **State authority.** These must be computed and written by the server under RLS (constraints 3 and 5):
  - entity state and `entity_history` writes;
  - publication;
  - turn status;
  - gatekeeper rulings.

  A browser can be modified, so client-computed state is untrusted input.
- **Hidden-roll dice.** These must come from the server's secure random source (`dice-random.server.ts:5`, `crypto.randomInt`). A client roll can be forged and would leak hidden outcomes.
- **Moderation verdicts.** The client is the adversary in moderation. Client checks are advisory only.
- **Validator and gatekeeper decisions.** The same trust problem, plus they need GM-only context.
- **Stored embeddings or search indexes used for retrieval.** If computed in a browser, they are untrusted and inconsistent across devices. Retrieval must be computed server-side or in Postgres.
- **Server CPU is not really the bottleneck.**
  - Per-turn time is dominated by model latency, not app CPU.
  - Moving work to the player's machine saves little server processing.
  - The real saving is removing model calls, which is what sections 1 and 4 do.
  - The cheapest "processor from the site" is Postgres, which already holds the FTS indexes.

---

## 6. Staged plan (cheapest first, rough sizes)

Each stage is independent and needs an OpenSpec change (CLAUDE.md spec workflow) unless it is a config default.

**Stage 0. Config only (S, under half a day). Cuts 2 calls per typical turn.**

- Default `passes.gatekeeper = batch` (OD-1).
- Default `passes.validator = compact`.
- Default `passes.canon = combined`.
- No code beyond the defaults and their tests.
- Paid check: batch-against-per-action agreement (OD-5).

**Stage 1. Deterministic validator rules and narrator "must not" injection (M, 1 to 2 days). Fewer redrafts, so worst-case calls drop.**

- `rule-engine.ts` gets code evaluators for `dead_entity_acts`, `destroyed_stays_destroyed` and `capability_gating`, selected through a dispatch table on rule id. No genre branches.
- Fully testable without model calls.

**Stage 2. FTS retrieval plus arc summaries by code (M, 1 to 2 days, one migration). Cuts 2 to 3 calls per chapter (query embed, summary embed; arc call and embed periodically).**

- Retrieval RPC: FTS plus entity-overlap boost.
- `arc_summaries.search_vector`.
- `embedder` becomes optional ("semantic boost" off by default).
- Fix or document the `ollama/` embedder mismatch while in there.
- Run `rls_coverage.sql` and the advisors after the migration (per CLAUDE.md).

**Stage 3. Moderator pre-filter (M, 1 to 2 days). Cuts 1 call per turn.**

- Rating and injection lists as data per story or universe.
- Code verdict.
- Escalation path:
  - keep the existing separate moderator call only when the filter trips (simplest); or
  - the gatekeeper-field merge (larger, couples two contracts).
- Recommend the escalate-only form first.
- Paid check: block recall on a labelled set.

**Stage 4. Merged bookkeeper (L, 3 to 5 days). Cuts 3 calls per chapter (4 become 1).**

- New role id in the role table and tier.
- Combined schema with per-section fallback.
- Queue consolidation and the stale-claim recovery.
- Hidden-chapter handling.
- Tests for each section's fallback.
- Paid check: merged-against-separate quality on 20 to 30 chapters.

**Stage 5. Gatekeeper pre-checks and the continuation cache (M, 1 to 2 days). Fewer gatekeeper calls on known capabilities, and none repeated on a fight continuation.**

**Stage 6 (optional). Browser conveniences (S to M).**

- Client-side search over visible chapters.
- An advisory moderation warning.
- Dice animation.
- No call savings; UX only.

**After Stages 0 to 4** the typical turn is 4 text calls plus optional images (section 1). Stages 5 and 6 polish the worst case and the UX.

**Phase order note.** These touch Phase 1 to 6 code that already exists. They are refactors of shipped behaviour, not early work on a later phase, so the build-order rule in CLAUDE.md is not engaged.

---

## 7. Side questions

### Where would "Jev" (cheap, fast system model) fit?

Jev is `typesafe/jev-router`, labelled "Jev router (experimental)", tier `['judge']` (`lib/ai/roles.ts:45-56`).

**Where the code allows it:** only for judge-tier roles (`isModelAllowedForRole`, `roles.ts:63`). Tests reject it for embedder and narrator (`settings-actions.test.ts:421,430`; `deployment-preflight.test.ts:125`).

**Under the target set, its natural slots are:**

1. **Validator (semantic rules).** The highest call count in the worst case and a narrow classification task. This is the best fit.
2. **The moderator escalation call** if Stage 3 keeps a separate escalation.
3. **The gatekeeper, only if it passes the reasoning bar.** The build plan says "Quality matters" here (`STORYFORGE_BUILD_PLAN.md:69`), so this is the last candidate.

**Not:** the bookkeeper (bookkeeper tier, long structured output), the narrator or the embedder.

**Status:**

- Its identity as the "System One" model, its structured-output reliability, content policy, rate limits and routed price are unresolved (`docs/docs/reference/model-roles.md:92`).
- Price: **price unknown** (`scripts/bakeoff/prices.snapshot.json:89` is `null`; `model-bakeoff.ts:178` sets its rate to NaN; `scripts/bakeoff/README.md:33-35`: "endpoint identity and suitability remain unverified").

**Promotion criteria already written** (`model-roles.md:98`):

- 100% eventual schema passes;
- at least 95% known-answer agreement;
- no missed mandatory moderation blocks and no dice or secret violations;
- competitive latency and cost over three repeats;
- an eligible non-router fallback;
- an owner decision.

That bakeoff is a paid test (OD-5, OD-6). Recommendation: run it only on the validator and moderator fixtures, after Stage 1 shrinks the validator's job.

### Can the embedder run without OpenRouter?

Yes, in three ways, cheapest first:

1. **Postgres full-text search (recommended, already built).**
   - tsvector, GIN indexes and `websearch_to_tsquery` RPCs exist (`20260823000003_search_indexes.sql:15-29,50`).
   - Add `ts_rank_cd` ranking plus an entity-id overlap boost.
   - Cost: zero model calls. Quality: lexical; see section 4.
   - Postgres has no built-in BM25. `ts_rank_cd` is the in-database substitute.
   - `pg_trgm` is not enabled in any migration. Adding it would help fuzzy name matching (nicknames, typos), as a one-line `create extension` in a new migration. Supabase supports it.
2. **A local embedding model through Ollama.**
   - Needs a gateway change: `embedText` currently always calls OpenRouter (`gateway.ts:40,685`; `deployment-preflight.ts:27-28,106`).
   - Needs a vector-dimension migration and a re-embed of existing rows.
   - Fixes the latent `shouldSkipRetrieval`/gateway mismatch described in section 4.
   - Free in money; it costs local CPU and GPU, and works only where Ollama runs (it suits the local Supabase workflow, not hosted players).
3. **A hybrid.** FTS first, with optional vector re-ranking when an embedder is configured. This keeps today's quality for stories that want it and makes the default free.

---

## 8. What was not done or not verified

- No model, database, build or test commands were run (scope).
- Every call count is from reading code. The following were inferred, not traced end to end:
  - that the gatekeeper re-runs on fight continuations (`gatekeeper.ts:170-176` key includes `turn_id`);
  - that the `ollama/` embedder would fail (`retrieval-policy.ts:3-5` against `gateway.ts:685`).
- Worker job retries (stale reclaim after a crash) would add calls on top of the worst case. They were not modelled.
- Queue fan-out from `publish_chapter` was taken from the comment at `image-prompts.ts:22-26`. The SQL function was not re-read for this report.
- No prices exist anywhere in the code or docs for any role. Every cost comparison here is by call count only.

## 9. Open questions for the owner

1. OD-1 to OD-6 above.
2. Should a hidden chapter still get state extraction and a summary in the merged bookkeeper? Today it gets extraction but no image prompts.
3. Is the lexical-retrieval quality trade (OD-3) acceptable as the default, with embeddings as an opt-in?
4. Should the `ollama/` embedder mismatch be logged and fixed now (a small bug fix), or wait for Stage 2?
