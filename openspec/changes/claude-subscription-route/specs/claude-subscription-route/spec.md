## ADDED Requirements

### Requirement: Claude Code model strings
The system SHALL treat a model string of the form `claude-code/<model>[@<effort>]` as a request to run that Claude model through the local bridge, where `<effort>` is one of `low`, `medium`, `high`, `xhigh`, `max`. One parser MUST own the grammar. A malformed string MUST be a typed error before any request is sent. The string MUST be accepted for `premise` and every configurable text role and refused for `embedder`, `illustrator` and `videographer`.

#### Scenario: Model and effort are parsed
- **WHEN** a role resolves to `claude-code/opus@high`
- **THEN** the gateway sends the bridge the model `opus@high` and the bridge runs the program with model `opus` and effort `high`

#### Scenario: Effort is optional
- **WHEN** a role resolves to `claude-code/sonnet`
- **THEN** the program is run with model `sonnet` and no effort flag

#### Scenario: Malformed string
- **WHEN** a role resolves to `claude-code/`, `claude-code/sonnet@turbo` or a model with a space or a shell character
- **THEN** the call fails with a typed error and no request is sent

#### Scenario: Media roles are refused
- **WHEN** a `claude-code/` string is saved for `embedder`, `illustrator` or `videographer`
- **THEN** the save is refused with a message naming the role

### Requirement: Routing through the local bridge
The gateway SHALL send a Claude Code model's request to the bridge's chat completions endpoint using the same request shape, retry rule, schema validation and usage recording as every other route, and MUST NOT require an OpenRouter key for it. Routes that need no OpenRouter key MUST be resolved from one table, not from per-provider branches at call sites.

#### Scenario: No OpenRouter key is needed
- **WHEN** a story whose text roles all use `claude-code/` strings runs a turn on a deployment with no OpenRouter key
- **THEN** every text call reaches the bridge and none fails for a missing key

#### Scenario: Usage is recorded
- **WHEN** a call on this route succeeds or fails after the request was sent
- **THEN** a `usage_log` row is written with the role, the full model string, the token counts the bridge reported and zero cost

#### Scenario: Subscription limit reached
- **WHEN** the bridge answers with status 429
- **THEN** the call fails with the retryable rate-limit error, its message says the Claude subscription limit was reached, and no submission is changed

#### Scenario: Existing routes are unchanged
- **WHEN** a role resolves to an OpenRouter slug or an `ollama/` string
- **THEN** the request, headers, error mapping and recording are identical to before this change

### Requirement: Bridge runs Claude Code safely
The bridge SHALL listen on the loopback address only, SHALL run the Claude Code program once per request with every tool disabled, no MCP server, no settings or instruction files and no session persistence, in an empty working directory, and MUST remove API key variables from the program's environment. When a token is configured it MUST refuse any chat request without it.

#### Scenario: Flags are exact
- **WHEN** the bridge builds the command for any request
- **THEN** the arguments include print mode, the model, the system prompt file, no session persistence, safe mode, strict MCP configuration, an empty tool list and no permission prompts, and the child environment contains neither `ANTHROPIC_API_KEY` nor `ANTHROPIC_AUTH_TOKEN`

#### Scenario: Token is enforced
- **WHEN** a token is configured and a chat request arrives with a missing or wrong bearer token
- **THEN** the bridge answers 401 and starts no program

#### Scenario: Structured answer
- **WHEN** a request carries a JSON schema response format
- **THEN** the system prompt given to the program ends with the schema and an instruction to answer with JSON only, and the answer's text is returned unchanged for the gateway to validate

#### Scenario: Streaming
- **WHEN** a request asks for a stream
- **THEN** the bridge sends text chunks as the program produces them, then one chunk with token usage, then the end marker

#### Scenario: Timeout and disconnect
- **WHEN** a request exceeds the configured timeout, or its client disconnects
- **THEN** the program is ended, and a timed-out request answers 504

#### Scenario: Concurrency limit
- **WHEN** more requests arrive than the configured limit
- **THEN** the extra requests wait and start in arrival order as earlier ones finish

#### Scenario: Images are refused
- **WHEN** a message contains an image part
- **THEN** the bridge answers 400 and starts no program

### Requirement: Choosing Claude subscription models and effort
The system SHALL offer a one-click preset that sets `premise` and every configurable text role to Claude subscription models, and SHALL let the owner or GM choose a subscription model and an effort level for any text role or tier wherever a model can be chosen today. The lists of models and effort levels MUST each be defined once.

#### Scenario: Preset at story creation
- **WHEN** the owner picks the Claude subscription preset while creating a story
- **THEN** the premise draft and the created story's text roles use `claude-code/` strings, and `embedder`, `illustrator` and `videographer` are left as they were

#### Scenario: Per-role choice in settings
- **WHEN** a GM sets the narrator to the subscription model `opus` with effort `high` in model settings
- **THEN** the story's `model_config.narrator` is `claude-code/opus@high` and other roles are unchanged

#### Scenario: One model and effort for everything
- **WHEN** the owner applies the preset with model `sonnet` and effort `low`
- **THEN** every text role is `claude-code/sonnet@low`

### Requirement: Preflight and launcher
Preflight SHALL report whether the bridge is reachable when a story uses this route, without making a model call. The local launcher SHALL start the bridge with a session token, pass the token to the web app, and MUST NOT refuse to start because Ollama is not running.

#### Scenario: Bridge is down
- **WHEN** a story uses a `claude-code/` string and the bridge does not answer its health check
- **THEN** preflight shows the route as unavailable with the step to start it

#### Scenario: Launcher without Ollama
- **WHEN** the launcher runs on a PC where Ollama is not running
- **THEN** it prints a warning, starts the local database, the bridge and the web app, and a story using only `claude-code/` strings can play a turn

### Requirement: Turns run without an embedding provider
Memory retrieval SHALL be skipped, without failing the turn, when the story's embedder needs an OpenRouter key and none is configured for the story or the platform. The skip MUST be visible to the owner and GM, MUST NOT be applied to any other embedding failure, and MUST NOT change a turn for which a key is available.

#### Scenario: No key, retrieval skipped
- **WHEN** a turn with player actions runs for a story whose embedder is an OpenRouter model and no OpenRouter key is configured
- **THEN** no embedding request is sent, the turn's context is assembled with no retrieved summaries, generation proceeds, and the skip is recorded where the owner and GM can see it

#### Scenario: Key present, unchanged
- **WHEN** a key is available
- **THEN** retrieval runs exactly as before, and an embedding failure fails the turn as before
