## ADDED Requirements

### Requirement: Durable claims and legacy migration
Prompt/render work SHALL have revision keys, unique scene jobs, fenced leases and durable validated-result/component/attempt checkpoints. Stale workers MUST NOT spend/commit; ambiguous submitted attempts require reconciliation. Existing inline rendering MUST be retired by routing through jobs/admission. Legacy images remain readable, untrusted prompts require safe regeneration/review without bulk rerender.

#### Scenario: Duplicate scan or claims
- **WHEN** two workers see same chapter/scene
- **THEN** unique insertion and claim admit one active job, no duplicate paid render

#### Scenario: Legacy completed image
- **WHEN** migration sees old completed/uncertain chapter_images
- **THEN** it preserves display/accounting and never resubmits automatically

### Requirement: Owner payer and real attribution
All existing and new image-related calls SHALL resolve the story owner key and real owner user id for usage/budget, retaining requester separately. Missing owner/key MUST refuse dispatch. Every submitted provider attempt including billed failure MUST write usage_log once with actual model/role and unique attempt id.

#### Scenario: Null owner user
- **WHEN** legacy caller would pass null payer
- **THEN** dispatch refuses until real owner attribution exists, never bypasses user caps

#### Scenario: Owner changes
- **WHEN** job captured a different owner/key than current story
- **THEN** it pauses for explicit repair instead of silently charging another payer

### Requirement: Atomic monthly and chapter admission
Before EACH render attempt, atomic story/payer admission SHALL reserve a conservative bounded cost under monthly image cap (default USD5/UTC month), remaining story/owner caps and chapter scene slots (default3). image_attempts SHALL retain reservation/settlement/uncertain state; cap math MUST count actual charges plus held reservations once. Unknown price or exhausted budget MUST refuse before provider. No member-paid request endpoint is in this slice.

#### Scenario: Budget exhausted
- **WHEN** monthly image budget is zero or used
- **THEN** render is refused before spending, with no provider HTTP request

#### Scenario: Last allowance race
- **WHEN** two workers request final remaining image allowance
- **THEN** at most one receives atomic reservation

#### Scenario: Unknown billed cost
- **WHEN** provider returns no reliable cost or exceeds bound
- **THEN** attempt remains uncertain, holds conservative accounting and further story dispatch stops

#### Scenario: UTC rollover
- **WHEN** month changes with prior uncertain attempt
- **THEN** old month charge/reservation remains retained; new admission uses its correct UTC month

### Requirement: Private durable accounting and lifecycle
New tables/columns SHALL apply design D5 story_members RLS, safe column grants and service-only fixed-search_path RPCs in their creating migrations. Billing ledger/usage MUST survive chapter hard-delete using nullable SET NULL links, without breaking existing archive/delete RPCs. Edit marks art stale with no automatic rerender; archive/rollback hide current images and stop unsent work; restore reuses only exact revision.

#### Scenario: Archive then delete
- **WHEN** authorized existing delete_chapter runs after archive
- **THEN** display rows may cascade but billed/uncertain accounting amounts remain and deletion is not blocked by RESTRICT

#### Scenario: Prose edit
- **WHEN** published chapter prose changes
- **THEN** prior art becomes stale, no automatic replacement render and allowance is not reset

#### Scenario: Archive and restore
- **WHEN** chapter is archived then restored
- **THEN** archived gallery/jobs are hidden/paused; restore exposes current exact-revision complete assets only

#### Scenario: Rollback while rendering
- **WHEN** chapter revision becomes rolled back before result returns
- **THEN** old result is retained historically, not activated, and billed accounting remains

#### Scenario: Nonmember raw access
- **WHEN** nonmember or player requests private job/accounting snapshot
- **THEN** RLS/column grants deny it and safe errors contain no private payload

