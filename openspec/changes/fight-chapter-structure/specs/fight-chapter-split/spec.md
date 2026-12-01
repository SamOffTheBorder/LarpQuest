## MODIFIED Requirements

### Requirement: Turning-point signal for 1v1 action turns
When a turn in `action` mode has at most one distinct submitting entity, the turn is not itself a continuation, and the story's combat pause value allows an automatic continuation, the narrator SHALL be instructed that it may end its streamed prose with an exact turning-point marker line if and only if the submission resolves into a one-on-one fight against any single other established character — a player character, an NPC, or any other entity already established in the story, whether or not that character submitted anything this turn — and it is signaling a turning point rather than a full resolution. Whether a combat pause value allows an automatic continuation MUST be resolved through a table keyed by the value: `never` and `turning_point` allow it, `before_first_blow` and `opening_call` do not, and an unregistered value resolves as the default value `turning_point` does. When a turn's submissions come from two or more distinct entities, or the turn is itself already a continuation (per `continues_chapter_id`), or the story's combat pause value does not allow an automatic continuation, `action` mode's prompt MUST NOT mention the marker, and `generateTurn` MUST treat any occurrence of the marker in the resulting prose as absent — stripped without triggering a turning point — regardless of what the model emitted.

#### Scenario: Eligible single-submitter turn may signal a turning point against any established character
- **WHEN** a turn in `action` mode has at most one distinct submitting entity, the story's combat pause value allows an automatic continuation, and the model judges the submission resolves into a one-on-one fight against any established character — including one that submitted nothing this turn — that has reached a dramatic turning point rather than a resolution
- **THEN** the narrator's streamed prose ends with the turning-point marker

#### Scenario: Two or more distinct submitting entities cannot signal a turning point
- **WHEN** a turn in `action` mode has submissions from two or more distinct entities
- **THEN** the prompt does not mention the turning-point marker, and `generateTurn` treats the turn as producing a complete chapter regardless of what appears in the model's raw output

#### Scenario: A continuation turn cannot split again
- **WHEN** a turn has `continues_chapter_id` set, indicating it is itself a continuation
- **THEN** the prompt does not mention the turning-point marker, and any occurrence of the marker in the resulting prose is stripped and ignored

#### Scenario: A player-steered pause value never offers the marker
- **WHEN** a single-submitter, non-continuation turn in `action` mode runs on a story whose combat pause value is `before_first_blow` or `opening_call`
- **THEN** the prompt does not mention the turning-point marker, and any occurrence of the marker in the resulting prose is stripped without generating a continuation, so the fight's next step waits for player input

#### Scenario: Auto-split eligibility is unchanged for never and turning_point
- **WHEN** a single-submitter, non-continuation turn in `action` mode runs on a story whose combat pause value is `never`, `turning_point`, or an unregistered value
- **THEN** the turn is eligible for the turning-point marker exactly as it was before this change
