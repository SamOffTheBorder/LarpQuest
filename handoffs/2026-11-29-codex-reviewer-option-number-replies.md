# Handoff: review the option-number-reply fix

**From:** Manager (Claude)  **To:** Reviewer (Codex, Sol)  **Date:** 2026-11-29
**Done note at** `handoffs/2026-11-29-done-option-number-replies-review.md`

## Goal

Independently review Terra's fix (done note `handoffs/2026-11-29-done-option-number-replies.md`, brief `handoffs/2026-11-29-codex-builder-option-number-replies.md`). Read-only scope: write only your done note; edit no source.

## Read

- New: `apps/web/src/lib/engine/option-picks.ts`, `option-picks.test.ts`.
- Changed (the tree has many unrelated uncommitted edits; review only option-pick related hunks): `apps/web/src/lib/engine/gatekeeper.ts` (+ test), `turns.ts`, `turn-modes.ts` (+ test).
- Standard: project `CLAUDE.md` (engine rules 1-8, especially: no genre/universe/media conditionals, submissions never altered, every model call logs usage, Zod-parsed output), and the brief's in-scope and acceptance sections.

## Questions

1. Does a bare pick ("3", "3 n 2", "1 and 2", "1, 2", "option 3", "#3") resolve to the right option text for the right character, in both the batch and single Gatekeeper paths and the ruling lines? Try bold-name (`**Gino**`), `### Gino`, flat list, multi-line options, a name that is a prefix of another character's name, and a number with no matching option.
2. Is any false positive possible: a normal action (for example "3 goblins attack", "I roll a 2", "take the 3rd door") that gets rewritten?
3. Is the stored submission, the `take_as_fact` audit text and `ProposalSubmission.proposal` untouched? Does the previous chapter used come from live chapters only, and is it the newest one?
4. With `previousOptions` absent are the Gatekeeper prompt sections byte-identical to before (no `input_hash` change for existing prompts)? Is the new section marked untrusted?
5. Does the Narrator prompt change fit the existing campaign format without breaking `turn-modes.test.ts` expectations or the chapter parser's accepted Options shapes?
6. Test strength: would the tests fail if the resolution were removed from `turns.ts`? Is the wiring covered, or only the pure helpers? Note gaps.
7. Any genre/universe/media branching, new dependency, or edit outside scope.

## Checks to run

From `apps/web`: `npm test -- --configLoader native --pool threads -- option-picks gatekeeper turn-modes` (a focused run is enough), then report. No `npm run build`, no git, no Docker.

## Return format

Done note from `~/.agents/templates/done-note.md`: ranked findings with file:line, each marked fix-now or owner-decision; one-line verdicts for questions 1-7; real check output; what you did not run. If you find nothing, say so plainly.

## When blocked

Write the exact blocker in the done note; do not guess.
