## ADDED Requirements

### Requirement: Retrieval mode is a per-story pass

The system SHALL resolve retrieval through `model_config.passes.retrieval` with the values `fts`, `vector` and `hybrid`, using a dispatch table rather than a branch chain. New stories MUST be created with `fts`. A story with no key SHALL use `vector` when the embedder is usable, and `fts` otherwise.

#### Scenario: New story uses FTS

- **WHEN** a story is created without choosing a retrieval mode
- **THEN** the stored `passes.retrieval` is `fts` and turns make no query embedding call

#### Scenario: Old story keeps vectors

- **WHEN** a story with no retrieval key has a routable OpenRouter embedder
- **THEN** retrieval uses vector similarity as before

### Requirement: Lexical retrieval ranks by text, entities and recency

FTS retrieval SHALL call the service-role RPC `match_summaries_fts`, which ranks chapter and arc summaries by full-text match, overlap with the turn's entity ids, and recency. It MUST exclude rolled-back chapters and hidden chapters. It MUST make no model call. Its execute grant MUST be revoked from `public`, `anon` and `authenticated`.

#### Scenario: Entity overlap without word match

- **WHEN** a past chapter shares an entity id with the current submissions but no query words
- **THEN** that chapter may be returned with the entity-overlap boost

#### Scenario: Hidden chapter excluded

- **WHEN** a matching chapter has `hidden_at` set
- **THEN** it is not returned

#### Scenario: RPC error

- **WHEN** the FTS RPC returns an error
- **THEN** the error is logged and the turn continues with no retrieved summaries

### Requirement: Only routable embedders count as usable

The retrieval policy and the deployment preflight MUST treat an embedder as usable only when the embedding gateway can route it. An `ollama/` or `agy/` embedder MUST be reported as unusable. When the embedder is unusable, `vector` SHALL fall back to `fts`. The settings action MUST reject saving an `ollama/` or `agy/` embedder.

#### Scenario: Ollama embedder configured

- **WHEN** a story's embedder is `ollama/nomic-embed-text` and retrieval is `vector`
- **THEN** retrieval falls back to FTS, one warning is logged, and no OpenRouter embedding request is made

#### Scenario: Settings rejects agy embedder

- **WHEN** an owner tries to save an `agy/` embedder
- **THEN** the action returns an error and `model_config` is unchanged

### Requirement: Chapter summaries persist without embeddings

Chapter memory generation SHALL persist the summary with a null embedding, and mark memory complete, when embedding fails or is skipped. When retrieval is `fts` or the embedder is unusable, the system MUST NOT make the embedding call. Every billed call, including a failed embedding, MUST still write its `usage_log` row.

#### Scenario: Embedding fails after a paid summary

- **WHEN** the summarizer succeeds and the embedding call throws
- **THEN** `chapters.summary` is written, the embedding stays null and `memory_status` is `complete`

#### Scenario: FTS story skips embedding

- **WHEN** a chapter's memory is generated for a story with retrieval `fts`
- **THEN** no embedding call is made

### Requirement: Arc summaries are built in code for FTS stories

When retrieval is `fts`, arc compaction SHALL build the arc summary in code from the stored chapter summaries. It parses each chapter's first line and its `Changed:` line, prefixes each with its chapter number, removes duplicate change clauses, and truncates to a fixed character budget, keeping the latest chapters. It MUST make no summarizer or embedding call, and SHALL insert the arc with a null embedding. A chapter summary that cannot be parsed SHALL contribute its first 300 characters.

#### Scenario: Twelve chapters compacted without a model

- **WHEN** an FTS story reaches the arc boundary
- **THEN** an `arc_summaries` row is inserted from code-built text and no model call is recorded

#### Scenario: Vector story unchanged

- **WHEN** a story with retrieval `vector` reaches the arc boundary
- **THEN** arc compaction uses the summarizer and embedder as before
