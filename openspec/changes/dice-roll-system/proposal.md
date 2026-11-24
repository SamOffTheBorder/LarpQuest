## Why

Uncertain actions currently receive plausibility rulings but no auditable random resolution. Server-generated dice should decide the attempted objective before narration, preserve honest losses, and let every member inspect the ruling without exposing private results.

## What Changes

- Register `none`, `single_die`, and `dice_pool` resolution models, independently of progression models, with schema-defined field bindings and a shared outcome ladder.
- Add cryptographically secure server rolls, immutable receipts, hidden-roll markers, manual GM checks, player free rolls, and append-only outcome overrides.
- Extend the existing Gatekeeper pass with three optional flat check fields. Persist a turn resolution plan before rolling; feed its outcomes to narrator and validator without additional model calls.
- Preserve rolls across all retries and keep fight exchanges behind genuine player decisions.
- Deliver A (pure functions), B (persistence/manual UI), C (automatic checks/binding), D (docs) in order; A merges alone.

Build-plan placement: Phase 8 extension of the already implemented Phases 2, 5, 6 and 7. No new research, memory or orchestration phase is introduced.

## Capabilities

### New Capabilities

- `dice-resolution`: model dispatch, bounded notation, secure immutable rolls, manual requests, visibility and override audit.

### Modified Capabilities

- `gatekeeper`: optional uncertainty check descriptors within the existing ruling call.
- `turn-loop`: durable resolution checkpoint between rulings and narration; retry and exchange semantics.
- `validator-loop`: binding roll facts and block-severity contradiction checks in the existing validator pass.
- `fight-chapter-split`: automatic continuation yields to player input when the resolved resolution interface requires exchange choices.

## Impact

New resolution modules and SQL migration; universe-version and standalone-story configuration; server actions; turn panel and chapter reader; Gatekeeper schema; turn/context/validator integration; local SQL security coverage and architecture documentation. No additional package or model role is required. Existing GM-only schema-field Roll controls (`rollPool`, `resolveRollBound`) retain their authoring purpose and permissions; they do not create action receipts.

## Non-goals

No entity mutation from dice, initiative engine, full battle simulator, opposed rolls, advantage/exploding/keep-drop dice, automatic rerolls, public randomness proof, deployment, or migration execution in this spec task. Engine branches on genre, universe or media type and hardcoded stat names are forbidden. Existing stories default to `none` and retain their current generation behavior.

## Owner decisions

These are recommended implementation defaults, not recorded owner approvals:

| Choice | Recommended default |
|---|---|
| Activation | Opt in per new universe version or standalone story; existing stories stay `none`. |
| Initial single-die convention | d20, configured tiers 8/12/16/20, natural 1/20 criticals, partial on a miss by 1 or 2. |
| Initial pool convention | d6, face 5+ counts a hit; tiers require 1/2/3/4 hits; one short is partial. |
| Hidden-result audience | `gm_only`; alternative `all_members`, with public markers in both cases. |
| Player free rolls | Players and owner/GM may roll while the turn is open; spectators read only; free rolls never bind narration automatically. |
| Reroll requests | Ask GM; ship outcome override with a required public reason. Actual replacement-roll workflow deferred. |
| Exchange pacing | One committed roll set per submitted exchange; stop before first blow and at a meaningful next decision. |

## Model complexity

High: concurrent idempotency, secret projection, retry durability and narrative evaluation require careful reasoning and integration evidence. Planning/spec authoring uses this dispatched Codex Reviewer session; Manager review uses the supplied Claude Opus 5.5 lane. Builder implementation and independent review use the project's assigned Codex lanes with strong reasoning; lighter Codex or Anthropic Sonnet/Haiku-class sessions may handle bounded documentation only after contracts stabilize. These are advisory allocations within the owner's existing plans, not paid API requests or claims about model availability. Escalate to Manager when security or retry invariants remain unresolved; do not silently move critical work to a lighter model. Runtime roles remain `gatekeeper`, `narrator`, `validator`, resolved from `stories.model_config`, including local presets.

## Checkpoint and claim

Reviewer claim: only `openspec/changes/dice-roll-system/` and the specified done note, plus the template-required append-only done-note log; no application or migration writes. Authoritative stage: all planning artifacts complete, CLI validation passed; next: Manager review, then authorized Phase A. Continue from `npx --offline openspec status --change dice-roll-system --json` after any model switch; read this handoff, design, specs and tasks before continuing. Implementation requires Manager review. Final verification and claim release are recorded in the done note.
