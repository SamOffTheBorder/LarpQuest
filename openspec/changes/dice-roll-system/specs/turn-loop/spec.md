## ADDED Requirements

### Requirement: Durable pre-narration resolution plan
For automatic resolution the turn loop SHALL commit one immutable plan and its entire ordered roll set after lock and Gatekeeper evaluation and before narration. The commit MUST be atomic and unique by turn, including plans with no checks, and capture config, locked-input hash, verdicts, manual references and field snapshots. At most 32 eligible character submissions and one automatic check per submission SHALL be accepted; overflow MUST fail before randomness. Concurrent commits MUST return an existing matching plan or reject mismatched inputs. Manual and free receipts MUST survive every failure independently.

#### Scenario: Narration waits for persistence
- **WHEN** eligible checks have been evaluated but the plan transaction has not committed
- **THEN** no narrator request begins and a database failure leaves the turn retryable without partial automatic rolls

#### Scenario: Failed-turn retry
- **WHEN** generation fails after a plan commits and retry begins after an entity/config edit
- **THEN** the original plan, rulings, field snapshots and faces are reused with no new Gatekeeper calls or random draws

#### Scenario: Empty plan and unknown commit status
- **WHEN** a zero-check plan commits but the response is lost
- **THEN** recovery loads it by turn id and does not mistake the empty roll list for incomplete evaluation

### Requirement: Required binding facts and entity-state separation
Context assembly SHALL include graded binding receipts and effective overrides as required current-turn facts, retaining them through history trimming and raising ContextBudgetError if required facts cannot fit. It MUST exclude free rolls from bindings and instruct against revealing hidden mechanics. Effective overrides MUST be captured once per generation invocation. Dice MUST NOT mutate entity data; consequences SHALL flow through normal post-publication extraction and entity_history, including compensating history on rollback.

#### Scenario: Budget pressure
- **WHEN** roll bindings and other required facts exceed context capacity after optional history is dropped
- **THEN** generation fails explicitly and all roll receipts remain intact

#### Scenario: Extraction failure after consequence
- **WHEN** a published exchange implies a resource cost but extraction fails
- **THEN** the chapter and roll persist, extraction queues for retry, and dice do not apply a separate state change

### Requirement: One committed exchange per player choice
Automatic resolution SHALL use one plan per submitted-action turn and MUST NOT resolve future choices or entire encounters without input. Setup before the first blow SHALL pause for submitted intent; after a resolved exchange narration SHALL stop at a meaningful next decision. For models whose resolved interface requires exchange input, automatic fight continuation MUST yield to the normal next open turn instead of generating from system text. The none model MUST retain existing continuation behavior. The orchestration MUST invoke model capabilities without branching on model slug or fictional categories.

#### Scenario: Fight pauses before a new attack
- **WHEN** the chapter reaches a new player decision after resolving the submitted exchange
- **THEN** no roll is created for the next exchange and players submit before its plan is built

#### Scenario: Automatic continuation marker
- **WHEN** a dice-enabled narrator emits a turning-point marker
- **THEN** it does not trigger a system-generated exchange and a new roll plan waits for player submissions
