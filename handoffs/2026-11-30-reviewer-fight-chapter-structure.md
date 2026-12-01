# Handoff: review the fight-chapter structure engine work (fight-chapter-structure tasks 1-4, 6.1-6.2)

**From:** Manager (Claude Opus)  **To:** Reviewer (Codex, Sol)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
A Codex Terra Builder implemented tasks 1-4, 6.1 and 6.2 of `openspec/changes/fight-chapter-structure/`. You did not write this code. Review it against the spec and report findings. **Read-only for code:** do not edit any file except your done note.

See the change with `git diff -- apps/web docs` (the working tree had no uncommitted changes under `apps/web/` or `docs/` before the Builder started, so the whole diff is the Builder's).

## Read
The standard to judge against:
- `openspec/changes/fight-chapter-structure/design.md` (decisions D1-D10)
- `openspec/changes/fight-chapter-structure/tasks.md`, sections 1-4 and 6.1-6.2
- `openspec/changes/fight-chapter-structure/specs/*/spec.md` (skip `voice-lab-read-along`, reviewed separately)
- The project rules in `CLAUDE.md` at the project root, above all: no conditionals on genre, universe or media type in engine code
- The Builder's brief, `handoffs/2026-11-30-builder-fight-chapter-structure.md`, and its done note, `handoffs/2026-11-30-done-fight-chapter-structure.md`

## Questions to answer
1. **Injection safety (D3).** Does any text from the previous chapter, other than the clamped integer from `readPreviousFightStop`, reach the system prompt? Does `readPreviousFightStop` look only after the last line that is exactly `## STATUS`, so a `**Fight:**` line a player typed into the choice echo is ignored? Does it handle CRLF line endings, trailing spaces after `## STATUS`, and never throw?
2. **Auto-split gate (D4, D10).** Under `before_first_blow` and `opening_call`, are both the turning-point marker instruction and `isTurningPointEligible` off? Does an unregistered value resolve as `turning_point` in both places? Were the existing eligibility checks in `isTurningPointEligible` kept in their order, with only the new parameter and condition added? Is the call site in `turns.ts` passing `readCombatPause(story.turn_config)`?
3. **One registry.** Do `COMBAT_PAUSE_INSTRUCTIONS`, `COMBAT_PAUSE_BUDGET_LINES` and `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT` share one key set, tested against `registeredCombatPauseValues()`? Do the settings UI (`play-rules.tsx`) and both validators take their list from the registry, with no hardcoded list?
4. **No genre conditionals.** Is every new behavior keyed by a `combat_pause` value, a `chapter_format` value, or whether `resourceLabel` is set, through a lookup table and not an `if` on story content? Does the new prompt text contain any genre, universe or media-type word, or any named ability, resource or power system?
5. **Prompt placement and budget.** Are the fight rules in `policyAndRulingLines` before `UNTRUSTED_CONTENT_PREAMBLE` for every format? Does the campaign format carry the scene line, the scaffolding budget, the fight-chapter block, the standings header built from `resourceLabel` with `Character` first, both fight-line formats, the closing call in the right place (last paragraph of the final phase section, after any coda) and the spoiler rule for headings? Does a `standard`-format prompt contain none of the campaign-only lines? Is the Reality Check wording unchanged (the owner left it open)?
6. **Compatibility.** Do the tests in `option-picks.test.ts` and `chapter-parser.test.ts` use a realistic fight chapter, and does `chapter-parser.ts` remain unchanged?
7. **Test quality.** Pick two or three key tests (the forged fight line, the auto-split lookup, the untracked exertion line). Would they fail if the code regressed? Say how you checked.
8. **Docs.** Do `turn-modes.md` and `turn-loop.md` match the code as built, not just the spec?

## Checks you may run (read-only)
From `apps/web`:
- `npm test -- --configLoader native --pool threads` (plain `npm test` fails in your sandbox with `spawn EPERM`)
- `npm run typecheck`

From the project root: `npx openspec validate fight-chapter-structure`.

Do not run `npm run build` in `apps/web` or `docs`; the Manager runs the builds. Do not edit code, add packages, use git commands that write, start servers, or touch `experiments/voice-lab/`.

## Return
Write `handoffs/2026-11-30-done-review-fight-chapter-structure.md` with:
- a verdict: APPROVE or CHANGES NEEDED;
- ranked findings, each with file and line, a concrete failure scenario, and a mark of fix-now or owner-decision;
- the checks you ran, with their real trailing output;
- anything you could not verify.

## When blocked
If a question cannot be settled from the code and spec, say so in that finding and mark it owner-decision. Do not guess.
