## MODIFIED Requirements

### Requirement: Post-publication prompt generation
A durable authenticated post-publication scan SHALL enqueue one prompt job per eligible chapter/revision/pipeline version, repairing missed enqueues with uniqueness and persistent scan progress. Prompt calls MUST use summarizer over public projection, only when illustration is on and cap >0, independently of digest. One Zod retry then typed failure and per-attempt usage MUST apply. Validated results and child job persistence MUST complete before prompt job is marked complete.

#### Scenario: Publication while provider down
- **WHEN** image enqueue storage, budget or provider is unavailable
- **THEN** chapter publishes/responds without awaiting any image step; repair scan later queues pending work or records skipped refusal

#### Scenario: Producer repair
- **WHEN** worker crashes after publication before enqueue
- **THEN** next scan inserts exactly one job, without publication callback dependency

#### Scenario: Prompt persistence fails
- **WHEN** validated descriptors exist but chapter update fails
- **THEN** job remains incomplete and retry reuses saved result without another text call

#### Scenario: Illustration off
- **WHEN** chapter is image-disabled or cap zero
- **THEN** no prompt text call or render occurs

### Requirement: Image prompts are genre-agnostic
Every existing and new image prompt path SHALL first strip GM notes and project only explicitly member-visible entity fields, excluding unknown visibility, private canon and GM-only rules. Empty entity_ids MUST NOT select the entire story. Prompt construction MUST use generic schema data, never genre/universe/media-type branches.

#### Scenario: No GM-only content in image prompt
- **WHEN** raw chapter/entity data contain sentinel GM note, private canon and secret field
- **THEN** intercepted text and render prompts contain none of those sources or sentinels; existing generatePrompts uses the same projection

#### Scenario: Empty touched ids
- **WHEN** chapter entity_ids is empty
- **THEN** only cleaned chapter prose is sent, never all entity records

#### Scenario: Unknown visibility
- **WHEN** schema field has no reliable public annotation
- **THEN** field is excluded before the text model receives context

### Requirement: Bounded public scene descriptors
Prompt output SHALL validate v2 proseHash/scenes with unique stable keys, bounded prompt/alt text, same-story public depicted character ids and 0 through captured cap scenes. No anchor or image digest output is required. Legacy strings MUST remain display-readable without fabricated entity ids.

#### Scenario: Foreign entity
- **WHEN** descriptor names another story entity
- **THEN** validation rejects it before reference read/render

#### Scenario: No strong scene
- **WHEN** no public scene warrants art
- **THEN** zero scenes validates and no render jobs are created

