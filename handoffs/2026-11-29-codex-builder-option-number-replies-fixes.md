# Handoff: fix two review findings on option-number replies

**From:** Manager (Claude)  **To:** Builder (Codex, Terra)  **Date:** 2026-11-29
**Done note at** `handoffs/2026-11-29-done-option-number-replies-fixes.md`

## Goal

Close the two fix-now findings in Sol's review `handoffs/2026-11-29-done-option-number-replies-review.md`. Original brief: `handoffs/2026-11-29-codex-builder-option-number-replies.md`; your first done note: `handoffs/2026-11-29-done-option-number-replies.md`. Same scope, same pre-authorisation, same exclusions as the original brief.

## Finding 1: multiline option text mistaken for a character heading (`apps/web/src/lib/engine/option-picks.ts` line 30)

In `extractOptionsForCharacter`, any standalone line ending in a colon, or fully bold, starts a new character section even when it is part of an option body (for example `Say:` then `Tell him you need help.`, or a bold `**Ask for help**` line after `1. Approach the guard.`). The line is trimmed first, so indentation is lost. Result: option 1 truncates and option 2 lands in a fake character named "Say".

Fix, keeping every older shape working:

- Keep indentation: continuation lines that are indented relative to their option line, or that follow an option line with no blank line before them and are not a markdown heading (`#`), belong to that option. A colon-only or bold-only line becomes a character label only when it is **not** inside an open option body. Treat a blank line, a markdown heading, or the start of the Options section as closing an option body; a legacy bold or colon label directly after a blank line (the common `**Gino**` shape) still opens a new section. If a rule cannot separate a label from body prose in some case, prefer keeping it in the option body when the line is indented and opening a section when it is preceded by a blank line, and say in the done note what you chose.
- When a character has named sections but the picked number is missing, behave as today (unresolved, original text kept).
- Add regression tests for: `Say:` continuation (indented and not), bold-only continuation line, option 2 still attached to the same character afterwards, a flat list with `Say:`, and the existing `**Gino**`, `**Gino:**`, `### Gino`, `Gino:` shapes still resolving.

## Finding 2: no test reaches the turn-generation wiring (`apps/web/src/lib/engine/turns.ts` around lines 1270 and 1416, 1564)

Extend the existing harness in `apps/web/src/lib/engine/turns.test.ts` (per-action Gatekeeper flow near line 1820, batch flow near line 2039). Add cases with a prior live chapter whose prose has a `## Options` section and a submission whose proposal is a bare pick, for both modes. Assert:

- the Gatekeeper receives the resolved option text and the previous-options section;
- the ruling line quotes the resolved text;
- the stored submission and `ProposalSubmission.proposal` are unchanged, and a `take_as_fact` submission's audit row (`exception_note`) keeps the original reply;
- the newest live chapter is the one used, over a hidden, archived or rolled-back alternative if the harness can model it (if it cannot, say so in the done note instead of faking it).

The new tests must fail if resolution is removed from either path or if `previousChapterProse` is not carried on the context. Do a quick mutation check in-process or by temporarily editing and reverting, and report it. Tests must not read ambient env.

## Acceptance checks

From `apps/web`: `npm test -- --configLoader native --pool threads` (all pass) and `npm run typecheck`. No `npm run build`, no git, no Docker, no SQL.

## Return format

Done note from `~/.agents/templates/done-note.md`: what changed per finding, real check output, the mutation-check result, what failed or was skipped, open questions. Review section: "Pending, different model (Sol)".

## When blocked

Stop and write the exact question into the done note.
