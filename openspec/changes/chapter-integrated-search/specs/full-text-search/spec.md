## ADDED Requirements

### Requirement: Chapter result navigation
Chapter search results SHALL link to the existing chapter anchor with the active query preserved, and the reader SHALL scroll to that chapter and highlight positive query terms in its rendered prose.

#### Scenario: Open a chapter result
- **WHEN** a member opens the result for chapter 12 with query `harbor`
- **THEN** the dashboard opens with `q=harbor#chapter-12`, scrolls to chapter 12, and highlights its literal matches

### Requirement: Server-backed chapter navigator search
The desktop sidebar and mobile chapter navigator SHALL offer debounced search using `search_story` under the caller session. They SHALL filter to matching visible, active chapters, show literal prose hit counts, restore all chapters on clearing, and display request failures separately from empty results. Chapter prose MUST NOT be downloaded to the client solely for filtering.

#### Scenario: Search and clear the navigator
- **WHEN** a member types a query and then clears it
- **THEN** the navigator first displays matching chapters with counts, then restores the complete list

#### Scenario: Stale response or failed request
- **WHEN** a query changes while a request is pending or a request fails
- **THEN** stale results cannot replace current results and a failure is shown with a retry control

#### Scenario: Restricted chapter matches
- **WHEN** an indexed chapter is hidden, archived, or rolled back
- **THEN** it is excluded from search output, while membership enforcement remains in force

#### Scenario: Direct RPC excludes restricted chapters
- **WHEN** an authenticated member calls `search_story` directly for matching hidden, archived, or rolled-back chapters
- **THEN** none of those chapters or their snippets are returned

### Requirement: Safe reading match navigation
The reader SHALL highlight every case-insensitive literal positive query term or quoted phrase in rendered narrative text using DOM text nodes, without interpreting query or story text as HTML. It SHALL provide a match counter, next/previous controls, Enter and Shift+Enter navigation, and readable dark-theme marks. Summary-only and stem-only FTS hits SHALL be distinguishable from literal prose hits.

#### Scenario: Navigate matches across inline markup
- **WHEN** a phrase crosses an emphasis element and the reader presses Enter or Shift+Enter in the search box
- **THEN** the phrase is highlighted without damaging markup and navigation moves to the next or previous logical match

#### Scenario: Untrusted text and clearing
- **WHEN** prose or query contains markup-like text and the reader searches then clears
- **THEN** the text stays inert and the original prose structure is restored

#### Scenario: Supported entity text in narrative markup
- **WHEN** prose contains numeric references or the named references `amp`, `lt`, `gt`, `quot`, `apos`, or `nbsp` in ordinary text, code, links, or table cells
- **THEN** literal search counts agree with matches highlighted in rendered narrative text; other named references may yield different counts and highlights

### Requirement: Grouped and filtered search cards
The Search page SHALL show one card per matching chapter with chapter number, first heading when available, and up to three distinct contextual snippets when multiple passages match. It SHALL offer All / Chapters / Entities filters and retain entity-detail links. Snippet markup delimiters MUST be rendered as escaped text tokens and explicit React emphasis elements only.

#### Scenario: Several passages in one chapter
- **WHEN** a query matches several separated passages in a chapter
- **THEN** one chapter card shows multiple snippets and links to that chapter with the query

#### Scenario: Filter results by kind
- **WHEN** a member selects Chapters or Entities
- **THEN** only the selected kind is shown, with query and entity links preserved

## Model complexity

Preserve the proposal's Builder/test and independent Reviewer allocation. These requirements introduce no model calls or paid work.
