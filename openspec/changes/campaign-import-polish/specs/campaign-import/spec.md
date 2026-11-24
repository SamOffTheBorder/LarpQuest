## ADDED Requirements

### Requirement: Imported chapter bookkeeping
The importer SHALL advance `stories.current_turn` to cover each intended chapter number before inserting that chapter, ending at the highest backfilled chapter number and SHALL mark each successfully replayed chapter's extraction complete. It MUST leave memory processing unchanged and MUST NOT enqueue model work.

#### Scenario: Imported story can continue
- **WHEN** chapters numbered 2 and 7 are imported successfully
- **THEN** the story's current turn is 7 and both chapters have complete extraction status without memory jobs

#### Scenario: Counter update fails before insertion
- **WHEN** advancing the imported chapter counter fails
- **THEN** no chapter is inserted and a subsequent retry can succeed

#### Scenario: Chapter insertion fails after counter advancement
- **WHEN** chapter insertion fails after advancing the counter
- **THEN** the counter still covers every inserted chapter and a retry against an otherwise empty story succeeds with the counter covering the highest imported chapter

#### Scenario: Replay fails
- **WHEN** replay fails after inserting a chapter
- **THEN** the chapter is not marked extraction complete and the turn counter still covers its inserted number

### Requirement: Named reference entities
The importer SHALL discover named bold definition bullets, recognized roster table rows and named entity headings, preserving their descriptions. It SHALL exclude warning and section-note headings, split paired people joined by ampersand, and type named groups as factions without campaign-name conditionals.

The importer SHALL merge explicit character aliases and unique single-token character prefixes across source files, preserve the longer description and alias names, and list every merge with its source paths in the dry run. Ambiguous prefixes MUST remain separate.

#### Scenario: Unique short name across files
- **WHEN** a single-token character name has exactly one fuller character name starting with that token followed by a space across all imported sources
- **THEN** it merges under the fuller name with the longer description and the dry run lists both names and source paths

#### Scenario: Ambiguous short name
- **WHEN** multiple fuller character names match a single-token prefix
- **THEN** the short entry stays separate

#### Scenario: Explicit character aliases
- **WHEN** character names use A / B, A (as "B"), or A ("B") and another source names either alias
- **THEN** they yield one entity under the first explicit name, retain aliases in the description, and report every merge

#### Scenario: Named bullets and rows
- **WHEN** a locations file contains a bold named bullet and a Place/Notes table
- **THEN** the named entries become location entities with source descriptions

#### Scenario: Notes and paired people
- **WHEN** a source contains a warning heading, an A & B character row, and a named group row
- **THEN** the warning is skipped, A and B become separate characters, and the group becomes a faction

### Requirement: Sectioned campaign rules
The importer SHALL create one user/warn rule per level-two rule-file section, falling back to the whole document without such sections. It SHALL also read optional root `canon-exceptions.md` and create one rule per numbered exception without writing `canon_exceptions` overrides. Rule IDs MUST be stable, unique and derived from file and heading; Markdown content MUST be preserved.

The importer MUST drop explicitly marked private Markdown blocks from every persisted or player-readable rules sink using the shared entity-sheet filter, including canon compression inputs and source archives. It SHALL report removal counts and safe section identifiers without private text and SHALL emit no empty section rule.

#### Scenario: Private source blocks
- **WHEN** rules or canon exceptions contain explicitly private headings, list items, paragraphs or bold labels
- **THEN** a shared Markdown block filter excludes private content from checks, canon source bundles, archive and dry-run text; empty sections emit no rule; the report lists a removal count and safe source/section identifiers only

#### Scenario: Audience contrast label
- **WHEN** a label contrasts player-facing versus private audiences followed by separate public and private list items
- **THEN** the public item survives while the private item and contrast label are dropped

#### Scenario: Sections and numbered exceptions
- **WHEN** two rule sections and three numbered root canon exceptions are supplied
- **THEN** two user/warn rules and three user/block exception rules are created with readable headings and unique stable IDs

#### Scenario: Heading syntax in a fenced example
- **WHEN** a rule section contains a fenced Markdown example with level-two headings
- **THEN** the example remains part of the enclosing section rather than becoming another rule

## Model complexity

Use the proposal's Builder/test allocation and independent Codex B review, with no paid calls.

### Requirement: Structural aggregate exclusion
The importer SHALL drop aggregate labels only with structural evidence: listed same-type entities exist as separate blocks, or the label heads same-type child entries. It MUST retain ambiguous candidates and list them under possible aggregate, kept with source paths. It MUST report dropped aggregates with source paths and reasons and retain factions whose rosters contain character members.

#### Scenario: List-shaped name
- **WHEN** a list-shaped name enumerates same-type entities that exist as their own blocks
- **THEN** it is skipped as an aggregate with a source path and reason

#### Scenario: Same-type roster
- **WHEN** a heading introduces a roster of the same entity type or a label literally enumerates separately defined same-type entries
- **THEN** the label is skipped and the roster entries remain

#### Scenario: Faction member roster
- **WHEN** a faction heading contains a character-member table
- **THEN** both the faction and its character members remain entities

#### Scenario: Ambiguous counted name or collection
- **WHEN** a counted name has a comma list without independently defined same-type entries, or a collection has only prose evidence
- **THEN** it stays an entity and appears under possible aggregate, kept with its source path; no name-based exception is used
