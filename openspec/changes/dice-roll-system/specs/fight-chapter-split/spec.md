## MODIFIED Requirements

### Requirement: Automatic continuation after a turning-point publish
When a chapter publishes whose prose carried the turning-point marker (stripped before persistence, per the Action mode requirement), the system SHALL consult the resolved resolution interface's exchange-input capability. If fresh exchange input is not required, the system SHALL automatically create, lock, and generate a second turn that resumes the same fight, without requiring a new submission from any player. This second turn's generation MUST always produce a complete resolution and MUST never itself be eligible to split. If fresh exchange input is required, the system MUST preserve the published chapter and yield to the normal next open turn for player submissions instead of copying submissions or generating a new exchange. The caller MUST NOT branch on resolution-model slug, genre, universe or media type. The none model MUST preserve existing automatic continuation behavior.

#### Scenario: Chapter 1 publishes and chapter 2 is generated automatically
- **WHEN** a chapter publishes whose narration carried the turning-point marker and the resolved interface does not require fresh exchange input
- **THEN** a new turn is created referencing the published chapter via continues_chapter_id, its submissions are copied forward from the original turn's submissions, and generation begins immediately without any player action

#### Scenario: Continuation chapter records the link back to chapter 1
- **WHEN** the automatic continuation turn's chapter publishes
- **THEN** that chapter's continues_chapter_id references chapter 1's id

#### Scenario: Continuation resolves the fight
- **WHEN** an automatic continuation turn generates its chapter
- **THEN** the resulting chapter is a complete resolution, not another turning point, per the continuation-turn-cannot-split-again requirement

#### Scenario: Dice exchange needs a choice
- **WHEN** a turning-point chapter publishes with a resolved interface requiring fresh exchange input
- **THEN** it remains published, no automatic continuation or future roll is created, and player submissions on the next normal open turn precede the next exchange plan
