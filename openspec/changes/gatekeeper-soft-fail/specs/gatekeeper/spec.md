## MODIFIED Requirements

### Requirement: Structured verdict output
The Gatekeeper's output SHALL be parsed through a Zod schema requiring `verdict` (`allow`, `allow_with_limits`, or `reject`), `reasoning`, and MAY include `imposed_limits`, `suggested_alternative`, and `narrative_cost`. On a parse failure the system MUST retry once with the parse error appended to the prompt. If the retried response also fails to parse, the system MUST NOT fail the turn: it SHALL substitute a synthetic `allow_with_limits` verdict whose `reasoning` states the Gatekeeper could not adjudicate the action and instructs the Narrator to use its own judgment, keeping the proposing character within its established capabilities and the universe's ceiling, and whose `imposed_limits`, `suggested_alternative`, and `narrative_cost` are empty. The synthetic verdict SHALL be threaded into the Narrator prompt like any `allow_with_limits` verdict and SHALL be persisted as a `proposals` row whose `verdict` is `allow_with_limits` and whose `reasoning` is marked as a fallback. A `usage_log` row MUST still be written for the failed model call. A Gatekeeper call that fails for a reason other than an unparseable response — transport, authentication, or budget — SHALL still raise a typed error and fail the turn.

#### Scenario: Valid verdict parses
- **WHEN** the Gatekeeper's response parses against the verdict schema
- **THEN** the parsed verdict is used for both the `proposals` row and the Narrator prompt

#### Scenario: Malformed output retried once
- **WHEN** the Gatekeeper's response fails Zod parsing
- **THEN** the system retries once with the parse error appended

#### Scenario: Retry exhaustion degrades to a fallback verdict
- **WHEN** the retried Gatekeeper response also fails Zod parsing
- **THEN** the system substitutes a synthetic `allow_with_limits` verdict, threads it into the Narrator prompt, persists it as a fallback-marked `proposals` row, writes the `usage_log` row for the failed call, and the turn proceeds without failing

#### Scenario: Fallback verdict is not a silent allow
- **WHEN** the synthetic fallback verdict is produced
- **THEN** its `reasoning` explicitly states the Gatekeeper could not adjudicate and instructs the Narrator to use judgment within the character's established capabilities, and it is never a plain `allow`

#### Scenario: Non-parse failure still fails the turn
- **WHEN** a Gatekeeper call fails on transport, authentication, or budget rather than on an unparseable response
- **THEN** the system raises a typed error and the turn transitions to `failed`
