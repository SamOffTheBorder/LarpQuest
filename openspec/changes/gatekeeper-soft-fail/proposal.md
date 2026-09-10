## Why

Since `character-action-labels-and-gatekeeping`, every character action is routed through the Gatekeeper as its proposal. That made the Gatekeeper load-bearing on every turn — and on a fully-local deployment the model serving the `gatekeeper` role (Qwen3-14B) failed its strict `gatekeeperVerdictSchema` parse often enough that turns hard-failed with "Gatekeeper model call failed to produce parseable output after retry." The existing rule — a proposal that cannot be ruled on fails the turn — was written when a proposal was a rare, explicit "request for something new"; it is too brittle now that it fires on ordinary play.

The primary mitigation already landed: `LOCAL_MODEL_PRESET` moves the `gatekeeper` role onto Dolphin3-8B (the same model the preset already uses for `validator`, for the same "Qwen3 returns unusable structured output" reason). This change is the safety net for when even that is not enough.

## What Changes

- **An unparseable Gatekeeper verdict, after its one retry, no longer fails the turn.** It degrades to a synthetic `allow_with_limits` verdict whose `reasoning` states the Gatekeeper could not adjudicate this action and instructs the Narrator to use its own judgment, keeping the proposing character within its established capabilities and the universe's ceiling. `imposed_limits`, `suggested_alternative`, and `narrative_cost` are empty on the synthetic verdict.
- **The synthetic verdict is threaded into the Narrator prompt** exactly like a real `allow_with_limits`, and **is written as a `proposals` row** — with a `reasoning` prefix that marks it a fallback (no schema change; the marker lives in the text). The row's `verdict` column is `allow_with_limits`.
- **A `usage_log` row is still written** for the failed model call, unchanged — the tokens were still billed.
- **The retry is unchanged:** exactly one retry with the parse error appended before the fallback applies.
- Applies to `evaluateProposal` / `runGatekeeperCall` in `gatekeeper.ts`. The suppressed-by-canon-exception short-circuit and every parse-succeeds path are untouched.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `gatekeeper`: The "Structured verdict output" requirement's retry-exhaustion behavior changes from "raise a typed error and the turn fails" to "degrade to a synthetic `allow_with_limits` verdict that is threaded into the Narrator prompt and persisted as a fallback `proposals` row; the turn proceeds." Every other part of the requirement (the schema, the single retry with the parse error appended, usage logging on failure) is unchanged.

## Impact

- **`apps/web/src/lib/engine/gatekeeper.ts`**: `runGatekeeperCall` catches the post-retry `StructuredOutputError` and returns a `FALLBACK_VERDICT` (`allow_with_limits`, fallback-marked reasoning, no limits) instead of throwing `GatekeeperOutputError`. `GatekeeperOutputError` remains exported (it may still be thrown for a non-parse failure — an API/transport error still propagates and still fails the turn; only the *parse* failure softens).
- **`apps/web/src/lib/engine/turns.ts`**: `evaluateTurnProposals` needs no change — it already renders whatever verdict comes back into the ruling line; a fallback verdict produces an `allow_with_limits` line naturally.
- **`apps/web/src/lib/engine/gatekeeper.test.ts`**: the "retry exhaustion raises typed error" test flips to "retry exhaustion yields a fallback `allow_with_limits` verdict, persists a fallback `proposals` row, and does not throw"; a transport-error test is added to confirm a non-parse failure still throws.
- **`apps/web/src/lib/ai/roles.ts`**: no change here (the local-preset `gatekeeper → dolphin3-8b` move already landed); the proposal references it as the primary mitigation.
- **Docs**: `docs/docs/architecture/validation-gatekeeping.md` — note the fallback; `docs/docs/architecture/local-deployment.md` already mentions it (added alongside the preset move).
- **No migration. No schema change. No new AI role.** No engine conditional on genre, universe, or media type.

## Non-goals

- **No softening of a non-parse failure.** A Gatekeeper call that fails on transport, auth, or budget still throws and still fails the turn — only an unparseable *response body* after retry degrades.
- **No change to the retry count or the retry prompt.** Still exactly one retry with the parse error appended.
- **No new `proposals` column.** The fallback marker is a `reasoning` text prefix, not structured metadata.
- **No fallback for the `validator` role.** This is scoped to the Gatekeeper; the validator loop's block-retry behavior is unchanged.
- **No silent allow.** The fallback is `allow_with_limits` with an explicit "could not adjudicate — use judgment" instruction to the Narrator, never a plain `allow` and never invisible.
- Phase: **Phase 8 (Polish)** — hardening the Phase 6 Gatekeeper against a weak model, no new phase mechanics.
