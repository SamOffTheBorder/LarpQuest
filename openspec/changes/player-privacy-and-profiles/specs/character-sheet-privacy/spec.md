## ADDED Requirements

### Requirement: Protected storage for private sheet values
Values of fields whose schema `visibility` is `controller` SHALL be stored in `entity_private_fields`, never in `entities.data`. The table and its history table `entity_private_history` MUST have RLS created in the same migration, allowing select only to the entity's controller (while a member) and to story owners and GMs without no-peek. Clients MUST NOT write either table directly; writes SHALL go through the `set_entity_private_field` RPC.

#### Scenario: Controller reads own private value
- **WHEN** the controller of a character reads its private fields
- **THEN** the values are returned

#### Scenario: Other player cannot read
- **WHEN** a player who does not control the character queries `entity_private_fields` for it
- **THEN** no rows are returned

#### Scenario: Direct insert refused
- **WHEN** an authenticated user inserts into `entity_private_fields` directly
- **THEN** the insert is refused

### Requirement: Private values kept out of public data
A database trigger on `entities` SHALL refuse any insert or update that sets a top-level `data` key the story's pinned schema marks `controller` for that entity type. The trigger MUST read visibility from schema data and MUST NOT branch on any entity type, genre or universe name.

#### Scenario: Private key written to data
- **WHEN** a member updates an entity's `data` with a key marked `controller` in the pinned schema
- **THEN** the update fails and `data` is unchanged

### Requirement: Private changes keep append-only history without leaking values
Every private value change SHALL append an `entity_history` row whose diff names the changed key and carries no value, and an `entity_private_history` row with the old and new value linked to it. Rollback MUST write compensating rows in both tables rather than deleting rows.

#### Scenario: Redacted public history
- **WHEN** a controller changes a private field
- **THEN** the new `entity_history` row names the key and contains neither the old nor the new value

#### Scenario: Rollback compensates
- **WHEN** a private field change is rolled back
- **THEN** compensating rows with `is_reversal = true` are appended and the original rows remain

### Requirement: Owner-run move of existing values
The story owner SHALL be able to move existing `data` values for newly controller-visible fields into protected storage with a data-driven, idempotent, single-transaction operation. The operation MUST write redacted `entity_history` rows and full `entity_private_history` rows, and MUST return the list of entities whose values already appear in earlier history rows.

#### Scenario: First run moves values
- **WHEN** the owner runs the move after publishing a schema version that marks a field `controller`
- **THEN** each value is removed from `data`, inserted into `entity_private_fields`, and the exposure list is returned

#### Scenario: Second run is a no-op
- **WHEN** the move runs again with nothing left to move
- **THEN** no rows are written

#### Scenario: Failure rolls back
- **WHEN** the move fails partway through a story
- **THEN** no value is moved and the operation can be retried

### Requirement: Model-facing handling of private sheet values
The narrator SHALL receive private sheet values in a fenced GM-only block. The validator MAY receive them as constraints, and any player-visible validator text MUST pass leak redaction. The extractor MUST NOT receive them and MUST drop diffs targeting controller-visible keys. The summarizer, illustrator, embedder, gatekeeper, moderator, `voice_caster` and the Voice Lab snapshot MUST NOT receive them. `character_designer` SHALL receive them only when the requesting user can read them.

#### Scenario: Extractor diff dropped
- **WHEN** the extractor returns a diff for a controller-visible key
- **THEN** that key's change is dropped and logged, and the rest of the diff applies

#### Scenario: Snapshot excludes private values
- **WHEN** a GM builds a Voice Lab snapshot
- **THEN** no private sheet value appears in it

### Requirement: Mechanical leak flag never blocks publication
After generation, a verbatim-match check SHALL compare chapter prose against private note bodies and private sheet values using normalized spans of at least 24 characters. A match MUST add a GM-only flag naming the note id or field key and never the matched text. The check MUST NOT block, delay or reverse publication, including when it throws.

#### Scenario: Leak flagged
- **WHEN** published prose contains a private value verbatim
- **THEN** a GM-only flag naming the field key is recorded and the chapter stays published

#### Scenario: Check error
- **WHEN** the leak check throws
- **THEN** the error is logged, no flag is written and publication proceeds
