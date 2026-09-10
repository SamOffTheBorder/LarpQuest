## ADDED Requirements

### Requirement: Live generation timing feedback
While a viewer is connected to a chapter-generation stream, the turn interface SHALL display elapsed writing time and an explicitly labelled estimated remaining time. The estimate MUST be advisory, MUST NOT change turn state or impose a timeout, and MUST update or become unavailable rather than presenting a completed time as a guarantee.

#### Scenario: Generation starts with prior timing history
- **WHEN** generation begins for a story with recorded completed generation durations
- **THEN** the interface starts an elapsed timer and presents an estimated remaining time derived from the story's recent completed runs

#### Scenario: Generation starts without history
- **WHEN** generation begins before the story has a completed duration record
- **THEN** the interface shows elapsed time and a clearly advisory initial estimate that can be refined from streamed prose rather than claiming an exact completion time

#### Scenario: Generation fails
- **WHEN** the generation stream reports an error or closes before publication
- **THEN** the live timer stops, the error remains visible through the existing retry flow, and no completed duration is displayed as if a chapter had been written

### Requirement: Completed generation duration display
A published chapter with a recorded narrator-generation duration SHALL display its completed writing time in the chapter reading flow. A legacy, imported, or otherwise unmeasured chapter with no duration MUST remain readable without a fabricated value.

#### Scenario: Measured chapter is published
- **WHEN** a successful generation records a completed duration for its published chapter
- **THEN** the chapter card displays that total writing time after refresh

#### Scenario: Existing chapter has no measurement
- **WHEN** a chapter predates duration recording or was imported without a narrator generation
- **THEN** the chapter card omits the completed-time value and otherwise renders normally

