## ADDED Requirements

### Requirement: Local Voice Lab render mode

StoryForge SHALL provide GMs with a browser-local Voice Lab render mode of
`off`, `manual`, or `auto`. The initial mode SHALL be `off`; changing the mode
SHALL take effect without changing StoryForge chapter data or settings shared
with other members.

#### Scenario: Default mode avoids Voice Lab

- **WHEN** a GM has not selected a Voice Lab mode
- **THEN** StoryForge SHALL make no request to the Voice Lab sidecar when a
  chapter is published

#### Scenario: GM chooses manual rendering

- **WHEN** a GM selects Manual mode
- **THEN** StoryForge SHALL show a control on published chapters that starts a
  Voice Lab render only after the GM activates it

#### Scenario: GM chooses automatic rendering

- **WHEN** a GM selects Auto mode and a StoryForge generation confirms a
  chapter has been published
- **THEN** that GM browser SHALL request a Voice Lab render for the completed
  chapter without delaying or changing publication

#### Scenario: Non-GM cannot configure local rendering

- **WHEN** a story member does not have GM authority
- **THEN** StoryForge SHALL not render the Voice Lab mode control or automatic
  render behavior for that member

### Requirement: Voice Lab background chapter rendering

Voice Lab SHALL accept a loopback chapter-render request containing an opaque
chapter id and Markdown, return an accepted render job promptly, and render
speakable segments in the background. It SHALL use a matching Voice Lab roster
character's configured voice when available and the saved narrator preset for
all other speakable segments. It SHALL skip headings and SHALL NOT initiate
scene-image generation.

#### Scenario: Manual render is accepted

- **WHEN** StoryForge submits a valid published chapter to the loopback Voice
  Lab endpoint
- **THEN** Voice Lab SHALL return a job identifier before completing all line
  renders and SHALL make job progress available to the caller

#### Scenario: Character voice is available

- **WHEN** a parsed dialogue segment exactly matches a Voice Lab roster
  character with a configured voice
- **THEN** Voice Lab SHALL render that segment through the character's existing
  voice dispatch

#### Scenario: No matching character voice is available

- **WHEN** a speakable segment has no matching configured Voice Lab character
- **THEN** Voice Lab SHALL render it with the configured narrator preset

#### Scenario: One segment fails

- **WHEN** a line render fails after a chapter job has started
- **THEN** Voice Lab SHALL record the failure, continue rendering remaining
  speakable segments, and report the failure in the job status

### Requirement: Voice Lab integration resilience and locality

The Voice Lab integration SHALL remain optional and loopback-only. StoryForge
SHALL surface a recoverable status when the sidecar is unreachable or rejects
a request, and SHALL NOT block, retry, alter, or unpublish a StoryForge chapter
as a result. Voice Lab SHALL allow only its existing local web origins plus
StoryForge's local development origins to call the integration endpoint.

#### Scenario: Sidecar is unavailable

- **WHEN** Manual or Auto mode attempts to start a render while Voice Lab is
  unavailable
- **THEN** StoryForge SHALL display a non-blocking failure message and the
  chapter SHALL remain published normally

#### Scenario: Off mode is selected

- **WHEN** a GM selects Off mode
- **THEN** StoryForge SHALL hide manual render controls and SHALL not make an
  automatic Voice Lab request for later chapter completions

#### Scenario: Remote origin attempts rendering

- **WHEN** a browser origin other than a configured local Voice Lab or
  StoryForge development origin calls the integration endpoint
- **THEN** Voice Lab SHALL not grant that origin cross-origin access
