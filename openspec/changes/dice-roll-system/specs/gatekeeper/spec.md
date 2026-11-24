## ADDED Requirements

### Requirement: Optional uncertainty check descriptor
For enabled automatic resolution the existing Gatekeeper call SHALL accept the valid check catalog and add only optional nullable flat fields uncertain, check_key and difficulty_tier to its Zod verdict schema. A true uncertain value MUST have a configured check valid for that submission's entity and one of easy/standard/hard/extreme; absent/null/false MUST produce no check. The server MUST resolve numeric targets, field modifiers and dice itself. This MUST use the current gatekeeper role and stories.model_config, existing usage logging and existing call pass, including local presets; no additional role or model pass SHALL be added.

#### Scenario: Old local output remains valid
- **WHEN** the local Gatekeeper emits its existing verdict without the three optional fields
- **THEN** it parses as before with no automatic check

#### Scenario: Uncertain action gets one check
- **WHEN** a valid nonrejected character ruling returns uncertain true with a configured check and tier
- **THEN** the server resolves one check for that submission and no model-chosen numbers are trusted

#### Scenario: Rejected or bypassed action
- **WHEN** an action is rejected, suppressed by an exception, taken as fact, or has no entity
- **THEN** no automatic check is created for it

### Requirement: Check descriptor failure and durable fallback
Invalid descriptor tuples SHALL use the existing one structured-output retry with the error appended. Parse or descriptor exhaustion MUST retain a visibly marked bounded fallback and check-unavailable status, without invented dice; the uncertain objective MUST remain unresolved for GM/player input. Transport/auth/budget failures MUST fail the turn. Billed attempts MUST write usage_log. A committed resolution plan MUST preserve its verdicts and fallback/check decisions across generation retries.

#### Scenario: Unknown check on retry exhaustion
- **WHEN** the Gatekeeper twice returns a check absent from the supplied catalog
- **THEN** the plan records the marked fallback, no roll occurs, and narrator instructions leave the uncertain objective unresolved

#### Scenario: Transport failure
- **WHEN** the Gatekeeper request times out before a plan commits
- **THEN** the turn fails retryably, existing submissions/receipts survive, and the failed call's billed usage is logged
