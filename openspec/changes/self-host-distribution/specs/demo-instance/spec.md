## ADDED Requirements

### Requirement: Seeded fictional example story

The project SHALL include a fictional example campaign in the campaign folder format, with rules, characters, world entities and published chapters, and a `storyforge demo` command that creates a demo user and imports it. The example SHALL contain no real people's names or likenesses.

#### Scenario: Seeding the demo
- **WHEN** the operator runs `storyforge demo` on a running install
- **THEN** a demo user exists and owns a story with the example's characters, world entities and published chapters

#### Scenario: Seeding twice
- **WHEN** `storyforge demo` runs a second time
- **THEN** it does not create a duplicate story

### Requirement: Seeding makes no model calls

Seeding the demo SHALL use the deterministic importer and SHALL NOT call any model.

#### Scenario: Usage log after seeding
- **WHEN** the demo has been seeded on an install with no model keys
- **THEN** the `usage_log` table has no rows for the demo story

### Requirement: Browsable with no key

The seeded demo story SHALL be readable with no model key, model server or bridge configured.

#### Scenario: Reading without keys
- **WHEN** a person signs in as the demo user through the local mail UI on an install with no model configuration
- **THEN** they can open the story and read its chapters, characters and world

### Requirement: Playable without paid keys

A turn in the demo story SHALL be playable through at least one route that needs no paid key: a free OpenRouter account with the free preset, a local Ollama model, or the person's own Claude subscription through the bridge. With no route available, the turn SHALL fail visibly and keep its submissions for retry.

#### Scenario: Free OpenRouter route
- **WHEN** the operator sets a free OpenRouter key and selects the free preset for the demo story, and a player submits a turn
- **THEN** the turn generates and publishes a chapter at zero cost

#### Scenario: No route configured
- **WHEN** a player submits a turn and no model route is configured
- **THEN** the turn is marked failed with a clear error, and the submission is kept and can be retried after a route is configured

### Requirement: Demo content passes the guard

The example campaign SHALL pass the public-private guard, including the private term list check.

#### Scenario: Guard on the example
- **WHEN** the guard runs with the private term list on `examples/demo-campaign/`
- **THEN** it reports zero findings
