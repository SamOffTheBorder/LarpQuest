## ADDED Requirements

### Requirement: New stories default to the batch gatekeeper

The story-creation path SHALL set `model_config.passes.gatekeeper` to `batch` for every newly created story whose creator did not choose a gatekeeper pass. It MUST apply this through one pure helper at the single `create_story` call site, and it MUST NOT override a value the creator chose. In this slice the helper MUST set only the gatekeeper key; it MUST NOT set `passes.retrieval` or any other pass (the retrieval default belongs to the lexical-retrieval capability, task 2.8).

#### Scenario: Blank story gets the batch default

- **WHEN** an owner creates a story without choosing a gatekeeper pass
- **THEN** the stored `model_config.passes.gatekeeper` is `batch`

#### Scenario: Creator choice is preserved

- **WHEN** an owner creates a story with `passes.gatekeeper` set to `per_action`
- **THEN** the stored value stays `per_action`

#### Scenario: Only the gatekeeper key is added

- **WHEN** an owner creates a story without choosing any pass
- **THEN** `model_config.passes` contains `gatekeeper: 'batch'` and no `retrieval` key

### Requirement: Existing stories keep their gatekeeper behaviour

The system MUST NOT rewrite `model_config` of a story that already exists in order to apply the new default. A story with no `passes.gatekeeper` key SHALL keep resolving to per-action gatekeeping.

#### Scenario: Old story is untouched

- **WHEN** a story created before this change, with no `passes.gatekeeper` key, runs a turn with three unruled actions
- **THEN** the gatekeeper makes three per-action calls, as before

### Requirement: Batch gatekeeping keeps its existing contract and switch

The batch gatekeeper SHALL keep the existing contract: it applies to 2 or more unruled actions, takes at most 8 actions per batch, and falls back to per-action calls when the batch output is invalid twice. Owners and GMs MUST be able to switch a story back to `per_action` from Settings.

#### Scenario: Invalid batch output falls back

- **WHEN** the batched gatekeeper response fails schema validation on both attempts
- **THEN** that batch is re-ruled with per-action calls and the turn continues

#### Scenario: Owner switches back

- **WHEN** an owner sets the Gatekeeper pass to per-action in Settings
- **THEN** the `passes.gatekeeper` key is removed and the next turn uses per-action calls
