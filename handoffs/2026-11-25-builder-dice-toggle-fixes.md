# Builder handoff: dice toggle fixes (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-dice-toggle-fixes.md

## Why

The review `handoffs/2026-11-25-done-dice-toggle-review.md` approved, with two small fix-now items and one task note.

## Read first

- That review, findings 1, 2 and 4
- `apps/web/src/app/stories/[storyId]/dice-actions.ts` (+test), `apps/web/src/lib/engine/dice-switch.ts` (+test), `apps/web/src/lib/engine/stories.ts` around 470 (the sibling writer)

## Scope

1. **Finding 1.** In `dice-actions.ts`, run the role/membership check before the dice-enabled check in every action, so a non-member gets the same refusal whether dice is on or off. Test: a non-member gets the identical message both ways.
2. **Finding 2.** In `dice-switch.ts`, drop `.catch({})` on the stored `turn_config` parse; on a non-object value throw a typed error like `stories.ts` does, never overwrite. Test for it.
3. **Finding 4.** Find the OpenSpec change whose tasks cover `supabase/migrations/20261123000024_dice_turn_plans.sql` and add one unchecked task: callers that pass dice material to `assembleContext`/the gatekeeper must pass `diceEnabled: await getStoryDiceEnabled(storyId)`. Run `openspec validate <change>` and paste the result. If no change covers it, say so.

## Out of scope

The two dice settings actions (owner decision), the migration itself, anything outside these files.

## Rules

Project rules 1-8. No `.env*` reads, no build, database or supabase commands, no git (including stash), no new dependency, never open campaign folders. To show tests fail on old code, copy the old file to the scratchpad; never use git.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails.

## If blocked

Write the done note saying what blocked you, then stop.
