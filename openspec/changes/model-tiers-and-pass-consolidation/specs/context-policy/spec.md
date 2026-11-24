## MODIFIED Requirements

### Requirement: Compressed canon bible generated at universe-version publish
Canon compression SHALL remain synchronous during universe-version publication. A supplied bible MUST generate the existing summary and rules_only stored shapes: separate summarizer calls in legacy mode, or one summarizer canonCompressionSchema call in explicit merged mode. The merged call MUST retry invalid output once, log actual usage per attempt, then fall back to the two existing independent calls on parse exhaustion. Each fallback MUST preserve current parse-error-to-null behavior; transport/auth/timeout/budget failures MUST propagate. No supplied bible MUST yield both null with zero calls. Published prior versions MUST remain immutable.

#### Scenario: Publish produces all compression variants
- **WHEN** a supplied bible produces valid merged output
- **THEN** summary and rules-only wrappers are stored on the new version before publish returns, with one successful summarizer request

#### Scenario: Context assembly never sees a partially-ready version
- **WHEN** both compression outputs validate and publication completes
- **THEN** context assembly reads both stored representations from the same immutable version

#### Scenario: Combined schema fails twice
- **WHEN** both merged attempts fail parsing
- **THEN** independent summary/rules calls run with their existing schemas/retries/logging, and one variant's parse failure does not discard the other

#### Scenario: Individual fallback fails parsing
- **WHEN** an independent fallback exhausts structured parsing
- **THEN** that variant is null according to current behavior and no unvalidated data is stored

#### Scenario: Bible absent
- **WHEN** the bible is absent
- **THEN** both variants are null with zero calls

#### Scenario: Transport unavailable
- **WHEN** a compression request instead fails transport/auth/budget
- **THEN** the error propagates rather than spending on parse-only fallback
