## ADDED Requirements

### Requirement: Codex illustrator route is a per-story choice
The system SHALL accept model strings with the `codex/` prefix for the `illustrator` role only, and MUST reject them for every other role with a typed error that names the role. The choice MUST be stored in the story's `model_config` and resolved through `resolveModel`; no call site MAY name a Codex model directly. The global legacy illustrator default MUST NOT change.

#### Scenario: Illustrator set to Codex
- **WHEN** a gm saves `codex/default` as the illustrator for a story
- **THEN** the setting is stored in `model_config.roles.illustrator`, and the next image call for that story resolves to the Codex route

#### Scenario: Codex refused for a text role
- **WHEN** a gm tries to save `codex/default` for the writer role
- **THEN** the save fails with an error saying Codex is available for the illustrator role only, and nothing is stored

### Requirement: Local bridge is localhost-only and token-protected
The Codex image bridge SHALL bind to the loopback interface only and MUST require a bearer token generated per session. It MUST start the Codex CLI with an argument array (never a shell string), in read-only sandbox mode, in an empty temporary working directory. It MUST NOT delete any file under the Codex home directory.

#### Scenario: Request without token
- **WHEN** a request reaches the bridge without the correct bearer token
- **THEN** the bridge answers 401 and does not start the CLI

### Requirement: Bridge returns images in the existing gateway shape
The bridge SHALL return a successful image as a base64 PNG data URL in the chat-completions response shape that the media gateway already parses, with token usage and a cost of 0. It MUST map a usage-limit message to HTTP 429 (`codex_quota`), a turn that produced no image to 502 (`codex_no_image`), and a timeout to 504.

#### Scenario: Image generated
- **WHEN** the CLI turn completes and a PNG exists under the session's `generated_images` folder
- **THEN** the bridge returns that PNG as a data URL, and the media gateway stores it like any other illustrator result

#### Scenario: Turn produced no image
- **WHEN** the CLI turn completes and no PNG exists for the session
- **THEN** the bridge answers 502 with `codex_no_image`

### Requirement: Fallback is explicit and paid calls stay capped
When the Codex route fails with `codex_quota`, `codex_no_image`, a timeout or an unreachable bridge, the system SHALL use the story's configured illustrator fallback model, if one is set, as a single additional call. That fallback call MUST go through the normal budget check and caps. If no fallback is configured, the system MUST show the error and MUST NOT spend.

#### Scenario: Quota exhausted with fallback set
- **WHEN** the bridge answers 429 `codex_quota` and the story has an OpenRouter fallback illustrator
- **THEN** one OpenRouter image call is made after the budget check, and both attempts have `usage_log` rows

#### Scenario: Quota exhausted without fallback
- **WHEN** the bridge answers 429 and no fallback is configured
- **THEN** the image request fails with a message naming the Codex quota, and no paid call is made

### Requirement: Every Codex attempt writes a usage row
Every bridge attempt, successful or failed, SHALL write one `usage_log` row with role `illustrator`, the resolved model string, the token counts reported by the CLI when available, and a cost of 0. The UI MUST NOT present these token counts as spend.

#### Scenario: Failed attempt logged
- **WHEN** a Codex image attempt times out
- **THEN** a `usage_log` row exists for that attempt with cost 0 and the error recorded

### Requirement: Preflight reports Codex readiness
Deployment preflight SHALL report whether the Codex route is usable: the bridge is reachable, the CLI path exists, and the CLI lists `image_generation` as enabled. A story whose illustrator is `codex/` MUST show a warning when preflight fails, and MUST name the fallback that will be used.

#### Scenario: Bridge not running
- **WHEN** a story's illustrator is `codex/default` and the bridge is not running
- **THEN** preflight shows "Codex image route unavailable" and names the fallback model, or says no fallback is set
