# Handoff: Fight-chapter structure (engine, prompt, settings, docs)

**From:** Manager (Claude Opus)  **To:** Builder (Codex, Terra)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest

## Context
The owner approved a change to how fights are paced and written in narrator prompts. The spec is the whole brief:

- `openspec/changes/fight-chapter-structure/proposal.md`
- `openspec/changes/fight-chapter-structure/design.md` (decisions D1-D10; read all of it before coding)
- `openspec/changes/fight-chapter-structure/tasks.md`
- `openspec/changes/fight-chapter-structure/specs/*/spec.md`

Also read `CLAUDE.md` at the project root, and `apps/web/AGENTS.md`.

The most important project rule: **no conditionals on genre, universe or media type in engine code.** Every behavior in this change is keyed by a `combat_pause` value, a `chapter_format` value, or whether the story's sheet declares a resource field, always through a lookup table.

## Do
Implement tasks **1, 2, 3, 4, 6.1, 6.2 and 7.1-7.3** in `tasks.md`. Tick each box in `tasks.md` as you finish it.

Files you will touch:
- `apps/web/src/lib/engine/turn-modes.ts` and `turn-modes.test.ts`
- `apps/web/src/lib/engine/turns.ts` (wiring only: task 2.3 near lines 1564-1580; task 2.4 at the `isTurningPointEligible` call near line 791)
- `apps/web/src/lib/engine/combat-pause-and-regen.test.ts` (it expects exactly 3 values today; change it to 4)
- `apps/web/src/app/stories/[storyId]/play-rules.tsx` (`COMBAT_PAUSE_CHOICES`)
- `apps/web/src/lib/engine/mode-switching.test.ts`, and the nearest campaign-import config test (`campaign-config-hxh.test.ts` or similar)
- `apps/web/src/lib/engine/option-picks.test.ts`, `apps/web/src/lib/import/chapter-parser.test.ts`
- `docs/docs/architecture/turn-modes.md`, `docs/docs/architecture/turn-loop.md`

Pre-authorized: minimal additive exports from `turn-modes.ts` (new tables, the auto-split lookup, `readPreviousFightStop`, a new optional field on `TurnModeStoryContext`) and their imports in `turns.ts`. These are not stops.

Points that are easy to get wrong:
- **D3, injection safety:** only the integer from `readPreviousFightStop` reaches the system prompt. No text from the previous chapter's fight line, ever. Task 1.6 has a test for this.
- **D3, where to look:** `readPreviousFightStop` searches only the text after the last line that is exactly `## STATUS`. The choice echo above it repeats player-typed text, so a player could otherwise forge a `**Fight:**` line. No `## STATUS` line returns null. Task 2.2 lists the tests, including the forged-line case.
- **D4:** the turning-point marker instruction and `isTurningPointEligible` both depend on the auto-split table. Under `before_first_blow` and `opening_call`, neither the marker instruction nor eligibility may appear. An unregistered value resolves through `turning_point`, the same fallback `readCombatPause` uses today. Export the lookup as `combatPauseAllowsAutoSplit(value: string): boolean`. Task 1.6 adds a test that the key sets of `COMBAT_PAUSE_INSTRUCTIONS`, `COMBAT_PAUSE_BUDGET_LINES` and `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT` all equal `registeredCombatPauseValues()`.
- **D10:** the `dice-roll-system` change (task 4.8) also touches `isTurningPointEligible`. Add the new parameter and condition. Do not reorder or rewrite the existing checks.
- **Task 1.5:** the fight rules go in `policyAndRulingLines` (the shared tail, every format), placed before `UNTRUSTED_CONTENT_PREAMBLE`. The existing preamble-ordering test must stay green.
- **Task 3.3:** the standings header is built from `resourceLabel`, so a story with no resource gets no resource column. No resource name is hardcoded. The first header is `Character`, never `Combatant`: `chapter-parser.ts` finds the name column only by the synonyms `character` and `pc`, and task 4.4 checks it.
- **Task 3.5:** the closing call is the last paragraph of the final phase section, after any coda. It is not "the last paragraph before STATUS".
- Use made-up names in tests and examples (Ada, Ben, Korr). The repo is public.

## Work in
- **The working tree on branch `work/storyforge-2026-11-23`.** This is a development branch, not a live or production target. No git commands; the Manager reviews and commits.
- "LIVE" in `handoffs/STATUS.md` means a merged fix takes effect the next time the owner starts the local app and generates a chapter. It does not mean this checkout is serving players. No dev server was running at dispatch (ports 3000-3002 free). The hosted project is not touched by this job.
- **Revert path:** `apps/web/` and `docs/` had no uncommitted changes at dispatch (`git status --short apps/web docs` was empty), so the Manager can undo the whole job with `git checkout -- apps/web docs`.

## Out of scope (do not touch)
- Task 5 (Voice Lab): a separate handoff.
- Tasks 6.3 and 6.4: the Manager's.
- **Do not reword the Reality Check answers.** The owner left that open.
- Do not change any story's `turn_config`, the HxH campaign config's `combatPause` value, or any data.
- No parser changes. If task 4.4 shows `chapter-parser.ts` needs one, stop that task and report it in the done note.
- No migrations, no new AI roles, no new model calls, no new npm packages.
- No git (`.git` is read-only for you), no Docker, no Supabase, no SQL.

## Acceptance
From `apps/web`:
- `npm test -- --configLoader native --pool threads` (plain `npm test` fails in your sandbox with `spawn EPERM`): zero failures.
- `npm run typecheck`: exit 0.
- `npm run build`: exit 0. Run it **once**, at the end.

From `docs`: `npm run build` is clean.

From the project root: `npx openspec validate fight-chapter-structure` passes.

Prompt checks: a grep of the new prompt text in `turn-modes.ts` finds no genre, universe or media-type words.

## Return
Write `handoffs/2026-11-30-done-fight-chapter-structure.md` with:
- what you did, task by task;
- files changed;
- each check's command and its real trailing output (pass counts, exit codes);
- anything failed, skipped or stopped, and why;
- open questions for the owner.

## When blocked
If a task would force a design decision the spec does not settle, do not guess. Finish what you can, mark that task unticked, and put the question in the done note.
