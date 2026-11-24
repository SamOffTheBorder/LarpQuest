# Handoff: one Gatekeeper call for all of a turn's actions (group 8, part 2 of 2)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 8.2 and 8.4

## Goal
A story's owner or GM can switch the Gatekeeper to rule on all of a turn's unruled actions in one model call instead of one call per action. The switch is off by default, so a story that does not turn it on behaves exactly as it does after part 1. Rulings from a batch are saved and reused through the part 1 mechanism, action by action.

## Read first
- `handoffs/2026-11-22-builder-gatekeeper-rulings-group8a.md` (with its amendment and note), `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md` and the review note `handoffs/2026-11-22-done-gatekeeper-rulings-group8a-review.md`: part 1 is the base and its review is approved
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D3a and "Manager review of revision 2"; `specs/gatekeeper/spec.md`; tasks 8.2 and 8.4
- `apps/web/src/lib/engine/gatekeeper.ts` (stable prompt parts, hash, lookup before call, `record_gatekeeper_ruling`), `apps/web/src/lib/ai/gatekeeper-schema.ts`, `apps/web/src/lib/ai/untrusted.ts`, `apps/web/src/lib/ai/gateway.ts` (`callStructured`: one Zod retry, `StructuredOutputError`, one usage row per physical attempt)
- `apps/web/src/lib/engine/turns.ts` (`evaluateTurnProposals`), `apps/web/src/lib/ai/roles.ts` (the strict model config schema with `tiers`), `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `model-settings.tsx`
- `CLAUDE.md` constraints 1, 6, 7, 8

## Manager decisions (binding; they amend D3a where they differ)
1. **The switch.** An optional strict key in the story's model config: `passes: { gatekeeper: 'per_action' | 'batch' }`. Absent means `per_action`. It is not a model choice: applying a profile or clearing tiers leaves it as it is, and a config without it resolves and serializes exactly as before. Owner and GM may change it; one labelled control in the advanced part of the model settings, off by default. No default changes anywhere.
2. **When a batch is used.** In `evaluateTurnProposals`, after bypasses (`take_as_fact`), suppressed actions and saved rulings are handled as in part 1, count the actions still unruled. Zero: no call. One: the existing per-action call. Two or more with the switch on: batch calls of at most 8 actions each. The mode is read once per generation from the config already loaded for that generation; a settings change during a generation does not affect it.
3. **The batch contract.** A new Zod schema built per call from the ids in that batch: `actions` is an array with exactly one entry per id, no duplicates, no foreign ids; each entry has `submission_id` (enum of the batch's ids) plus the fields of the existing per-action verdict (`verdict`, `reasoning`, optional `imposed_limits` as an array of strings, optional `suggested_alternative`, optional `narrative_cost`), strict, every string at most 600 characters and at most 8 limits. Each entry is mapped to the existing per-action verdict type and validated against the existing per-action schema before it is saved. **No dice fields:** the dice tables and catalogs do not exist yet, and they are added when dice Phase C is built.
4. **The batch prompt.** Same system prompt as the per-action call plus a short instruction for the batch output shape. The user prompt states the shared context once (progression model, universe rules text) and then each action with its submission id and its entity in the same compact form the per-action prompt uses. All untrusted text goes through the existing fencing helper, with fresh fence ids per call. Role `gatekeeper`, model resolved from the story config as now.
5. **Identity is per action, the same as part 1.** A ruling that came from a batch is saved under the same input hash the per-action path computes for that action, with mode `batch`, so either mode reuses the other's saved rulings. Derive the batch prompt's per-action content from the same stable parts function, so the hash keeps covering everything that determines a ruling.
6. **Failures.** `callStructured` already retries once on invalid output. If it then raises `StructuredOutputError`, rule each action of that batch through the existing per-action call (which keeps its own retry and its visible `FALLBACK` ruling) and save those with mode `per_action_fallback`. A transport, auth, timeout or budget error propagates: the turn fails retryably, actions already saved stay saved, and no per-action fallback call is made. The fallback choice is not stored on the turn: on a later retry only the actions still unruled are batched again. State this bound in the done note (at most two extra batch attempts per retry).
7. **Usage.** One usage row per physical batch attempt, role `gatekeeper`, written by the gateway as for any call. No per-action usage rows are invented for a batch.
8. **Unchanged:** what players can read (the part 1 projection, including the fixed sentence under private context), the narrator's ruling lines and their order, moderation, `take_as_fact`, suppression, the `proposals` rows, and every behavior of a story with the switch off. No migration. No genre, universe or media-type branch; no hardcoded model id.

## Scope
- **Do:** `apps/web/src/lib/ai/gatekeeper-batch-schema.ts` and its test (new); `apps/web/src/lib/engine/gatekeeper.ts`, `turns.ts` (`evaluateTurnProposals` only), `apps/web/src/lib/ai/roles.ts` (the `passes` key only), `settings-actions.ts`, `model-settings.tsx` (the one control), their tests; the two task checkboxes; `docs/docs/architecture/validation-gatekeeping.md` and the call-count part of `docs/docs/reference/model-roles.md`.
- **Do not touch:** migrations and SQL tests; moderation code paths; `gateway.ts`, `untrusted.ts`; `validator.ts`, `private-universe.ts`, `stories.ts`; tier resolution logic in `roles.ts` beyond adding the key; image, bake-off, dice, creator and Cloudflare files; `package.json`, the lockfile, campaign folders, `.env*`. Do not revert anything you did not write.
- No model calls (mock them), no network, no database commands, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`. Run file-editing scripts from the project root.

## Acceptance checks
- [ ] Schema tests: 2, 4 and 8 actions accepted; a missing id, a duplicate id, a foreign id, an extra entry, an over-long string and an unknown key are each rejected.
- [ ] Engine tests through the real Gatekeeper module with the gateway and database faked: switch on with four unruled actions makes one `gatekeeper` call and saves four rulings with mode `batch`; nine actions make two calls; one action makes the per-action call; zero makes none; a retry of the same turn makes no call; a turn where two of four actions are already saved batches only the other two; a ruling saved by a batch is reused with the switch off, and the reverse.
- [ ] Invalid batch output twice: the per-action calls run for exactly that batch's actions, rulings are saved with mode `per_action_fallback`, and a per-action parse failure still yields the visible `FALLBACK` ruling. A transport error on the batch: no per-action call, nothing saved for that batch, the turn fails retryably.
- [ ] Private context: the `proposals` rows from a batch carry the fixed sentence and nulls; the narrator lines carry the full rulings in submission order.
- [ ] Switch off or absent: the calls, prompts (fence ids normalized), usage rows and saved rows are identical to part 1 (assert against the existing tests, which must pass unchanged; list any expectation you had to change and why).
- [ ] Settings: owner and GM can set and clear the switch, a player cannot; applying a profile keeps it; a config without the key round-trips unchanged; an unknown value is rejected by the schema.
- [ ] The hash-coupling test from part 1 is extended so a field added to the batch prompt's per-action content without being hashed fails.
- [ ] Focused files, the full suite and `npm run typecheck` pass (paste totals; name every failing file); `npx openspec validate model-tiers-and-pass-consolidation` exits 0.

## Return format
Write `handoffs/2026-11-22-done-gatekeeper-batch-group8b.md` from `~/.agents/templates/done-note.md`: what changed and why, files, each acceptance test by name, real check output, anything you could not do as decided, and a short table of Gatekeeper calls per turn before and after for 1, 2, 4 and 9 actions.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. Whether batch mode becomes a default is the owner's decision after a bake-off.
