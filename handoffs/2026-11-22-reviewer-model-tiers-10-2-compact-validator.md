# Handoff: review the compact validator contract and its switch (task 10.2)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 10.2, review 1

## Goal
Decide whether (a) a story without the new switch validates exactly as before, (b) the compact contract cannot let a model invent a rule, an entity, a severity or a contradictory answer, (c) GM-only rules and private canon stay out of the member call in both contracts, and (d) failure behaviour is unchanged. The validator decides whether a chapter is published, regenerated or failed, so a silent change to the standard path is the worst outcome.

## Read first
- `handoffs/2026-11-22-builder-model-tiers-10-2-compact-validator.md` (nine binding decisions) and `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator.md`
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D3
- Changed code under `apps/web/src`: `lib/ai/validator-call.ts`, `validator-call.test.ts` and its snapshot file, `lib/engine/validator.ts`, `validator.test.ts`, `validator-audiences.test.ts`; the `passes.validator` key in `lib/ai/roles.ts` with `roles.test.ts`; `app/stories/[storyId]/settings-actions.ts` with its test; the selector in `model-settings.tsx`
- Unchanged code it relies on (read only): `lib/engine/rule-engine.ts`, `rules/`, `lib/ai/gateway.ts` `callStructured`, `lib/engine/turns.ts` where `runValidation` is called
- The version before this job: `git show HEAD:apps/web/src/lib/ai/validator-call.ts` and `git show HEAD:apps/web/src/lib/engine/validator.ts` (read-only git commands are allowed; note that HEAD predates other accepted work today, so compare the validator prompt, schema and flow only)
- `CLAUDE.md` constraints 1, 6, 7 and 8

## Questions to answer
1. **Standard contract unchanged.** The builder's snapshot was captured after the edit. Compare yourself against HEAD: system prompt text, user prompt builder output for a fixture, response schema (including the `nullish` ids and the empty description tolerance), the filter to violated entries, the error translation. Any difference at all, including argument order, a renamed heading or a changed section fence? With the switch absent, is the standard entry selected on every path (`undefined` config, `null` config, `passes` without the key, an unknown stored value)?
2. **Selection is a table lookup** with no branch on genre, universe, media, model name or rule id. What happens for a stored value the table does not have (the schema should prevent it; what does the code do if it is there anyway)?
3. **Compact schema.** Exact unique coverage of the batch's rule ids; closed entity ids from that call's entity list; capability field null-only (the builder found no capability catalog in the validator's context: confirm from the code what the standard contract's `capability_id` could ever match today, and whether making it null-only in compact loses a suppression that works in standard: a canon exception keyed by capability); both contradictory pairs refused; detail at most 600; strict objects; null-only when a set is empty. Is the schema built per call from that call's own arguments only? Does the JSON schema handed to the provider stay within what `callStructured` already supports for enums of this size (how large can the rule and entity sets get)?
4. **Mapping.** The mapper yields the existing violation shape; description is the fixed sentence plus the model's detail; severity and suppression come only from `evaluateRules`. Can the model's `detail` text reach a member-readable field for a member rule (yes, as the standard description does today: confirm it is the same exposure, bounded at 600) and can a private batch's detail reach a member-readable field (must not)?
5. **Audience isolation in both contracts.** Member call: only member rules, public canon, its own id sets. Private batch: separate call. Does the compact prompt for the member call omit severities, and does either compact prompt include anything from the other batch? The builder says no end-to-end test inspects the compact prompt and schema of both audience calls together, only the orchestration arguments and the member schema: is that enough, and if not, which leak would go unseen?
6. **Failure behaviour.** Role `validator`, model from config; one retry with the error appended; `ValidatorOutputError` after two invalid outputs; transport, auth, timeout and budget errors propagate; no fallback from compact to standard; zero rules makes no call; one usage row per attempt; `MAX_BLOCK_RETRIES` and the three outcomes untouched.
7. **The switch.** `passes.validator` optional, two values, strict; settings action stores only the non-default value, removes the key for the default, keeps the other switches, removes `passes` only when empty; a profile apply and a reset keep it; the selector is inside the owner and GM gated form; an invalid submitted value is refused with the existing error path. Does adding the key change parsing of any existing stored config?
8. **Dice.** Nothing dice-specific was added; the two reserved reason codes exist only in the list.
9. **Tests.** Which test fails if: the standard prompt changed by one word; the compact schema accepted a duplicate rule id; the mapper took severity from the model (it cannot carry one: what stops a future field); the member call received a private rule id; compact fell back to standard after two invalid outputs; the settings action dropped `gatekeeper` when saving `validator`. Name any that would not. Is the nonce-normalised snapshot a sound way to pin the standard prompt?
10. Is task 10.2 accurately ticked?

## Scope
- **Do:** read; read-only git (`git show`, `git diff` without writing); from `apps/web` run `npx vitest run src/lib/ai/validator-call.test.ts src/lib/engine/validator.test.ts src/lib/engine/validator-audiences.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** builders are editing `src/lib/ai/gateway.ts` and its test, `src/lib/engine/baseline.ts`, `src/app/stories/new/guided-actions.ts`. A failure located only there is theirs: rerun once, then report it with its location.
- **Do not:** edit any source, spec, migration, snapshot or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-10-2-compact-validator-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
