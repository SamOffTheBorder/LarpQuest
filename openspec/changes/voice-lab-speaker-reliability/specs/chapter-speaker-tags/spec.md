## ADDED Requirements

### Requirement: Per-line speaker tags
Chapter generation SHALL produce a speaker tag for each dialogue line, parsed through a Zod schema before storage.

#### Scenario: Valid tags
- **WHEN** generation returns tags matching the schema
- **THEN** they are stored with the chapter

#### Scenario: Invalid tags
- **WHEN** parsing fails
- **THEN** the call retries once with the error appended, then raises a typed error without blocking publication

### Requirement: Voice Lab reads tags first
The Voice Lab SHALL use stored speaker tags before any heuristic attribution.

#### Scenario: Chapter with tags
- **WHEN** a chapter has stored tags
- **THEN** each tagged line uses its tagged speaker

#### Scenario: Chapter without tags
- **WHEN** a chapter has no tags
- **THEN** the Voice Lab falls back to its existing attribution
