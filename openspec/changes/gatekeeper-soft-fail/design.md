## Context

`character-action-labels-and-gatekeeping` routed every character action through `evaluateProposal` as a proposal. On a fully-local deployment the `gatekeeper` role (Qwen3-14B) fails `gatekeeperVerdictSchema` parsing frequently, and the existing rule — `gatekeeper` spec, "Retry exhaustion raises typed error and turn fails" — turned that into hard turn failures.

Call path: `runGatekeeperCall` → `callStructured(role: 'gatekeeper', schema: gatekeeperVerdictSchema)`. `callStructured` runs `MAX_STRUCTURED_ATTEMPTS = 2` (one shot + one retry with the parse error appended), writes a `usage_log` row per attempt, and throws `StructuredOutputError` if the last attempt still won't parse. `runGatekeeperCall` currently catches `StructuredOutputError` and re-throws it as `GatekeeperOutputError`; anything else propagates unchanged. `evaluateProposal` then `persistProposal`s the verdict and returns it; `evaluateTurnProposals` in `turns.ts` renders it into the Narrator ruling line.

Primary mitigation already landed: `LOCAL_MODEL_PRESET.gatekeeper = dolphin3-8b` (same model, same reason as `validator`). This change is the safety net.

Constraints: no schema change / migration; no new AI role; no engine branch on genre/universe/media type; `usage_log` on every model call including failures (already satisfied by `callStructured`).

## Goals / Non-Goals

**Goals:**
- An unparseable Gatekeeper verdict after retry does not fail the turn — it degrades to a visible, bounded `allow_with_limits`.
- The degrade path leaves the same artifacts a real verdict does: a Narrator ruling line and a `proposals` row, both marked as a fallback so it is auditable.
- A genuine call failure (transport / auth / budget) still fails the turn.

**Non-Goals:**
- Changing the retry count or the retry prompt.
- Softening the `validator` loop.
- A new `proposals` column for the fallback marker (it goes in `reasoning` text).
- Any change to `evaluateTurnProposals` (a fallback verdict flows through it unchanged).

## Decisions

### D1. `runGatekeeperCall` catches only `StructuredOutputError` and returns `FALLBACK_VERDICT`

```ts
const FALLBACK_VERDICT: GatekeeperVerdict = {
  verdict: 'allow_with_limits',
  reasoning:
    'FALLBACK — the Gatekeeper could not adjudicate this action (its ruling could ' +
    'not be parsed after a retry). Narrator: use your own judgment. Keep the ' +
    "acting character within its established capabilities and the universe's " +
    'ceiling; do not let this action be a free power jump.',
};
```

In the existing `catch (error)`:

```ts
if (error instanceof StructuredOutputError) {
  return FALLBACK_VERDICT;   // was: throw new GatekeeperOutputError(error);
}
throw error;                  // transport / auth / budget still propagates
```

`GatekeeperOutputError` stays exported and defined — it is no longer thrown from this path, but keeping it avoids a breaking removal and a future non-parse condition could reuse it. (Tasks: leave the class; drop the now-dead `throw` site.)

`persistProposal` is already called by `evaluateProposal` with whatever verdict `runGatekeeperCall` returns, so the fallback verdict is persisted with `verdict = 'allow_with_limits'` and `reasoning` = the `FALLBACK —` string. No change to `persistProposal`. The `FALLBACK —` prefix is the "marked as a fallback" the spec requires; the Consistency tab and the new Rules-tab exception views render `reasoning` verbatim, so it is visible wherever a proposal's reasoning shows.

*Alternative considered:* a `proposals.is_fallback boolean` column. Rejected — a migration for a marker that a text prefix conveys just as well, and every current reader of `proposals` already surfaces `reasoning`.

*Alternative considered:* fallback to `reject`. Rejected — a parse failure is the *model's* fault, not the player's; punishing the action with a rejection because the tooling stumbled is the wrong default. `allow_with_limits` with an explicit "no free power jump" instruction hands the call to the Narrator, which is the component actually equipped to write a bounded outcome.

### D2. `evaluateTurnProposals` unchanged

It already builds `- <entity> proposed: "<text>" — verdict: allow_with_limits. <reasoning>` from whatever `evaluateProposal` returns. A fallback verdict yields a correct, if fallback-flavored, ruling line. Nothing to touch.

### D3. Failure behavior, precisely

| Failure | Before | After |
|---|---|---|
| Response parses on attempt 1 or 2 | verdict used | unchanged |
| Response unparseable after retry | `GatekeeperOutputError` → turn `failed` | `FALLBACK_VERDICT` → Narrator ruling line + fallback `proposals` row → turn proceeds |
| Transport / auth / budget error from `callStructured` | error propagates → turn `failed` | unchanged — still propagates → turn `failed` |
| `usage_log` on a failed attempt | written by `callStructured` per attempt | unchanged |
| Canon-exception suppressed proposal | short-circuits to `SUPPRESSED_VERDICT`, no model call | unchanged |

No timeout / retry semantics change: `callStructured`'s internal retry is the only retry, and it is untouched.

## Risks / Trade-offs

- **[A weak model that always fails parsing turns the Gatekeeper into a no-op (`allow_with_limits` every time)]** → True, and acceptable as a degraded mode: the Narrator still gets a "keep it bounded" instruction, and the `proposals` row makes the degradation visible for anyone reviewing the story. The real fix for that user is a capable `gatekeeper` model (D1's referenced preset move, or a hosted model); this change stops a tooling failure from blocking play while they get there.
- **[The `FALLBACK —` reasoning could be mistaken for a real ruling by a casual reader]** → The prefix is explicit and the text says why. The Consistency tab shows `verdict` + `reasoning` together, so it reads as "allow_with_limits — FALLBACK, could not adjudicate", not as a considered limit.
- **[Hosted stories now also soften on a parse failure]** → Yes, uniformly — but a capable hosted model effectively never exhausts the retry on this schema, so in practice this only ever fires locally. Making the behavior model-independent is simpler and safer than a "local only" branch (which would also be an engine branch on deployment shape, against the project's dispatch discipline).

## Migration Plan

1. No database migration. No `database.types.ts` change.
2. `gatekeeper.ts`: add `FALLBACK_VERDICT`; in `runGatekeeperCall`'s catch, `return FALLBACK_VERDICT` for `StructuredOutputError`, keep `throw error` for everything else. Remove the dead `throw new GatekeeperOutputError(...)` line; keep the class export.
3. `gatekeeper.test.ts`: retarget the retry-exhaustion test (no throw; returns `allow_with_limits`; `reasoning` starts `FALLBACK —`; a `proposals` row is written with `verdict = 'allow_with_limits'`). Add a test that a thrown non-`StructuredOutputError` from `callStructured` still propagates out of `evaluateProposal`.
4. Docs: `validation-gatekeeping.md` gets a short "Gatekeeper fallback" note; `local-deployment.md` already covers it (added with the preset move).
5. **Rollback:** revert the catch branch to `throw new GatekeeperOutputError(error)`. Nothing persisted changed; a `proposals` row written during the soft-fail window is a valid `allow_with_limits` row with a descriptive reasoning — harmless if the behavior is reverted.
6. Verify: `apps/web` `npm test` / `typecheck` / `build`; docs build; retry the live NarutoLarp turn that was failing and confirm it now publishes, with a `FALLBACK —` `proposals` row visible on the Consistency tab if the local model still can't parse.

## Open Questions

- **Should a story accumulate a visible warning after N consecutive fallback verdicts** ("your Gatekeeper model is unreliable — consider changing it in settings")? Useful, but out of scope; this change is the mechanism. A follow-up could add the nudge.
