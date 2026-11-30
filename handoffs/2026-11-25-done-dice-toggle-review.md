# Done: review of dice on/off switch (2026-11-25)

Handoff: `handoffs/2026-11-25-reviewer-dice-toggle.md`. Reviewer: Claude Opus. Builder: Claude Sonnet. Builder's done note: `handoffs/2026-11-25-done-dice-toggle.md`.

## Verdict

**APPROVE.** Two low-severity fix-now nits (findings 1-2), neither blocks. One owner decision (finding 3).

## Findings (ranked)

1. **Low, fix-now.** `apps/web/src/app/stories/[storyId]/dice-actions.ts:28` checks the dice flag before the role check (line 30). Anyone signed in who holds a story UUID they are not a member of gets "Dice is turned off for this story." when it is off and "You may not perform this dice action." when it is on, so a non-member can read one config bit, and it costs a service-role read before authorization. Move the `getStoryDiceEnabled` line below `holdsRole`. Same order in `reconcileRollAction` (line 67): put the flag check after the per-user lookup's authorization, or keep it as is; the reconcile path returns `unknown` either way, so nothing leaks there.
2. **Low, fix-now.** `apps/web/src/lib/engine/dice-switch.ts:29-30` uses `.catch({})`. If `turn_config` is ever a non-object (array, string), the write replaces the whole value with `{ dice: { enabled } }`, losing what was stored. The sibling writer `setStoryDiceHiddenAudience` (`stories.ts:470-471`) throws instead. Drop `.catch({})` on `current` (keep it or not on `dice`) so a malformed config fails loudly. Not reachable with normal data (`turn_config` is always an object today).
3. **Owner decision (Builder's open question).** `updateStoryResolutionAction` / `updateStoryDiceAudienceAction` (`settings-actions.ts:432`, `:447`) still save when dice is off. Recommendation: **leave them as they are.** They store inert config that does nothing while dice is off, they are already owner/GM-gated, and they delete nothing. Refusing them adds no safety. Revisit only if the owner wants "off" to mean settings are frozen too.
4. **Info, no action now.** No current caller passes dice material to the engine: `turns.ts:1235`/`:1282` (`evaluateProposals`/`evaluateProposal`) pass no `checks`, and `turns.ts:1486` / `chapter-revision.ts:148` (`assembleContext`) pass no `dice`. So nothing is missing today. When the unapplied `20261123000024_dice_turn_plans.sql` work wires dice into turns, each call must pass `diceEnabled: await getStoryDiceEnabled(storyId)` (or `isDiceEnabled(story.turn_config)` from an already-loaded row). Worth one line in that change's tasks.
5. **Info.** `setStoryDiceEnabled` reads, then writes `turn_config`, which is not atomic; a concurrent save of another key could be lost. This is the same pattern every other `turn_config` writer uses (`mode-switching.ts`, `chapter-illustration.ts`, `stories.ts:472`), so it is not new here.

## Answers to the handoff questions

1. **Off by default, fully hidden: yes.** `isDiceEnabled` (`dice-enabled.ts:12-15`) returns true only for `dice.enabled === true`; no story has that key, so every existing story is off, and the create path (`stories.ts:305-335`) never writes it, so new stories are off. When off: settings page shows only the switch and skips `getStoryDiceSettings` (`settings/page.tsx:39-58`); story page gives the turn panel `dicePanel = null` (`page.tsx:103`, rendered at `turn-panel.tsx:408` as nothing) and an empty roll-log map (`page.tsx:105`); chapters page gives an empty map (`chapters/page.tsx:52-55`), and `chapter-card.tsx:116` renders no log for `undefined`. No other page renders dice (searched `DiceRollLog`, `DiceControls`, `loadDicePanelData`, `loadChapterDiceData`). Universe-level `resolution_model` in `universes.ts`/`schema-editing.ts` is world authoring, not the story dice section, so it is correctly out of scope.
2. **Fails closed, Zod, owner/GM, merge: yes.** Zod schema in `dice-enabled.ts:10`; writer validates with `z.boolean()` and calls `requireRole(['owner','gm'])` before any read or write (`dice-switch.ts:23-24`); action re-checks the type (`dice-switch-actions.ts:14`). The merge spreads the whole `turn_config` and the whole `dice` object (`dice-switch.ts:31`), so `media.style`, `media.illustration`, `chapter_format`, `dice.hiddenAudience` and every other key survive; the test at `dice-switch.test.ts:37-44` covers `media` and `hiddenAudience` both ways. The `hiddenAudience` writer (`stories.ts:471-472`) also spreads `dice`, so it keeps `enabled`.
3. **Engine shape: right.** It is a story-config feature flag, not a genre/universe/media branch, so rule 1 holds. An explicit `diceEnabled` on `assembleContext` (`context.ts:104`, `:346`) and on the gatekeeper (`gatekeeper.ts:72-74`, applied in both `gatekeeperPromptParts` `:88` and `prepareProposal` `:168`, which covers prompt, schema, input hash and request) keeps the engine pure (no DB read inside) and fail-closed for any future caller that forgets it. The only cost is that `checks`/`dice` and `diceEnabled` must agree; dropping the material when they disagree is the right default. No current caller needs it (finding 4).
4. See finding 3: leave as is.
5. **Deletes nothing: yes.** The writer only sets `dice.enabled`; nothing touches `story_resolution`, roll tables or receipts; pages only skip reads. Past rolls stay stored, and account export (`account-export.ts:121`) still includes them.
6. **Tests fail without their code: yes, by inspection.** I did not revert code (read-only review). Each new off-case asserts behaviour the old code did not have: old `run()` called the dice services (`dice-actions.test.ts:19-27` would fail); old `assembleContext` rendered dice sections whenever `input.dice` was set (`context.test.ts:550`); old gatekeeper offered the catalog whenever `checks` was set (`gatekeeper.test.ts:668`); old pages loaded roll logs and dice settings unconditionally (`chapter-dice-page.test.ts:80-89`, `dice-settings-page.test.ts:40`); `dice-enabled.test.ts`, `dice-switch.test.ts`, `dice-switch-actions.test.ts` target new modules. Gap: no test for the `.catch({})` malformed-config path (finding 2).

## Checks run (from `apps/web`)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT 0
```

`npm test`:
```
 Test Files  238 passed (238)
      Tests  3166 passed | 2 skipped (3168)
   Start at  02:09:03
   Duration  12.91s (transform 12.88s, setup 0ms, import 45.91s, tests 57.46s, environment 21ms)

EXIT 0
```
(The Builder's `cf-safety.test.ts` timeout did not recur.)

## Rule note

I ran one read-only `git diff --stat` / `git status --short` on the reviewed files before re-reading the handoff's "No git" rule. Nothing was written. No other git, build, database or supabase command; no `.env*` or campaign reads; no model calls.

## Files changed

Only this note.
