## ADDED Requirements

### Requirement: Complete campaign rules corpus is imported
Before an import writes any campaign data, the importer SHALL read every Markdown file below the source campaign's `rules/` directory, preserving each normalized relative path and original content in the canon-bible input. It MUST derive a deterministic validation rule from every imported rule file and pass both the complete canon-bible input and the complete validation-rule array through the normal universe-version creation path. The importer itself MUST remain free of AI calls; existing universe-version canon compression remains the only model work and continues to use the `summarizer` role with Zod-validated output.

#### Scenario: NarutoLarp rule corpus is complete
- **WHEN** the NarutoLarp campaign is imported
- **THEN** its canon-bible input and validation rules include `rules/universe.md`, `rules/house-rules.md`, `rules/progression.md`, and `rules/chakra-tracking.md`

#### Scenario: Nested campaign rule file is discovered
- **WHEN** a campaign rules directory contains a Markdown file in a nested subdirectory
- **THEN** the importer includes that file under its normalized relative path in the canon-bible input and creates its deterministic validation rule

#### Scenario: Rule source is unreadable
- **WHEN** the required rules directory or any discovered Markdown rule file cannot be read
- **THEN** the import fails before creating or changing a story, universe, entity, chapter, or entity-history row, naming the source path that could not be read

#### Scenario: Rule corpus is reviewable without a model
- **WHEN** an import parses its campaign rule files
- **THEN** the path/content inventory and validation rules are deterministic from the files, with no importer model request or heuristic omission

