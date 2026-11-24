## MODIFIED Requirements

### Requirement: Per-story illustration opt-in
New/missing illustration flags SHALL remain off, existing explicit settings preserved. Owner/GM MAY change flag; enabling MUST record future-publication watermark and MUST NOT backfill old chapters. Disabling MUST stop future provider dispatch without deleting assets. Budget/cap changes MUST be owner-authorized.

#### Scenario: Existing/new story
- **WHEN** rollout sees missing flag or creates a story without preference
- **THEN** illustration remains off

#### Scenario: Enable then disable
- **WHEN** owner enables then disables while jobs wait
- **THEN** only future publications after enablement were eligible and waiting jobs now send no provider calls

### Requirement: Manga-panel image generation from prompts
Illustrator SHALL mean renderer only, resolving configured role/artist/default without hardcoded model ids. Capped scene jobs MUST render after publication with owner-approved references under admission. First-slice per-story cap SHALL be integer 0-3 default 3, a ceiling not quota; edits MUST NOT reset chapter allowance. Player characters plus two/max20 MUST remain a later owner option.

#### Scenario: Default three
- **WHEN** image-enabled chapter has six player characters and no cap override
- **THEN** no more than three chapter scene slots are admitted

#### Scenario: No image step delays publication
- **WHEN** budget is refused or provider is down during image work
- **THEN** chapter remains published/readable; image job is pending/skipped/failed independently

#### Scenario: Successful render
- **WHEN** admitted provider returns image
- **THEN** immutable bytes and chapter_images projection commit before job completes

### Requirement: Illustration failure handling
Every render SHALL use fenced claim, stable scene idempotency and attempt intent. Only confirmed-unbilled transient errors MAY retry automatically once. Refusal MUST NOT auto-retry, unknown billing MUST retain reservation and await reconciliation, and post-upload persistence failure MUST reuse saved asset/result without rerender.

#### Scenario: Unknown bill
- **WHEN** worker loses response after submission
- **THEN** attempt stays uncertain with held reservation and replacement does not submit automatically

#### Scenario: Upload finalization failure
- **WHEN** object upload succeeded but chapter_images write failed
- **THEN** replacement repairs projection from saved verified object, no new render

#### Scenario: Provider refusal
- **WHEN** provider refuses image
- **THEN** safe failure and any billed usage are retained without retry loop

