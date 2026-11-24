## MODIFIED Requirements

### Requirement: Role-based model routing
Every model call SHALL declare its role from the defined role table and resolve its model string from model_config using explicit role override, configured tier, then versioned role default. Missing defaults_version MUST select immutable legacy defaults. The system MUST NOT hardcode model strings at call sites. Independent moderator, batched Gatekeeper, digest and canon calls MUST declare moderator, gatekeeper, summarizer and summarizer respectively; no synthetic usage entries are permitted.

#### Scenario: Narration call routes by role
- **WHEN** the engine generates a chapter
- **THEN** it requests narrator and resolves its model from the explicit role, writer tier or selected default profile in that order

#### Scenario: Role missing from configuration
- **WHEN** a story has neither an explicit role value nor its tier configured
- **THEN** the gateway uses that role's versioned default, records fallback, and uses frozen legacy defaults when the version marker is absent

#### Scenario: Roles are independently configurable
- **WHEN** narrator and extractor have different explicit models
- **THEN** each call uses its own role override even when tiers are also configured

#### Scenario: Batch and digest retain actual attribution
- **WHEN** a Gatekeeper batch or chapter digest makes one successful request
- **THEN** it declares gatekeeper or summarizer respectively and is accounted as one physical attempt, not a fabricated call per component

### Requirement: Cost accounting on every call
Every application model attempt SHALL write a usage_log row recording story, declared role, actual model, prompt/completion tokens and cost, including billed failures and structured retries. Running story cost MUST remain visible in the UI. The isolated database-free bake-off MUST instead use a file-only UsageRecorder with equivalent fields and MUST NOT create database rows; that exception MUST NOT apply to production call sites.

#### Scenario: Successful call logged
- **WHEN** an application model call completes
- **THEN** its role/model/tokens/cost are written to usage_log

#### Scenario: Failed call logged
- **WHEN** an application model call fails after tokens are billed
- **THEN** consumed tokens/cost are still logged under the actual request's role/model

#### Scenario: Cost shown to the user
- **WHEN** a user views a story
- **THEN** cumulative cost remains displayed without separate navigation

#### Scenario: Evaluation usage is isolated
- **WHEN** model-bakeoff calls a gateway with its file-only dependencies
- **THEN** each attempt writes equivalent local usage without database access, including billed failures
