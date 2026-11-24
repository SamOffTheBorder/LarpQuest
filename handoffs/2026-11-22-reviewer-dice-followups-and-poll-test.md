# Handoff: review two small jobs: dice part 2 follow-ups, and the poll-action generation tests

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author of both, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 2.6 and review follow-ups; `creator-mode-and-viewer-polls` task 4.2 (test gap), review 1 of each

## Goal
Two independent verdicts in one note. Part A: the dice follow-ups changed accepted code; decide that nothing a caller receives changed except what was asked. Part B: four new tests claim that an action made by confirming a viewer poll goes through generation like any other; decide whether they prove it.

## Part A: dice follow-ups
Read: `handoffs/2026-11-22-builder-dice-b2-followups.md` (eight decisions and the Round 2 section), `handoffs/2026-11-22-done-dice-b2-followups.md`, the two reviews it answers (`…done-dice-phase-b2a-services-review.md` F3, F4, F6, F8, F10; `…done-dice-phase-b2b-universe-config-review.md` follow-ups), then `apps/web/src/lib/engine/dice.ts` and `dice.test.ts`, the dice actions in `apps/web/src/app/stories/[storyId]/settings-actions.ts` and their test, the four universe function entries in `apps/web/src/lib/supabase/database.types.ts`, `apps/web/src/lib/engine/universes.ts` (two casts removed) and `universes.test.ts`, `supabase/tests/dice_universe_config.sql`, `openspec/changes/dice-roll-system/tasks.md`.
Questions:
1. **List batching (F3).** The done note says the builder "excluded hidden-only overrides for unprivileged viewers". Is what each role receives from `listDiceRolls` and `getDiceRoll` exactly what it received before, for a plain roll, an overridden roll, a hidden roll and a hidden overridden roll (compare the projection logic; the single projection function must still be the only path)? Is anything now fetched or skipped per role in a way that could leak, or that drops something a GM used to get? Is the batch query scoped to the story and to the listed roll ids? Does the query count stay constant with the number of rolls, and does the test pin it?
2. **Id validation (F4).** Both read paths parse both ids before any query; the builder could not show the invalid-turn assertion failing on its own: does it actually exercise `turnId`?
3. **F6 and F8.** The not-hidden and binding arguments are pinned. Clearing: empty model with empty config calls the service with null and null; empty model with a config is refused; `none` unchanged; the actor still comes only from the session.
4. **Types (2.6).** The four entries against the generated reference at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\gen.types.ts` if you can read it, otherwise against migrations 020 and 022; the two removed casts are type-only; nothing else in the file changed that you can see.
5. **Universe tests and the SQL test.** Do the hardened TypeScript tests now fail for: a publish that drops the settings, invalid settings reaching a model call or RPC, a read that omits the two columns? In `dice_universe_config.sql`: real role switches with JWT claims for the refused calls; the fork fixture has a private row and the test asserts it was not copied while the settings were; an oversized config is refused; the file now opens with `begin;` and ends with `rollback;` (round 2) and no statement sits outside them. The Manager ran it at 7:53 PM: all assertions passed and the row counts of users, universes, versions, private rows, stories and members were identical before and after.
6. Is task 2.6 accurately ticked; is the changed task wording harmless?

## Part B: poll-action generation tests
Read: `handoffs/2026-11-22-builder-creator-poll-gatekeeper-test.md`, `handoffs/2026-11-22-done-creator-poll-gatekeeper-test.md`, the four new tests in `apps/web/src/lib/engine/turns.test.ts` (find them by the done note), the generation path in `apps/web/src/lib/engine/turns.ts`, and the addendum in `openspec/changes/creator-mode-and-viewer-polls/verification.md`.
Questions:
7. Do the tests run the real generation path with only the model and database boundaries mocked? For each of the four cases in the brief: what exactly is asserted (arguments, not just calls)? Would case 2 fail if the production code made an extra model call for a poll-made action? Would case 3 fail if the poll id were added to a Gatekeeper or narrator prompt? Does case 4 really reach the moderation block and the reopened turn?
8. Do the mocks represent a poll-made submission the way the confirmation function writes it (content, proposals, entity, the pointer)? Anything about the real function's output that the fixture gets wrong and that would change the conclusion?
9. Is the verification addendum accurate, and can task 4.2 be ticked on the strength of these tests plus the record already in that file?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run src/lib/engine/dice.test.ts src/lib/engine/universes.test.ts src/lib/engine/turns.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads`, then the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** a builder is finishing the experimental-model job (the full suite currently has one failing test, `scripts/model-bakeoff.test.ts:144`, caused by that job and being fixed in it; `roles.ts`, the model pickers, `deployment-preflight.ts`, the entity and world pages are in motion). Another builder is adding the dice turn panel (new files under `app/stories/[storyId]/dice-*`, `components/dice-roll-log*`, edits to `turn-panel.tsx`, `page.tsx`, `rate-limit.ts`, and a small additive export in `resolution-models.ts` with `dice.ts` schemas importing it). Report failures located only there with their location and move on; rerun once if one looks transient.
- **Do not:** edit any source, spec, migration or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-followups-and-poll-test-review.md`: for each part, ranked findings with file and line and a root cause, each marked fix-now or owner-decision, then real check output, what was run versus read, and one verdict line per part: `Part A: APPROVE` or `CHANGES NEEDED`; `Part B: APPROVE` or `CHANGES NEEDED`.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
