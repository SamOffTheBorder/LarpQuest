## ADDED Requirements

### Requirement: Retrieval mode is a per-story pass

The system SHALL resolve retrieval through `model_config.passes.retrieval` with the values `fts`, `vector` and `hybrid`, using a dispatch table rather than a branch chain. A story with no `passes.retrieval` key SHALL resolve to `vector`, which is today's path including the existing retrieval skip. Setting `fts` as the default for newly created stories is a separate, gated step (task 2.8) and MUST NOT ship before the slice-2 measurement or owner decision 8 approves it. No existing story's `model_config` MUST be rewritten to set a retrieval value.

#### Scenario: Story with no key keeps today's path

- **WHEN** a story with no `passes.retrieval` key and a routable OpenRouter embedder runs a turn
- **THEN** retrieval embeds the query and uses vector similarity exactly as before

#### Scenario: New story default after approval

- **WHEN** task 2.8 has shipped and a story is created without choosing a retrieval mode
- **THEN** the stored `passes.retrieval` is `fts` and turns make no query embedding call

#### Scenario: Default not yet approved

- **WHEN** task 2.8 has not shipped and a story is created without choosing a retrieval mode
- **THEN** no `passes.retrieval` key is stored and the story resolves to `vector`

### Requirement: Retrieval excludes non-live chapters

Every retrieval mode SHALL exclude non-live material using the single live-chapter definition in `apps/web/src/lib/memory/live-chapters.ts`: a chapter is live only when `hidden_at`, `archived_at` and `rolled_back_at` are all null. A chapter summary MUST NOT be returned when that chapter, or any chapter of the same story with the same turn number, is non-live. An arc summary MUST NOT be returned when its chapter range contains any non-live chapter. The full-text RPC SHALL apply this inside SQL, and the application SHALL keep its post-filter as defence in depth. This is a decided requirement, not an owner option.

#### Scenario: Hidden chapter excluded

- **WHEN** a chapter whose summary matches the query has `hidden_at` set
- **THEN** it is not returned by `match_summaries_fts` or by the application

#### Scenario: Archived chapter excluded

- **WHEN** a chapter whose summary matches the query has `archived_at` set
- **THEN** it is not returned

#### Scenario: Rolled-back chapter excluded

- **WHEN** a chapter whose summary matches the query has `rolled_back_at` set
- **THEN** it is not returned

#### Scenario: Arc touching a non-live chapter excluded

- **WHEN** an arc summary spans chapters 13 to 24 and chapter 17 is hidden
- **THEN** that arc summary is not returned in any retrieval mode

### Requirement: Lexical retrieval ranks summaries without a model call

FTS retrieval SHALL call the service-role RPC `match_summaries_fts`, which ranks live chapter summaries and live arc summaries by full-text match, overlap with the turn's entity ids, and recency. It MUST match only on summary text (`chapters.summary_search_vector` and `arc_summaries.search_vector`) and MUST NOT match on `chapters.search_vector`, because that vector includes prose that can hold GM notes. The FTS path MUST NOT call `embedText` and MUST make no model call. The RPC's execute grant MUST be revoked from `public`, `anon` and `authenticated` and granted to `service_role`, and the caller MUST pass a story id it has already authorized for the acting user. Ties in score SHALL be broken by the higher `to_chapter`, then chapter before arc.

#### Scenario: Entity overlap without word match

- **WHEN** a live past chapter shares an entity id with the current submissions but no query words
- **THEN** that chapter may be returned with the entity-overlap boost

#### Scenario: No embedding call on the FTS path

- **WHEN** a story with retrieval `fts` runs a turn
- **THEN** `embedText` is not called and no `usage_log` row with the `embedder` role is written for retrieval

#### Scenario: GM note in prose does not match

- **WHEN** a query word appears only inside a chapter's GM note in its prose and not in its summary
- **THEN** that chapter is not returned by text match

#### Scenario: RPC error

- **WHEN** the FTS RPC returns an error
- **THEN** retrieval throws, the turn pipeline catches and logs it, and the turn continues with no retrieved summaries

### Requirement: Hybrid retrieval merges by reciprocal rank

When retrieval is `hybrid` and the embedder is usable, the system SHALL fetch `k * 3` candidates from each of the FTS and vector paths, merge them by reciprocal rank fusion with constant 60, break ties by the higher `to_chapter` then chapter before arc, apply the live-chapter post-filter to the merged list, and return the top `k`. When the embedder is unusable, `hybrid` SHALL run as `fts`.

#### Scenario: Same chapter on both sides

- **WHEN** a chapter is rank 1 in FTS and rank 3 in vector results
- **THEN** its fused score is 1/61 + 1/63 and it appears once

