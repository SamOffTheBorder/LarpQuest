## ADDED Requirements

### Requirement: Voiced cast selection
The system SHALL keep a per-story voiced cast, chosen from the story's character entities. Owner and gm members can add or remove members from a Cast view in StoryForge. Only cast members MUST be synced to the Voice Lab sidecar. The cast table MUST have RLS gated through `story_members`, created in the same migration. Every addition and removal MUST write an `entity_history` row, and a removal MUST write a compensating row rather than delete history.

#### Scenario: Owner picks characters
- **WHEN** a gm opens the Cast view and ticks three of thirty-six characters
- **THEN** only those three are synced to the sidecar and shown in the embedded Cast tab

#### Scenario: Removing a cast member keeps history
- **WHEN** a gm removes a character from the cast
- **THEN** the character no longer syncs, and `entity_history` holds both the addition and a compensating removal row

#### Scenario: Players cannot change the cast
- **WHEN** a player member tries to add a character to the cast
- **THEN** the write is refused by RLS and the cast is unchanged

### Requirement: Reduced tab flow with one next step
The embedded Voice Lab SHALL present exactly four tabs: Cast, Voice, Chapter and Settings. Each of the Cast, Voice and Chapter tabs MUST show one primary next-step action that matches the current state. The Voice tab MUST contain its own character picker, so that no screen tells the user to go to another tab to select a character first.

#### Scenario: First visit with an empty cast
- **WHEN** a gm opens Voice Lab for a story whose cast is empty
- **THEN** the primary action reads "Choose cast" and opens the StoryForge Cast view

#### Scenario: Unvoiced cast member
- **WHEN** the cast has members without a voice
- **THEN** the Cast tab's primary action offers to give the first unvoiced member a voice, and opens the Voice tab with that member selected

#### Scenario: All voiced
- **WHEN** every cast member has a voice
- **THEN** the primary action offers to render or play the latest chapter

### Requirement: Voice casting uses a declared role through StoryForge
Automatic voice casting SHALL be performed by StoryForge's server through the model gateway, using the declared role `voice_caster`. Its model MUST be resolved from `stories.model_config` (role override, then tier, then default), with no model string hardcoded at the call site. The call MUST pass the spend check, MUST write a `usage_log` row even when it fails after tokens were billed, and MUST parse its output through a Zod schema with one retry before a typed error. Any route that `model_config` allows for text roles MUST be usable: OpenRouter, the Claude subscription bridge or Ollama.

#### Scenario: Casting with Ollama closed
- **WHEN** the story's `voice_caster` resolves to an OpenRouter model, Ollama is not running, and a gm presses Auto voice
- **THEN** voices are assigned from the OpenRouter result, and a `usage_log` row records the call

#### Scenario: Malformed casting output
- **WHEN** the model returns a mapping that names an unknown voice twice in a row
- **THEN** the route returns a typed error, assigns nothing, and records usage for both attempts

#### Scenario: Budget reached
- **WHEN** the story's spend cap has already been reached
- **THEN** casting is refused before any model call, with the cap named in the message

### Requirement: OpenRouter key stays on the server
The OpenRouter key used for voice casting SHALL be read only on the server, from the encrypted key store or the platform environment. It MUST NOT be sent to the browser, the iframe or the sidecar, and MUST NOT be stored in browser storage.

#### Scenario: Browser receives only results
- **WHEN** a casting request completes
- **THEN** the response to the browser contains entity-to-voice assignments and no key or authorization header value

### Requirement: Single casting setting shown in two places
The casting model SHALL be stored once, as the `voice_caster` entry of `stories.model_config`. It MUST be editable from the story Settings page and from the Voice Lab page using the same picker and the same server action. A change in one place MUST appear in the other on the next load.

#### Scenario: Change in Voice Lab shows in Settings
- **WHEN** a gm sets the casting model to a Claude subscription model on the Voice Lab page
- **THEN** the story Settings page shows the same model for voice casting

### Requirement: Per-story render mode
The Voice Lab render mode (`off`, `manual`, `auto`) SHALL be stored per story on the server, not in browser storage. The chapter render button and auto-render after a turn MUST read the story's value.

#### Scenario: Same mode on another browser
- **WHEN** a gm sets render mode to `manual` and then opens the story in a different browser
- **THEN** chapters show the render button in that browser too

### Requirement: Truthful status
The Voice Lab page SHALL show a status strip with four steps: program running, cast chosen, voices given, chapter rendered. Each step MUST show its real state, and each unmet step MUST offer a single action. The casting indicator MUST name the route the story actually uses, and MUST NOT report a route the story does not use as an error.

#### Scenario: Ollama closed but not used
- **WHEN** the story casts through OpenRouter and Ollama is not running
- **THEN** no error indicator is shown for Ollama, and the casting indicator names the OpenRouter model

#### Scenario: Sidecar down
- **WHEN** the sidecar health check fails
- **THEN** the first step shows as not running, with the launcher name and a retry button, and later steps show as waiting rather than failed
