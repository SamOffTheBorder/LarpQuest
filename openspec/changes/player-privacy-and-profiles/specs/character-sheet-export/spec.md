## ADDED Requirements

### Requirement: Single character-sheet export
A story member SHALL be able to download one entity's sheet as Markdown or JSON from the entity page. The export MUST be built with the user-scoped database client so RLS decides which values are included. The response MUST be an attachment with `Cache-Control: no-store`. A non-member or share-link viewer MUST receive 404.

#### Scenario: Markdown export
- **WHEN** a member requests `format=markdown` for a readable entity
- **THEN** a Markdown file with fields in schema order and their labels is downloaded

#### Scenario: Non-member
- **WHEN** a non-member requests the export
- **THEN** the route returns 404

### Requirement: Stable JSON contract
The JSON export SHALL have `format: "storyforge.character-sheet"` and `version: 1`, and MUST be parsed through the `characterSheetExportV1` Zod schema before it is returned.

#### Scenario: JSON validated
- **WHEN** a member requests `format=json`
- **THEN** the body parses against `characterSheetExportV1`

### Requirement: Private sections in exports
Private sheet values SHALL be included only when the request asks for `private=include` and the viewer can read them under RLS. An export that includes private values MUST have a filename ending in `-with-private`. Formatting MUST dispatch on field primitive type and MUST NOT branch on genre, universe or media type.

#### Scenario: Controller includes private values
- **WHEN** the controller exports with `private=include`
- **THEN** the private section is present and the filename ends in `-with-private`

#### Scenario: Other player requests private values
- **WHEN** a player who cannot read the private values exports with `private=include`
- **THEN** the export contains only table-visible fields
