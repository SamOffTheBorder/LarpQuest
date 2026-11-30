# Done: review of dice toggle fixes (2026-11-25)

Handoff: `handoffs/2026-11-25-reviewer-dice-toggle-fixes.md`. Reviewer: Claude Opus. Builder: Claude Sonnet. Builder's done note: `handoffs/2026-11-25-done-dice-toggle-fixes.md`.

## Verdict

**APPROVE.** All three items are done correctly. One trivial fix-now nit on where task 4.10 sits (finding 1); the rest is information.

## Findings (ranked)

1. **Low, fix-now (trivial).** `openspec/changes/dice-roll-system/tasks.md:41`: task 4.10 is placed after 4.9, and 4.9 is phase C's final verification and hand-off task (full test/typecheck/build, fault injection, done note, independent review). If someone works through the tasks in order, the wiring lands after the verification run that is supposed to cover it. Move 4.10 above 4.9 (keeping its number, or renumbering 4.9 to 4.10) or fold it into 4.4 (the `turns.ts` lifecycle wiring). The wording itself is correct: it names both callers (`turns.ts`, `chapter-revision.ts`), both inputs (`checks` to the gatekeeper, `dice` to `assembleContext`), both ways to get the flag, asks for a test, and points at `20261123000024_dice_turn_plans.sql`, which exists.
2. **Info.** `dice-actions.ts:67`: `reconcileRollAction` still checks the dice flag before any authorization. Same as the earlier review said: it returns `unknown` whether dice is off, the caller is not a member, or anything throws, so nothing leaks. The cost is one service-role read before authorization, which is acceptable; the lookup that follows (`getOwnDiceRollByRequest`) is scoped to the session user.
3. **Info.** `dice-switch.ts:30-31` throws a plain `ZodError`, not a named error class. That matches the sibling `stories.ts:470-471` (where `diceServiceError` wraps it). The only caller, `dice-switch-actions.ts`, maps every non-role error to "Could not save the dice setting.", so no Zod detail reaches the user. Good enough. A named class would only help if a caller ever needed to tell this failure apart from others.

## Answers to the handoff questions

1. **Yes.** `dice-actions.ts:29-30`: `holdsRole` now runs before `getStoryDiceEnabled` in `run()`, which serves all three form actions (free, check, override). A non-member gets `{ status: 'pre_refused', message: 'You may not perform this dice action.' }` with dice on or off, and there is no service-role read before authorization. The rate limit still comes first (line 27), as the existing ordering test expects. The test at `dice-actions.test.ts:29-38` checks the identical result for all three actions. Reconcile: see finding 2.
2. **Yes.** `dice-switch.ts:30-31` no longer has `.catch({})` on either `current` or `dice`. Zod 4's `z.record` rejects arrays, strings and numbers, so the write on line 32 is never reached and nothing is written. `null`/missing `turn_config` and missing `dice` still default to `{}` through `?? {}`, so a fresh story still works. Valid data merges by spreading both levels. `dice-switch.test.ts:44-51` (unchanged) still shows `media`, `chapter_format` and `dice.hiddenAudience` surviving both on and off, and the new test at `:37-43` covers array, string and number `turn_config`, plus `dice` as a string and as an array, each with no update.
3. **Wording correct; placement slightly off** (finding 1).
4. **Yes, verified by running them, not just by inspection.** In my scratchpad I made old-code copies: `dice-actions.ts` with lines 29/30 swapped back (dice check before role) and `dice-switch.ts` with `.catch({})` restored on both parses. I ran the current test files against those copies with a scratchpad-only vitest config (nothing in the project was touched). Exactly the two new tests failed and the other 24 passed:
   ```
   FAIL  dice-actions.test.ts > dice actions for a non-member > gets the identical refusal whether dice is on or off
   -   "message": "You may not perform this dice action.",
   +   "message": "Dice is turned off for this story.",
    ❯ dice-actions.test.ts:36:19

   FAIL  dice-switch.test.ts > story dice switch > throws and writes nothing when turn_config or dice is not an object
   AssertionError: promise resolved "undefined" instead of rejecting
    ❯ dice-switch.test.ts:40:56

    Test Files  2 failed (2)
         Tests  2 failed | 24 passed (26)
   ```

## Checks run (from `apps/web`)

`npx vitest run dice-actions dice-switch`:
```
 Test Files  3 passed (3)
      Tests  29 passed (29)
   Start at  02:15:10
   Duration  652ms (transform 246ms, setup 0ms, import 559ms, tests 52ms, environment 0ms)

EXIT 0
```

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT 0
```

`npm test`:
```
 Test Files  238 passed (238)
      Tests  3175 passed | 2 skipped (3177)
   Start at  02:15:21
   Duration  13.81s (transform 20.68s, setup 0ms, import 55.75s, tests 62.46s, environment 27ms)
EXIT 0
```
The `import-reference-images` / `stripSecretSections` failure the Builder reported is gone in this run; the other Builder's work appears to have caught up. It was never this change's.

## Rule note

No git, build, database or supabase commands; no `.env*` or campaign reads; no model calls. The old-code copies and the vitest config live only in the scratchpad (`C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\oldcode\`).

## Files changed

Only this note.
