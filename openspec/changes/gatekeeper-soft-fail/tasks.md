## 1. Engine — the fallback verdict

- [x] 1.1 In `apps/web/src/lib/engine/gatekeeper.ts`: add a module const `FALLBACK_VERDICT: GatekeeperVerdict` — `verdict: 'allow_with_limits'`, `reasoning` a `FALLBACK — the Gatekeeper could not adjudicate this action …` string that tells the Narrator to use judgment within the character's established capabilities and the universe's ceiling and not treat it as a free power jump; `imposed_limits`/`suggested_alternative`/`narrative_cost` omitted.
- [x] 1.2 In `runGatekeeperCall`'s `catch (error)`: `if (error instanceof StructuredOutputError) return FALLBACK_VERDICT;` then `throw error;` for everything else. Remove the dead `throw new GatekeeperOutputError(error)` line; keep the `GatekeeperOutputError` class and its export.
- [x] 1.3 Confirm `evaluateProposal` still calls `persistProposal(args, verdict)` with the returned verdict — the fallback verdict persists as a `proposals` row with `verdict = 'allow_with_limits'` and the `FALLBACK —` reasoning, no `persistProposal` change.
- [x] 1.4 Confirm `evaluateTurnProposals` in `turns.ts` needs no change — a fallback verdict renders as a normal `allow_with_limits` ruling line into the Narrator prompt.

## 2. Engine — tests

- [x] 2.1 In `apps/web/src/lib/engine/gatekeeper.test.ts`: retarget the "retry exhaustion raises typed error and turn fails" test — `evaluateProposal` does NOT throw when `callStructured` throws `StructuredOutputError`; it returns `{ verdict: { verdict: 'allow_with_limits', reasoning: /^FALLBACK —/ }, suppressed: false }` and writes a `proposals` row with `verdict === 'allow_with_limits'`.
- [x] 2.2 Add a test: a non-`StructuredOutputError` thrown from `callStructured` (e.g. a plain `Error('network down')`) still propagates out of `evaluateProposal` and no `proposals` row is written.
- [x] 2.3 Confirm the existing "usage logged on failure" expectation still holds — `callStructured`'s mock still records a usage row on the failing attempt; the fallback path does not suppress it.

## 3. Docs & verification

- [x] 3.1 `docs/docs/architecture/validation-gatekeeping.md`: add a short "Gatekeeper fallback" note — an unparseable verdict after retry degrades to a fallback `allow_with_limits` (Narrator told to use judgment, bounded) and a fallback-marked `proposals` row, rather than failing the turn; a transport/auth/budget failure still fails the turn; the local preset points `gatekeeper` at Dolphin3-8B as the primary mitigation. `npm run build` in `docs/` clean.
- [x] 3.2 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass.
- [x] 3.3 Manual check on the live local NarutoLarp story: retry the turn that failed with "Gatekeeper model call failed to produce parseable output after retry" — it now publishes. If the local model still can't parse, a `proposals` row with `verdict = allow_with_limits` and a `FALLBACK —` reasoning appears on the Consistency tab; the chapter still generated.
- [x] 3.4 `openspec validate gatekeeper-soft-fail` passes; run `openspec archive gatekeeper-soft-fail` after merge.
