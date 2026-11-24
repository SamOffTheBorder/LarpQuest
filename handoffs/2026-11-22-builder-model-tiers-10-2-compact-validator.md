# Handoff: compact validator contract behind its own switch

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 10.2

## Goal
Add a second, smaller output contract for the validator call, chosen per story by a new switch that is off by default. In compact mode the model answers for every rule with a closed set of ids and a reason code instead of free text, so a cheap judge model has less room to produce unparseable or invented output. With the switch absent, nothing changes: same prompt, same schema, same results.

## Read first
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D3 (the schema and its rules) and both Manager amendment sections; `tasks.md` 10.2
- `apps/web/src/lib/ai/validator-call.ts`, `apps/web/src/lib/engine/validator.ts`, `validator.test.ts`, `validator-audiences.test.ts`, `apps/web/src/lib/engine/rule-engine.ts`, `rules/types.ts`, `rules/exceptions.ts`
- `apps/web/src/lib/ai/roles.ts` (the `passes` object in `modelConfigSchema`, about line 204) and `roles.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts` (how `gatekeeperPass` is parsed and stored, about lines 37 to 45 and 165 to 174) and its test; `model-settings.tsx` (the Gatekeeper selector, about line 179)
- `apps/web/src/lib/ai/gateway.ts` `callStructured` (read only: how the schema, the single retry and the usage row work)
- `CLAUDE.md` constraints 1, 6, 7 and 8

## Manager decisions (binding)
1. **The switch.** `passes.validator` in `modelConfigSchema`, values `standard` and `compact`, optional; absent means `standard`. Stored the same way as the Gatekeeper switch: only the non-default value is written, choosing the default removes the key, `passes` is removed only when it would be empty, and the other pass switches are preserved. It is independent of `passes.gatekeeper` and `passes.canon`: no switch turns another on. A profile apply or reset keeps it, as it keeps the others today (check; do not change that helper unless it drops the new key).
2. **Choosing the contract is a table lookup,** keyed by the switch value, with one entry per contract (prompt builder, schema builder, mapper to the existing violation shape). No branch on genre, universe, media type, model name or rule id.
3. **The compact schema** is built per call from the ids that call was given, as in D3: one entry per rule, `rule_id` from the batch's rule ids, `violated`, `reason_code` from the fixed list in D3, `entity_id` from the entity ids present in that call's context or null, `capability_id` from the capability ids present in that call's context or null, optional `detail` of at most 600 characters; strict objects. The array length equals the number of rules; a duplicate, missing or unknown rule id is invalid; `violated: false` with any code but `no_violation`, or `violated: true` with `no_violation`, is invalid. When a call has no entity ids or no capability ids, that field accepts only null. Say in the done note where capability ids come from in the context the validator is given today; if nothing identifies them, the field is null-only and you say so.
4. **Severity and suppression stay on the server.** The compact prompt does not send rule severity to the model and the schema has no severity field. The mapper produces the existing `ValidatorViolation` shape (rule id, violated, description, entity id, capability id) so `evaluateRules` and everything after it are untouched: the description is a fixed server sentence for the reason code, followed by the model's detail when present. Reason codes and their sentences live in one table.
5. **Audience isolation is unchanged.** Member rules and the private batch stay two separate calls with separate id sets, each built only from what that call is given; a private batch's ids, canon and detail text never enter the member call's prompt, schema or result; flags from the private batch keep their GM-only marking exactly as today.
6. **Failure behaviour is unchanged.** Role `validator`, model resolved from the story's config; `callStructured`'s single retry with the error appended; `ValidatorOutputError` after two invalid outputs; a transport, auth, timeout or budget error propagates as today (no fail-open, no fallback from compact to standard within a turn); one usage row per physical attempt; zero rules makes no call; the regeneration limit (two) and `runValidation`'s outcomes are untouched.
7. **Dice rules.** D3 mentions dice binding and secret rules; that rule does not exist yet (dice Phase C adds it later). Do not add it and do not special-case it: a rule added later is one more id in the batch. The two reason codes D3 lists for it stay in the list.
8. **Settings form.** One selector next to the Gatekeeper selector, same pattern, same owner and GM gate, labelled so that an owner understands it (for example "Validator answers: Standard / Compact (closed ids and reason codes)"). No other UI.
9. **The standard contract is byte-for-byte what it is today:** prompt text, schema, mapping. Show this with a test that pins the standard prompt and schema output for a fixture before and after your change.

## Scope
- **Do:** `apps/web/src/lib/ai/validator-call.ts`, new `validator-call.test.ts`; `apps/web/src/lib/engine/validator.ts`, `validator.test.ts`, `validator-audiences.test.ts`; the additive `validator` key in `passes` in `roles.ts` with `roles.test.ts`; `settings-actions.ts` with its test; the selector in `model-settings.tsx`; tick task 10.2 when the checks pass; the done note.
- **Do not touch:** `gateway.ts` and `gateway.test.ts` (another job is editing them now), `rule-engine.ts` and the `rules/` folder, `turns.ts`, `gatekeeper.ts`, `performance-profiles.ts` unless decision 1's check shows the new key is dropped, anything dice, docs (the Manager queues a docs update), `scripts/model-bakeoff*`, migrations, `database.types.ts`, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`; from the repository root, `npx --no-install openspec validate model-tiers-and-pass-consolidation`. No network or model call (tests mock the gateway), no database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps. Other builders are editing `src/lib/ai/gateway*`, `src/lib/engine/dice.ts`, `chapters.ts` and the story page: a failure located only there is theirs; rerun once, then report it.

## Acceptance checks
- [ ] Schema tests for the compact contract: exact coverage accepted; duplicate, missing and unknown rule id each rejected; unknown entity id and unknown capability id rejected; null-only fields when a set is empty; both contradictory pairs rejected; detail over 600 rejected; an extra key (for example `severity`) rejected.
- [ ] Call tests with the gateway mocked: compact mode sends the compact prompt without severities and returns only violated rules in the existing shape; an invalid first output followed by a valid one succeeds with two attempts; two invalid outputs raise `ValidatorOutputError`; a transport error propagates unchanged; zero rules makes no call; role is `validator` and the model comes from the config in both modes.
- [ ] Orchestration tests: with the switch on, member and private batches are still two calls and neither call's prompt or schema contains an id or text of the other (plant a marker in a private rule and in private canon); a blocking rule still triggers at most two regenerations then fail; a suppressed rule (canon exception) still does not block; severity comes from the rule even if the model output could not carry one.
- [ ] Settings tests: choosing compact stores only that key; choosing standard removes it and keeps `gatekeeper` and `canon`; an invalid value is refused; a profile apply keeps it.
- [ ] The standard contract is unchanged (decision 9 test).
- [ ] Show once that removing the contradictory-pair check fails a test, and that making the member call's id set include the private batch's ids fails a test (restore, confirm restored).
- [ ] Full suite green and typecheck clean (paste totals); spec validates.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator.md` from `~/.agents/templates/done-note.md`: the table of reason codes and sentences, where the id sets come from, what the done note cannot prove (no real model was called, so nothing is known about whether a real judge model fills this contract better), real check output.

## If blocked
An additive optional key or an additive export is not a block. Stop only for something that would change existing behaviour or needs a file outside the scope; then write the question in the done note.

## Gate
None. Turning the switch on for any story, or making compact a default, is an owner decision after the bake-off and is not part of this job.
