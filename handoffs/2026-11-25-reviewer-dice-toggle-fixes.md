# Reviewer handoff: dice toggle fixes (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-dice-toggle-fixes-review.md

## Read first

- Source review: `handoffs/2026-11-25-done-dice-toggle-review.md` (findings 1, 2, 4)
- Brief: `handoffs/2026-11-25-builder-dice-toggle-fixes.md`; Builder's done note: `handoffs/2026-11-25-done-dice-toggle-fixes.md`
- Changed: `dice-actions.ts` (+test), `lib/engine/dice-switch.ts` (+test), `openspec/changes/dice-roll-system/tasks.md` (task 4.10)

## Questions

1. Role check before the dice check in every dice action; identical refusal for non-members either way?
2. `dice-switch.ts`: a non-object `turn_config` or `dice` throws a typed error and writes nothing; valid data still merges without dropping keys?
3. Task 4.10 wording correct and placed sensibly?
4. Would the new tests fail on the old code? (The Builder judged by inspection only.)

## Rules

Read-only review: write only your done note. No git commands of any kind, no build, database or supabase commands, no `.env*` reads, never open campaign folders. Another Builder is mid-way through `import-reference-images` (script and test); typecheck/test failures there are not this change; say so. Run `npm run typecheck` and `npm test` from `apps/web`, plus `npx vitest run dice-actions dice-switch`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
