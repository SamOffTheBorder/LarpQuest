# Handoff: review the model bake-off script (round 1)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` Phase D round 1 review

## Goal
Decide two things: that the production edits made for the bake-off change no behavior, and that the script cannot spend money the owner did not approve, cannot touch the database, and cannot leak a key. Whether its measurements are good enough to choose models on is the third question.

## Read first
- `handoffs/2026-11-22-builder-model-bakeoff.md`, `handoffs/2026-11-22-builder-model-bakeoff-round1.md` and `handoffs/2026-11-22-done-model-bakeoff-round1.md`
- `apps/web/scripts/model-bakeoff.ts`, `apps/web/scripts/bakeoff/` (contracts, fixtures, candidates, `prices.snapshot.json`, `shim.cjs`, `README.md`), `apps/web/scripts/model-bakeoff.test.ts`, `apps/web/src/lib/ai/model-bakeoff.test.ts`
- Production edits: `apps/web/src/lib/ai/gateway.ts` (`beforeAttempt`, `strictRouting`), `src/lib/moderation/moderate.ts`, `src/lib/engine/beat-check.ts`, `src/lib/engine/gatekeeper.ts`, `src/lib/ai/validator-call.ts`, `apps/web/.gitignore`
- `openspec/changes/model-tiers-and-pass-consolidation/specs/model-bakeoff/spec.md` and Phase D in `tasks.md`
- `handoffs/2026-11-22-done-model-role-research.md` section 4 (the source of the price snapshot)

## Questions to answer
1. **Production behavior.** For each of the four edited production modules and `gateway.ts`, compare with `git show HEAD:<path>`. Is the prompt text and call byte-identical for every input, including the GM-note stripping and truncation in the beat check? When neither `beforeAttempt` nor `strictRouting` is passed, is the gateway's request body, retry behavior, usage logging and error behavior unchanged? Note: other jobs have uncommitted edits in `gatekeeper.ts`, `validator.ts` and elsewhere (GM-only visibility); separate those from this job's edits and say which is which.
2. **Spend.** Trace every path from the command line to a network request. Can any request be sent without both `--confirm-spend` and a positive finite `--max-usd`? Is the ceiling enforced before each physical attempt including retries, with a reservation that cannot be exceeded by concurrency? What happens with a price missing from the snapshot, a price that changed in the live catalog, a response with no cost, and a streamed response that dies midway? Is the worst case bounded by the ceiling in each?
3. **Isolation.** Can the script, through any import, reach Supabase, the stored-key table, production `usage_log` or budget code, or load a `.env` file? Does `shim.cjs` trap these or only stub them? What happens if a trapped module is imported transitively by a production prompt builder?
4. **Key safety.** Where does the API key come from, and can it appear in any output file, log, error message or the manifest? Is the redaction tested with a key embedded in an error body?
5. **Measurement quality.** Are the 24 known-answer cases unambiguous (one defensible answer each)? Does scoring reward a correct answer in different wording and punish a schema-valid wrong one? Is the Gatekeeper tested per action as production calls it today? Is the blind writer comparison really blind (no model name in the reading files, file metadata or ordering)? Are the fixtures original (no text from `NarutoLarp/`, `BlackCloverLarp/`, `HunterXHunterLarp/`)?
6. **The Jev candidate.** Is it skipped without an explicit price bound, and does the report mark it experimental? Does the route check detect that a router answered with a different underlying model?
7. **Tests.** Which acceptance tests would still pass if the spend guard were removed, or the ceiling ignored? Name them.
8. **Honesty.** Is anything in the done note or README stated as verified that was only mocked?

## Scope
- **Do:** read; run `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web`, and the offline dry run command from the done note. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec or config file. Never pass `--confirm-spend`. No network, no build, no `supabase` commands. Do not open `.env*` files.

## Return format
Write `handoffs/2026-11-22-done-model-bakeoff-round1-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
A paid run is the owner's decision each time.
