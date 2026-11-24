# Handoff: compact validator, round 2: fixes from review 1

**From:** Manager  **To:** Builder (Claude Sonnet helper; round 1 was built by Codex on Terra, which is out of usage)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 10.2, round 2

## Goal
Close findings F1 and F2 of `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator-review.md` (verdict CHANGES NEEDED). Read that note first, then the round 1 brief `handoffs/2026-11-22-builder-model-tiers-10-2-compact-validator.md` (its nine decisions still bind) and the round 1 done note. The review found the standard contract byte-identical to before and audience isolation sound: keep both exactly so.

## Manager decisions (binding)
1. **F1, capability ids.** The compact contract's `capability_id` is chosen from the capability item ids that are present in the entity data serialised into that same call's prompt, so a canon exception scoped to a capability suppresses a flag under compact exactly as it does under standard. Derive the ids from the entity list the call is given, through the engine's own description of which entity fields are capability lists and where an item's id lives (the reviewer points at `apps/web/src/lib/engine/schema.ts` about lines 139 to 143; find the existing helper or type that enumerates capability items and reuse it). No guessing by field name, no literal field keys, no branch on genre, universe or media type. The set is built per call from that call's own entities only (member call and private batch each get their own). If the validator's entity input does not carry what is needed to identify capability items without a new database read, stop on this item and write exactly what is missing; do not add a query.
2. **F2, duplicate rule ids.** The compact schema is built from the unique rule ids of the batch: one answer per unique id, array length equal to the number of unique ids, a repeated or unknown id still invalid. The prompt keeps listing the rules as given (as the standard prompt does). After mapping, a duplicated id behaves exactly as it does under the standard contract today in `evaluateRules` (say in the done note what that is: which of two rules sharing an id supplies the severity). Do not deduplicate rules in `validator.ts`, `turns.ts` or the rule engine: that is existing behaviour outside this job.
3. **F3 (do providers accept this schema in strict mode with hundreds of enum values)** is a bake-off question; no code. Add one sentence to the done note's "cannot prove" list.
4. **Unchanged:** the standard contract (prompt, schema, mapping), the switch and its storage, failure behaviour, the reason-code table, everything in the round 1 decisions.

## Scope
- **Do:** `apps/web/src/lib/ai/validator-call.ts`, `validator-call.test.ts` (and its snapshot only if a compact snapshot exists and legitimately changes; the standard snapshot must not change), `apps/web/src/lib/engine/validator.ts`, `validator.test.ts`, `validator-audiences.test.ts`; append a "Round 2" section to `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator.md`.
- **Do not touch:** `rule-engine.ts`, the `rules/` folder, `schema.ts` (import from it, do not change it), `turns.ts`, `roles.ts`, the settings actions, `model-settings.tsx`, `gateway.ts` and its test (a reviewer is working on them and may break and restore `gateway.ts` briefly: a failure located only in the gateway files is not yours, rerun once), anything dice, docs, migrations, `package.json`, any `.env*` file.
- Checks from `apps/web`: `npx vitest run src/lib/ai/validator-call.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts`, then `npm test` and `npm run typecheck` (capture tsc's real exit code, not a piped one); from the repository root `npx --no-install openspec validate model-tiers-and-pass-consolidation`. No network or model call, no database commands, no build, no dev server, no new dependency, no git command that changes anything, no deletes.

## Acceptance checks
- [ ] Written first and shown failing before the fix (paste the failing summary): under compact, a flag on a rule with a capability-scoped canon exception is suppressed when the model names that capability (end to end through `runValidation` with the gateway mocked), and the compact schema accepts that capability id and rejects an id not present in the call's entities; a batch with a duplicated rule id (a research rule reusing a standard id, and the private batch's added canon rule) validates with one answer per unique id and produces the same flags the standard contract produces for the same model answer.
- [ ] The member call's capability set contains no capability id that appears only in an entity given solely to the private batch (if the two calls are given the same entities today, say so and assert the sets are built per call).
- [ ] The standard snapshot is unchanged (show `git status` or a hash for the snapshot file before and after if it is tracked; otherwise the test passing without `-u`).
- [ ] Full suite green, typecheck exit 0, spec valid (paste totals).

## Return format
The "Round 2" section in the done note: per finding what changed with file and line, where the capability ids come from, the duplicate-id behaviour, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the other, and write the question in the done note.

## Gate
None. Turning the switch on for any story remains an owner decision after the bake-off.
