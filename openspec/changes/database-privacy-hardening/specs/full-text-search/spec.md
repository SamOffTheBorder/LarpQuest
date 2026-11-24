## ADDED Requirements

### Requirement: GM-note paragraphs are never indexed or returned
The chapter search vector MUST be built from chapter prose with GM-note paragraphs removed. A GM-note paragraph is a paragraph that, after trimming, starts with a bold lead-in of the form `**GM note...:**` (case-insensitive). The database function that removes them SHALL split paragraphs the same way the application's GM-note parser does. `search_story` MUST NOT return a chapter whose only match is inside a GM-note paragraph, and its chapter snippet MUST NOT contain GM-note text. `search_story` SHALL authorize callers through a granted helper, never through `is_story_member`, `is_story_owner` or `is_story_role`.

#### Scenario: Term only in a GM note
- **WHEN** a player searches a story for a term that appears in a chapter only inside a GM-note paragraph
- **THEN** that chapter is not returned

#### Scenario: Term in ordinary prose
- **WHEN** a player searches for a term that appears in an ordinary paragraph of a visible chapter
- **THEN** the chapter is returned and its snippet contains no GM-note text

#### Scenario: Hidden chapter still excluded
- **WHEN** a member searches for a term that appears only in a hidden, archived or rolled-back chapter
- **THEN** no result is returned for that chapter

#### Scenario: Non-member refused
- **WHEN** a signed-in user who is not a member of the story calls `search_story`
- **THEN** the call raises an error and returns no rows

#### Scenario: Function and parser agree
- **WHEN** the shared synthetic fixtures are run through both the database strip function and the application's `stripGmNotes`
- **THEN** both produce the same text for every fixture, or the difference is recorded as a known parity gap in the slice's done note
