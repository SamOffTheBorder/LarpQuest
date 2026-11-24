## ADDED Requirements

### Requirement: Imported chapters disclose absent validation
The Consistency page SHALL distinguish imported chapters that were never validated, other unevaluated chapters, and evaluated chapters with no issues. Import attribution SHALL use preserved source provenance; the page MUST NOT invent validation reports.

#### Scenario: Imported chapters lack reports
- **WHEN** a chapter from the preserved imported transcript has no validation report
- **THEN** the page explicitly states that it was imported and never validated

#### Scenario: Evaluated clean chapter
- **WHEN** a chapter has an evaluated empty report
- **THEN** the page identifies it as evaluated with no issues

## Model complexity

Carry forward the proposal's Builder and independent reviewer allocation.
