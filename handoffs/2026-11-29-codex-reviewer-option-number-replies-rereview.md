# Handoff: re-review the option-number-reply fixes

**From:** Manager (Claude)  **To:** Reviewer (Codex, Sol)  **Date:** 2026-11-29
**Done note at** `handoffs/2026-11-29-done-option-number-replies-rereview.md`

## Goal

Confirm that your two fix-now findings in `handoffs/2026-11-29-done-option-number-replies-review.md` are closed by Terra's fixes (`handoffs/2026-11-29-done-option-number-replies-fixes.md`), and that the fixes introduced no new defect. Read-only scope: write only your done note; edit no source.

## Read

`apps/web/src/lib/engine/option-picks.ts`, `option-picks.test.ts`, the new cases in `turns.test.ts` (harness changes included), and the option-pick wiring in `turns.ts`.

## Questions

1. Finding 1: do `Say:` continuation (indented and not), a bold-only continuation line, and option 2 staying attached to the same character now resolve correctly? Probe it yourself with in-memory inputs (not only the committed tests). Check that the legacy shapes still work: `**Gino**`, `**Gino:**`, `### Gino`, `Gino:` after a blank line, and the Narrator's new `### <name>` blocks with numbered lists. Look for a regression: a real character label that now gets swallowed into the previous option body (for example a bold name directly after the last option with no blank line), and say how likely that is given the Narrator prompt asks for `### <name>` headings.
2. Finding 2: do the new `turns.test.ts` cases cover both single and batch paths and fail on removal? Did the harness change weaken any existing turns test? Is the mutation evidence credible?
3. Confirm `turns.ts` and any file the mutation script touched are intact (no stray edits or encoding damage; the script rewrote files with UTF-8 error replacement). Check non-ASCII characters in `turns.ts`, `option-picks.ts` and `turns.test.ts` are unchanged from before where you can tell, and say what you could not verify.
4. Any new genre/universe/media branching or dependency.

## Checks to run

From `apps/web`: `npm test -- --configLoader native --pool threads` and `npm run typecheck`. No `npm run build`, no git, no Docker.

## Return format

Done note from `~/.agents/templates/done-note.md`: ranked findings with file:line marked fix-now or owner-decision, one-line verdicts for questions 1-4, real check output, what was not run. Say plainly if nothing is left.

## When blocked

Write the exact blocker in the done note.
