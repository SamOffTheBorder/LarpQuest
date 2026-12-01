## ADDED Requirements

### Requirement: Hide-ahead covers every upcoming segment in every view
When hide-ahead is on in the Voice Lab chapter player, every segment after the active one SHALL be visually hidden until playback reaches it, in the list view and in every cinematic view (focus, teleprompter and reader). Heading segments MUST be hidden the same way as prose segments. Before playback starts, every segment MUST be hidden. Segments already played MUST be shown in every view, and the active segment keeps its current word-by-word reveal. When hide-ahead is off, no segment is hidden.

#### Scenario: Upcoming heading hidden in the list view
- **WHEN** hide-ahead is on in the list view and the next segment after the active one is the heading `## 3. The Rooftop Opening`
- **THEN** that heading is hidden until playback reaches it

#### Scenario: Focus view neighbours hidden
- **WHEN** hide-ahead is on in the focus view
- **THEN** the upcoming segments shown after the active one, headings included, are hidden, while the segments before it are shown

#### Scenario: Teleprompter and reader headings hidden
- **WHEN** hide-ahead is on in the teleprompter view, and separately in the reader view, and an upcoming segment is a heading
- **THEN** that heading is hidden like every other upcoming segment

#### Scenario: Played segments shown in teleprompter and reader
- **WHEN** hide-ahead is on in the teleprompter view, and separately in the reader view, and playback has passed several segments
- **THEN** the segments before the active one are shown, not hidden

#### Scenario: Everything hidden before playback starts
- **WHEN** hide-ahead is on in any view and playback has not started
- **THEN** every segment, headings included, is hidden

#### Scenario: Hide-ahead off shows everything
- **WHEN** hide-ahead is off in any view
- **THEN** no segment is hidden

### Requirement: Scene line is not read with its separators
The Voice Lab chapter parser SHALL NOT voice a campaign scene line (`*<place> | <event> | <moment>*`) with its pipe separators. It MUST treat the line as a non-spoken meta segment.

#### Scenario: Scene line read
- **WHEN** a chapter's first line is `*The harbor | Night market | Before the bell*`
- **THEN** the parsed output has a non-spoken meta segment for that line and no spoken segment containing a `|` character
