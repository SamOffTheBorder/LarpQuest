## MODIFIED Requirements

### Requirement: Illustrator model role
Illustrator SHALL resolve role override then artist tier then versioned default and mean renderer only. All image-prompt text SHALL declare summarizer in an independent public-projection call owned by image-generation-expansion, only when illustration is on. Digest MUST NOT produce image prompts; no image enqueue depends on digest.

#### Scenario: Image override
- **WHEN** illustrator override and artist tier coexist
- **THEN** renderer uses explicit role override

#### Scenario: Prompt text role
- **WHEN** image prompts are generated
- **THEN** text resolves summarizer, never illustrator/artist and never digest

#### Scenario: Illustration off
- **WHEN** chapter is published with illustration off
- **THEN** zero image-prompt text or renderer calls run

### Requirement: Post-publish image prompt generation
The sibling image change SHALL own durable image producer, claims, privacy projection, descriptors and retry/persistence ordering independently of digest. Prompt/image work MUST NOT delay publication or affect successful summaries. Existing legacy text workers MUST use the same safe public projection and summarizer attribution after migration.

#### Scenario: Independent image failure
- **WHEN** prompt worker fails while digest succeeds
- **THEN** summary remains ready and chapter stays published; only unfinished image work is retryable

