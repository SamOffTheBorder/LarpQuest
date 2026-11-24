## ADDED Requirements

### Requirement: Owner-approved reference eligibility
Existing entity_reference_images SHALL gain eligible=false plus owner approval provenance, with legacy uploads ineligible. Only story owner MAY approve/revoke fictional public-use eligibility; uploads/approval MUST NOT generate images or broaden existing storage/upload permissions. Applicable state changes MUST append entity_history.

#### Scenario: Legacy upload
- **WHEN** reference existed before rollout
- **THEN** it remains readable but is not sent to a provider until owner approves

#### Scenario: Nonowner approval
- **WHEN** GM/player attempts eligibility approval
- **THEN** request is rejected without changing reference or calling a model

### Requirement: One reference per depicted character
Render selection SHALL use at most one newest owner-approved eligible same-story uploaded reference per depicted character, id tie-break and descriptor order. Recheck eligibility, private Storage path, MIME/bytes/count and model capability before sending validated bytes/labels. Unmentioned, revoked or hidden references MUST be absent; omissions/text-only degradation MUST be recorded.

#### Scenario: Approved bytes reach renderer
- **WHEN** two approved uploads exist for one depicted character
- **THEN** only newest selected bytes/label reach actual generateImage payload

#### Scenario: Approval revoked while queued
- **WHEN** owner revokes snapshotted reference before dispatch
- **THEN** worker omits it without sending old bytes

#### Scenario: Unsupported references
- **WHEN** model cannot accept reference input
- **THEN** result is explicitly labeled text-only, never claimed reference-consistent

