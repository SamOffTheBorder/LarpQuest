## ADDED Requirements

### Requirement: Manager-only marker on the chapter card

The chapter card SHALL show a "GM review" badge with the count of open findings to the story owner and GMs only. The badge SHALL be a separate server component that checks the signed-in user and the manager role before reading, and reads through the user-scoped client so RLS applies. For any other viewer the component MUST NOT be rendered, and no flag data SHALL be fetched or serialized into the page.

#### Scenario: GM sees the badge
- **WHEN** a GM views a chapter that has two open findings
- **THEN** the chapter card shows a "GM review" badge with the count 2

#### Scenario: Player sees nothing
- **WHEN** a player views the same chapter
- **THEN** no badge is rendered, the flag store is not queried, and the page payload contains no flag field

### Requirement: Review panel shows the matched passage

Opening the badge SHALL list each open finding with the passage sliced from the current prose by its offsets, the matched terms highlighted, the source kind and source reference, and the tier and score. The panel MUST NOT display private source text. A finding whose prose hash no longer matches the current prose SHALL be shown as superseded. The panel SHALL show "Not checked yet" for a chapter with no check row and "Sources changed, re-check" for a stale one, each with a re-check button.

#### Scenario: Passage shown from offsets
- **WHEN** a GM opens the panel for a flagged chapter
- **THEN** each finding shows the passage at its offsets with matched terms highlighted and no private source text

#### Scenario: Stale chapter offers re-check
- **WHEN** the chapter's stored sources hash or matcher version differs from the current one
- **THEN** the panel shows "Sources changed, re-check" and a button that runs the check for that chapter

### Requirement: Dismiss and restore

A manager SHALL be able to dismiss a finding for this chapter or for the whole story, and to restore a dismissed finding from a "Dismissed" filter. The server actions MUST check the signed-in user and the manager role before calling the status function. Dismissal is audited on the flag row through `dismissed_by` and `dismissed_at` and MUST NOT write an `entity_history` row.

#### Scenario: Dismiss for the whole story
- **WHEN** a GM dismisses a finding with scope "the whole story"
- **THEN** the finding leaves the open list and later findings with the same suppression key are not shown

#### Scenario: Player cannot dismiss
- **WHEN** a player calls the dismiss action
- **THEN** the action returns an error and no status function is called

#### Scenario: Restore from the dismissed list
- **WHEN** a GM restores a dismissed finding
- **THEN** it returns to the open list

### Requirement: Edit and hide use the existing actions

The panel SHALL offer "Edit chapter", which opens the existing prose edit flow and re-runs the check after a successful edit, and "Hide chapter", which calls the existing hide action behind a confirm dialog stating that players will notice a missing chapter. Unhide SHALL use the existing unhide action. The panel MUST NOT introduce a new way to change prose or visibility.

#### Scenario: Hide asks for confirmation
- **WHEN** a GM presses "Hide chapter" in the panel
- **THEN** a dialog warns that players will notice a missing chapter, and the chapter is hidden only after the GM confirms

#### Scenario: Edit clears resolved findings
- **WHEN** a GM edits the flagged passage out and saves
- **THEN** the check runs again and the earlier findings no longer appear as open

### Requirement: Settings switch

The story settings page SHALL show the GM content check switch under Validation to managers, with the description "Checks published chapters for wording from GM-only material. Flags for GM review; never blocks." Setting it back to the default SHALL remove the key from the story's model config.

#### Scenario: Turning the check off
- **WHEN** a GM sets the switch to off
- **THEN** `model_config.passes.gm_content_check` is stored as `off` and later chapters are not checked

#### Scenario: Returning to the default
- **WHEN** a GM sets the switch back to the default
- **THEN** the `gm_content_check` key is removed from `model_config.passes`
