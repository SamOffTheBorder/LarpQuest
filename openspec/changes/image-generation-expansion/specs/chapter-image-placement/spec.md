## ADDED Requirements

### Requirement: Gallery-only image display
First slice SHALL show completed current published unarchived chapter images in member-authorized gallery only. Stale/historical assets MUST be omitted from default view or clearly labeled separately. Existing legacy images MUST remain readable; private reference inputs/approval metadata MUST NOT be exposed in URLs/alt text. No inline anchors, share/export expansion or latest-image hook is added.

#### Scenario: Gallery current assets
- **WHEN** member reads chapter with complete current, archived and stale images
- **THEN** default gallery shows only current authorized assets; no reference inputs are signed/exposed

#### Scenario: Legacy gallery
- **WHEN** chapter has legacy image rows without v2 descriptor
- **THEN** gallery reads them without invented ids or model calls

