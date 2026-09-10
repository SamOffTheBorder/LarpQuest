## Why

Two problems surface for an owner who controls several characters:

1. **The turn panel labels every character-action section `GM — Character action · <name>`.** It reads as if a privileged "GM tier" is acting. The label is cosmetic, but it is confusing and there is no way to make it read as the character acting.
2. **The Gatekeeper never actually runs.** `submitAction` only sends `content` and `entityId` — it never sends a `proposal` — so `proposalSubmissions` is always empty, `evaluateTurnProposals` returns `[]`, and no per-character plausibility ruling is ever produced or threaded into the Narrator prompt, for any turn, for anyone. The Narrator writes from raw action text with no bound from the character's sheet or the progression model. That is why controlling five characters feels like "anything can happen."

## What Changes

- **Per-account character-action label style.** A new `user_preferences` column lets each account pick how a character-action section in the turn panel is headed: `Player — Character action · <name>`, `Character action · <name>`, or just `<name>`. Default is `Player — Character action · <name>`. The `GM — Story action` section (no character attached) is unaffected. Exposed on the existing Appearance settings page (or a new preferences section).
- **Gatekeeper runs on every character action.** A character-attached submission's action `content` is threaded through as its `proposal`, so `evaluateTurnProposals` evaluates each character action against that character's entity sheet, the story's active progression model, and universe rules — producing a per-character verdict (`allow` / `allow_with_limits` / `reject`) and `imposed_limits` that go into the Narrator prompt. This reverses the current model where most submissions carry no proposal; a plain action now gets a ruling. **BREAKING** for the `gatekeeper` capability's "No proposal skips evaluation" expectation: a character-attached submission always triggers evaluation.
- **Per-submission "take as fact — bypass rules" flag.** A new boolean on the submission, settable only by a user holding role `owner` or `gm`, marks that one character action as authoritative: the Gatekeeper is skipped for it, no `proposals` row is written for it, and the Narrator prompt states that action is a given rather than an attempt. Each use writes a `canon_exceptions`-style audit record so a bypassed action is not silent.
- Story actions (GM narration, no entity) are never gatekept — unchanged, and now explicit in the spec.

## Capabilities

### New Capabilities
- `character-action-preferences`: The per-account setting that chooses how a character-action section in the turn panel is labelled, persisted on `user_preferences` and read wherever the turn panel renders. Purely presentational; no engine behavior depends on it.

### Modified Capabilities
- `gatekeeper`: A character-attached submission's `content` is treated as its proposal, so the Gatekeeper evaluates every character action (not only explicit "request for something new" proposals). Adds a per-submission owner/GM `take_as_fact` bypass that skips evaluation for that action and records an audit row. "No proposal skips evaluation" narrows to "a submission with no entity and no proposal skips evaluation."
- `turn-loop`: The submission input gains an optional owner/GM-only `takeAsFact` flag; a character-attached submission's `content` is what the Gatekeeper rules on. Submission persistence, one-live-turn, and lock semantics are unchanged.
- `canon-exceptions`: The override record is extended to cover a pre-emptive per-action bypass (`take_as_fact`), not only a post-hoc override of an existing flag or verdict. The append-only, owner/GM-only, reason-or-context-required shape is preserved.

## Impact

- **Migrations**:
  - `user_preferences` gains `character_action_label text not null default 'player-prefixed' check (character_action_label in ('player-prefixed', 'plain', 'name-only'))`. RLS already restricts the table to `user_id = auth.uid()`; no policy change.
  - `submissions` gains `take_as_fact boolean not null default false`. Existing submission RLS (`user_id = auth.uid()` for insert/update) still applies; the owner/GM-only constraint on *setting it true* is enforced in the engine write path (`createSubmission` / `updateSubmission`), matching how "owner/GM may submit for any entity" is already enforced there.
  - `canon_exceptions` (or a sibling `action_facts` audit table — decided in design): a row per `take_as_fact` use recording `story_id`, `entity_id`, the action text, `created_by`, `created_at`.
- **`apps/web/src/lib/appearance/types.ts`, `.../get-preferences.ts`, `.../actions.ts`**: add `characterActionLabel` to `AppearancePrefs` (or a parallel `TurnPrefs`), its parser, and its upsert.
- **`apps/web/src/app/settings/appearance/`**: a control for the three label styles.
- **`apps/web/src/app/stories/[storyId]/turn-panel.tsx`**: receive the viewer's label preference and render the character-section heading from it; keep `GM — Story action` as-is. `submission-form.tsx` gains an owner/GM-only "take as fact — bypass rules" checkbox for character sections.
- **`apps/web/src/app/stories/[storyId]/actions.ts`**: `submitAction` sends the character `content` as `proposal` for entity-attached submissions and passes `takeAsFact` through; validates the flag is only honored for owner/GM.
- **`apps/web/src/lib/engine/turns.ts`**: `submissionInputSchema` gains `takeAsFact`; `createSubmission`/`updateSubmission` reject a true flag from non-owner/GM; `buildTurnContext` carries `takeAsFact` and (for entity-attached submissions) uses `content` as the proposal; `evaluateTurnProposals` skips a `takeAsFact` submission (writing the audit row instead) and adds a "treat as established fact" line to the Narrator ruling list for it.
- **`apps/web/src/lib/engine/gatekeeper.ts`**: no signature change; it already evaluates one proposal against one entity. The audit-row write for a bypass lives in the turn path.
- **Docs**: `docs/docs/architecture/validation-gatekeeping.md` note that character actions are gatekept and how the bypass works; `docs/docs/architecture/turn-loop.md` cross-reference.
- No engine conditional on genre, universe, or media type is added; dispatch stays on submission shape and role only.

## Non-goals

- **No separate "attempt" field.** The character action text itself is the proposal; there is no second short input. A user who wants a narrower thing ruled on phrases the action that way.
- **No gatekeeping of the GM story action.** World narration with no entity is the GM's authored world, not an attempt; it is never evaluated.
- **No per-character label overrides.** The label style is one account-wide setting, not per-story or per-character.
- **No change to `allow_with_limits` / `reject` handling in the Narrator prompt** beyond now receiving rulings it previously never got — the threading mechanism (`gatekeeper` spec, "Ruling threaded into Narrator prompt") is unchanged.
- **No retroactive gatekeeping** of already-published chapters or in-flight turns created before this ships.
- **Not a new AI role.** The bypass suppresses a `gatekeeper` call; it does not add one.
- Phase: **Phase 8 (Polish)** — it refines the Phase 6 Gatekeeper wiring and adds a Phase 5-style account preference, without introducing a later phase's mechanics.
