## ADDED Requirements

### Requirement: Verify native-only Twitch contract before coding
The first C task SHALL verify all design section 8 endpoints, grants, token types, eligibility, limits, events/versions, hourly validation and webhook behavior against current official documentation before any C code. A/B MUST remain independent. C SHALL include broadcaster account linking and native polls only, with chat voting and viewer Twitch login deferred.

#### Scenario: Provider contract changed
- **WHEN** C0 finds a changed grant or API field
- **THEN** the contract/spec is corrected before dependent implementation and no unverified chat grant is added

### Requirement: Confidential account linking and token maintenance
Linking SHALL use confidential-client authorization code flow, server-held secret and a signed short-lived HttpOnly state cookie bound to the current user/session and fixed redirect; PKCE SHALL NOT be assumed. Tokens MUST use encryptSecret/decryptSecret AES-256-GCM in a service-only creator_twitch_accounts table with RLS and no client policies. Validation MUST run on link and at least hourly, refresh serialize, and reconnect be required on exhaustion/revocation. Disconnect MUST revoke/null local tokens even if remote revoke fails.

#### Scenario: Wrong OAuth state
- **WHEN** a callback has mismatched/expired state or another account session
- **THEN** no token is exchanged or account linked and the state cookie is consumed/cleared

#### Scenario: Missing validation schedule
- **WHEN** the phase-C hourly token-validation schedule is not configured
- **THEN** C remains disabled while A/B continues to function

### Requirement: Opt-in whole-channel native poll
A creator SHALL explicitly opt into whole-channel advisory mode, labelled not limited to linked viewers. Native polls MUST NOT mix with site ballots or claim link attribution. Candidate limits SHALL be title<=60, option<=25, 2..5 options, duration 15..1800s pending C0 verification; overlength input MUST be rejected, never silently truncated. Eligibility/grants MUST be checked, channel-points weighting disabled, and deprecated Bits fields handled according to verified docs.

#### Scenario: Whole-channel warning
- **WHEN** the creator selects native voting
- **THEN** the panel explains that any channel viewer may vote regardless of StoryForge link/sign-in and records explicit opt-in

#### Scenario: Long site option used natively
- **WHEN** a native choice exceeds the verified provider limit
- **THEN** start rejects with a validation message before contacting Twitch

### Requirement: Verified events and terminal reconciliation
Native poll adapters SHALL use verified begin/progress/end v1 events and final GET reconciliation, raw-body HMAC over message ID+timestamp+body, timestamp limits, channel/subscription verification and duplicate/out-of-order suppression under the poll row lock. PATCH TERMINATED SHALL request results and ARCHIVED SHALL remain a distinct action. Uncertain creates MUST reconcile before retry. No final counts within five minutes after deadline SHALL cancel as unavailable without inventing a winner. Callbacks MUST NOT submit or generate.

#### Scenario: Duplicate or delayed event
- **WHEN** the same notification repeats or older progress follows final state
- **THEN** counts and terminal result remain unchanged

#### Scenario: Early termination
- **WHEN** the creator ends a native poll for results
- **THEN** the adapter uses verified TERMINATED semantics and closes only after a definitive final snapshot
