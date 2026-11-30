# Done: dice on/off switch, off by default (2026-11-25)

Handoff: `handoffs/2026-11-25-builder-dice-toggle.md`. Builder: Claude Sonnet. Review pending (Claude Opus).

## What was done

Per-story flag `stories.turn_config.dice.enabled`. No migration. Zod-validated and fail-closed: anything other than `dice.enabled === true` is off, so every existing story is off.

- Helper `isDiceEnabled(turnConfig)` (pure) plus `DICE_OFF_MESSAGE`.
- Server reader/writer `getStoryDiceEnabled(storyId)` and `setStoryDiceEnabled(storyId, actorId, enabled)`. The writer is owner/GM only (`requireRole`) and merges `dice.enabled` without touching other `turn_config` keys, `dice.hiddenAudience`, the resolution model/config or past rolls. I put these in a new file rather than `stories.ts`, because the image-consistency work in `stories.ts` is under review.
- Server action `setDiceEnabledAction` and client component `DiceSwitch`, in new files. The existing illustration/settings code was not changed apart from additive lines in `settings/page.tsx`.
- Engine entry points are fail-closed and take an explicit flag. Nothing calls them yet (dice context and checks have no callers today), so any future caller must pass `isDiceEnabled(...)` or gets no dice material:
  - `assembleContext` has `diceEnabled?: boolean`. Dice binding sections render only when it is `true`.
  - `gatekeeper` (`EvaluateProposalArgs`, `gatekeeperPromptParts`) has `diceEnabled?: boolean`. Without `true` the check catalog is dropped (no CHECK_INSTRUCTION, no "Usable checks" section, no check schema, no check request).
- No genre/universe/media conditionals (rule 1): it is a story-config feature flag.

## Every place that checks the flag

1. `apps/web/src/lib/engine/dice-enabled.ts`: `isDiceEnabled` (the single definition).
2. `apps/web/src/lib/engine/dice-switch.ts`: `getStoryDiceEnabled` (reads and applies it).
3. `apps/web/src/lib/engine/context.ts`: `input.diceEnabled === true` before rendering dice sections.
4. `apps/web/src/lib/engine/gatekeeper.ts`: `withDiceGate`, used in `prepareProposal` (covers `evaluateProposal`/`evaluateProposals`) and `gatekeeperPromptParts`.
5. `apps/web/src/app/stories/[storyId]/dice-actions.ts`: the shared `run()` for free roll, configured check and override refuses with "Dice is turned off for this story." (`pre_refused`). `reconcileRollAction` returns `unknown`. Both run after the rate limit.
6. `apps/web/src/app/stories/[storyId]/dice-switch-actions.ts`: write path (owner/GM enforced in `setStoryDiceEnabled`).
7. `apps/web/src/app/stories/[storyId]/settings/page.tsx`: shows `DiceSwitch` always, renders the `DiceSettings` card and reads dice settings only when on.
8. `apps/web/src/app/stories/[storyId]/page.tsx`: when off, no dice panel data (so turn-panel dice controls are null) and no chapter roll log data.
9. `apps/web/src/app/stories/[storyId]/chapters/page.tsx`: when off, no roll log data (empty map, so no log on chapter cards).

`chapter-card.tsx` and `turn-panel.tsx` were not changed: they already render nothing for an empty map or a null panel.

## Files

New: `lib/engine/dice-enabled.ts`, `dice-switch.ts`, `dice-enabled.test.ts`, `dice-switch.test.ts`; `app/stories/[storyId]/dice-switch.tsx`, `dice-switch-actions.ts`, `dice-switch-actions.test.ts`.
Edited: `lib/engine/context.ts`, `gatekeeper.ts`, `context.test.ts`, `gatekeeper.test.ts`, `gatekeeper-gateway.test.ts` (existing dice/check tests now pass `diceEnabled: true`; new off cases added); `app/stories/[storyId]/dice-actions.ts`, `dice-actions.test.ts`, `settings/page.tsx`, `page.tsx`, `chapters/page.tsx`, `chapter-dice-page.test.ts`, `dice-settings-page.test.ts`.
Not touched: migrations, image files, agy bridge, reference images, entity pages, `stories.ts`, `settings-actions.ts`, `illustration-switch.tsx`.

## Checks (from `apps/web`)

`npm run typecheck`: `tsc --noEmit` exit clean, no errors.

`npm test` tail:
```
 ❯ src/cf-safety.test.ts (6 tests | 1 failed) 6551ms
     × runs the guard with app and repository root paths and rejects env entries 5634ms
 FAIL  Error: Test timed out in 5000ms.
 Test Files  1 failed | 237 passed (238)
      Tests  1 failed | 3163 passed | 2 skipped (3166)
```
The one failure is a 5 s timeout in `cf-safety.test.ts`, which spawns processes and ran under full-suite load. It is unrelated to dice. Re-run alone: `Test Files 1 passed (1), Tests 6 passed (6)`. I did not change it.

## Tests added

Default off for missing/invalid config; owner/GM-only save and merge preserving other keys (on and off); non-boolean rejected; actions refuse when off with no service call; context adds no dice material when off/absent and is unchanged when on; gatekeeper drops the catalog when off/absent and offers checks when on; settings page hides the dice card and skips the read when off; chapters/home pages hide the roll log when off.

## Skipped / not done

- `updateStoryResolutionAction` and `updateStoryDiceAudienceAction` in `settings-actions.ts` are not refused when off. The UI hides them, but a direct call still saves settings (harmless, nothing is deleted). Left alone to keep `settings-actions.ts` untouched while the image work is in review.
- No browser/visual check (no build or dev server per rules).

## Open questions for the owner

- Should the two dice settings actions also refuse when off (server-side hardening)?
- When a dice caller is later wired into context/gatekeeper/turn plans, it must pass `diceEnabled: await getStoryDiceEnabled(storyId)`. Worth a reviewer note against the unapplied `20261123000024_dice_turn_plans.sql` work.
