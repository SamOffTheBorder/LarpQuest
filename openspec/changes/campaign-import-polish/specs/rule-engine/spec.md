## ADDED Requirements

### Requirement: Readable rule reference
The story Rules page SHALL render rule checks using the safe narrative Markdown renderer, including legible GFM tables, lists, emphasis and headings. It SHALL use a source section heading as a visible title where present and retain rule IDs and severity metadata.

#### Scenario: Campaign section has a table
- **WHEN** a rule check contains a section heading, table and bulleted list
- **THEN** the heading is visible as the rule title and the table and list render as styled HTML

#### Scenario: Imported private content is absent from member-visible references
- **WHEN** imported rules or canon-exception sources contain explicitly private Markdown blocks
- **THEN** both rule checks and the canon bible shown to members contain only the filtered source text

## Model complexity

Carry forward the proposal's Builder and independent reviewer allocation.

### Requirement: Imported severity by source
Imported numbered canon exceptions SHALL block generation; ordinary rule-file sections SHALL warn. The dry-run report MUST preserve rule visibility and count rules per severity and per visibility, treating absent visibility as members.

#### Scenario: Mixed rule sources
- **WHEN** two ordinary sections and one numbered exception are imported
- **THEN** the report lists two warn/member rules and one block/GM rule, with counts per severity and per visibility
