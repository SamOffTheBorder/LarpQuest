## ADDED Requirements

### Requirement: GM notes recognized in chapter prose

A GM note SHALL be recognized in a chapter's prose as a paragraph that begins with a bold `GM note` lead-in (matching, case-insensitively, `**GM note … :**` at the start of a paragraph) and runs to the end of that paragraph. A chapter MAY contain zero or more GM notes, at the top (before the first `## ` section heading) or between sections (immediately before a `## ` heading). Recognition MUST be a pure function of the prose string.

#### Scenario: Note at the chapter top

- **WHEN** a chapter's prose opens with a `**GM note on this chapter's shape:** …` paragraph before any `## ` heading
- **THEN** it is recognized as one GM note anchored to the top of the chapter

#### Scenario: Note between sections

- **WHEN** a `**GM note …:**` paragraph appears immediately before a `## ` section heading, later in the prose
- **THEN** it is recognized as one GM note anchored just before that heading

#### Scenario: No notes

- **WHEN** a chapter's prose contains no `**GM note …:**` paragraph
- **THEN** recognition returns no notes and the prose is unchanged

#### Scenario: Multiple notes

- **WHEN** a chapter's prose contains a top note and a mid-section note
- **THEN** both are recognized, each anchored to its own position

### Requirement: GM notes rendered as owner/GM-only anchored asides

When a chapter is rendered for a user holding role `owner` or `gm`, each recognized GM note SHALL be removed from the main prose and rendered, at the position it occupied, as a collapsed disclosure labelled "GM note" that expands to show the note text inline. When a chapter is rendered for any other member, or in the public share view or an export, the recognized GM notes MUST be removed from the prose and MUST NOT be shown or indicated in any form.

#### Scenario: Owner reads a chapter with a GM note

- **WHEN** an owner or GM views a chapter that has a GM note
- **THEN** the main prose does not contain the note text, and a collapsed "GM note" disclosure appears at the note's anchor position, expandable to reveal the text

#### Scenario: Player reads the same chapter

- **WHEN** a member holding role `player` or `spectator` views that chapter
- **THEN** the main prose does not contain the note text and no disclosure or placeholder is shown

#### Scenario: Shared or exported chapter

- **WHEN** a chapter with a GM note is served through the public share view or included in an export
- **THEN** the note text is absent and nothing marks where it was

### Requirement: GM notes excluded from generation context

A chapter's prose SHALL have its recognized GM notes stripped before that prose is supplied to any model — the Narrator's recent-chapters context, a baseline regeneration, a chapter revision, and chapter summarization. A GM note MUST NOT influence any generated content. `chapters.prose` in storage is unchanged; the strip is applied at the point prose is handed to a model.

#### Scenario: Recent chapter feeds the Narrator

- **WHEN** a chapter containing a GM note is included in the Narrator's recent-chapters context for a later turn
- **THEN** the prose supplied to the Narrator for that chapter does not contain the GM note text

#### Scenario: Chapter revision

- **WHEN** a chapter with a GM note is revised by the narrator
- **THEN** the context assembled for the revision does not contain the GM note text

#### Scenario: Stored prose is untouched

- **WHEN** GM notes are stripped for a model call
- **THEN** the `chapters.prose` row is not modified and the note remains recoverable from storage