#### Scenario: Hybrid without a usable embedder

- **WHEN** a hybrid story's embedder is unusable
- **THEN** retrieval runs the FTS path only and makes no embedding call

### Requirement: Only routable embedders count as usable

The retrieval policy and the deployment preflight MUST treat an embedder as usable only when the embedding gateway can route it. An embedder with the `ollama/`, `agy/` or `claude-code/` prefix MUST be reported as unusable. The settings action MUST reject saving such an embedder only when the submitted embedder differs from the stored one, so saving an unrelated setting on an existing story is not blocked. What an existing story with an unusable embedder sees at turn time is owner decision 5; until it is decided, the routing check MUST NOT be wired into the turn path (task 2.3b).

#### Scenario: Ollama embedder is unusable

- **WHEN** the routing check is given `ollama/nomic-embed-text`
- **THEN** it reports the embedder as unusable

#### Scenario: Claude Code embedder is unusable

- **WHEN** the routing check is given an embedder starting with `claude-code/`
- **THEN** it reports the embedder as unusable

#### Scenario: Settings rejects a newly chosen agy embedder

- **WHEN** an owner changes the embedder to an `agy/` model and saves
- **THEN** the action returns an error and `model_config` is unchanged

#### Scenario: Unrelated save is not blocked

- **WHEN** a story already stores an `ollama/` embedder and the owner saves a different setting without touching the embedder
- **THEN** the save succeeds

### Requirement: Switching retrieval mode does not backfill embeddings

Changing a story's retrieval mode MUST NOT trigger a backfill of chapter or arc embeddings. Rows written while a story used `fts` keep a null embedding; vector retrieval over them returns only rows that have embeddings. Whether to offer a backfill is owner decision 6.

#### Scenario: FTS story switched to vector

- **WHEN** an owner switches a story from `fts` to `vector`
- **THEN** no embedding calls are made at switch time and earlier rows with null embeddings are not returned by vector match

### Requirement: Chapter summaries persist without embeddings

Chapter memory generation SHALL persist the summary with a null embedding, and mark memory complete, when embedding fails or is skipped. `MemoryOutcome.embedding` SHALL be typed `number[] | null`. When retrieval is `fts` or the embedder is unusable, the system MUST NOT make the embedding call. Every billed call, including a failed embedding, MUST still write its `usage_log` row.

#### Scenario: Embedding fails after a paid summary

- **WHEN** the summarizer succeeds and the embedding call throws
- **THEN** `chapters.summary` is written, the embedding stays null and `memory_status` is `complete`

#### Scenario: FTS story skips embedding

- **WHEN** a chapter's memory is generated for a story with retrieval `fts`
- **THEN** no embedding call is made

### Requirement: Arc summaries are built in code for FTS stories

When retrieval is `fts`, arc compaction SHALL build the arc summary in code from the stored live chapter summaries. It parses each chapter's first line and its `Changed:` line, prefixes each with its chapter number, removes duplicate change clauses, and truncates to a 2400-character budget, keeping the latest chapters. A chapter summary that cannot be parsed SHALL contribute its first 300 characters with whitespace collapsed, counted within the same budget. It MUST make no summarizer or embedding call, and SHALL insert the arc with a null embedding.

#### Scenario: Twelve chapters compacted without a model

- **WHEN** an FTS story with 50 or more live chapters reaches the arc boundary
- **THEN** an `arc_summaries` row is inserted from code-built text and no model call is recorded

#### Scenario: Unparseable summary

- **WHEN** a chapter summary has no `Changed:` line and a 900-character first line
- **THEN** it contributes its first 300 characters, whitespace collapsed, and the total stays within 2400 characters

#### Scenario: Vector story unchanged

- **WHEN** a story with retrieval `vector` reaches the arc boundary
- **THEN** arc compaction uses the summarizer and embedder as before

### Requirement: Vector RPC live filtering is a separate reviewed step

Moving the live-chapter filter into `match_chapter_summaries` and `match_arc_summaries` (draft `drafts/match_summaries_live_only.sql`) SHALL ship only as its own task after owner decision 7 and a different-model review, because it changes which summaries existing vector stories receive. The migration MUST keep both signatures and return types, re-assert the revoke from `public`, `anon` and `authenticated` and the grant to `service_role`, and the application post-filter MUST stay in place.

#### Scenario: Top-K over live rows

- **WHEN** the migration is applied and 10 of a story's 15 nearest chapter summaries are hidden
- **THEN** `match_chapter_summaries` with a count of 15 returns up to 15 live rows instead of 5
