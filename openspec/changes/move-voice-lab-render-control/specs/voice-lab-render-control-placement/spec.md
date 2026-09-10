## ADDED Requirements

### Requirement: Manual render control precedes chapter prose

StoryForge SHALL render the existing manual Voice Lab render control above a
published chapter's prose whenever that control is available.

#### Scenario: GM views a manually rendered chapter

- **WHEN** a GM has selected Manual Voice Lab mode and opens a story with a
  published chapter
- **THEN** the chapter's Render with Voice Lab action appears before its prose

#### Scenario: Manual control is unavailable

- **WHEN** the current member is not a GM or Manual Voice Lab mode is not
  selected
- **THEN** no render action is shown above the chapter prose
