# Handoff: fight-chapter structure, owner decisions follow-up

**From:** Manager (Claude Opus)  **To:** Builder (Codex, Terra)  **Date:** 2026-11-30

## Goal
Apply the owner's settled decisions to the narrator prompt: tasks 8.1 to 8.6 in `openspec/changes/fight-chapter-structure/tasks.md`. Prompt-table wording, tests and one docs page. Nothing else.

## Read first
- `openspec/changes/fight-chapter-structure/tasks.md`, section 8
- `openspec/changes/fight-chapter-structure/design.md` D2, D3, D8, D11, D12
- `openspec/changes/fight-chapter-structure/specs/fight-chapters/spec.md`: the budget requirement, "Resource regen follows the story's own system", "Reality Check answers explain without spoiling"
- `openspec/changes/fight-chapter-structure/specs/chapter-format/spec.md`: the Options requirement (no per-option risk clause, no risk labels)
- `apps/web/src/lib/engine/turn-modes.ts`: `COMBAT_PAUSE_INSTRUCTIONS` (about line 199), `RESOURCE_REGEN_INSTRUCTIONS` (about 242), the prompt builder's regen lookup, `minimumLines` and `exertion` (about 390-425), `campaignFormatLines` Reality Check (about 315) and Options (about 363)
- `apps/web/src/lib/engine/turn-modes.test.ts` and any other test that asserts the old wording (grep for `2 to 5`, `risks or costs`, `in-fiction reasoning`, `roughly 5%`)
- `docs/docs/architecture/turn-modes.md`

## Work in
- **The working tree on branch `work/storyforge-2026-11-23`.** A development branch, not a live or production target. No git commands; the Manager reviews and commits.
- **Revert path:** the Manager restores from the working-tree diff. Edit only the files under Scope.

## Scope (exact wording given; use it as written)
1. **8.1 `opening_call`.** In its `COMBAT_PAUSE_INSTRUCTIONS` text change "A serious fight takes 2 to 5 player stops" to "A serious fight takes 1 to 5 player stops" (the rest of the sentence unchanged). Set `minimumLines.opening_call` to `''`. `before_first_blow` keeps its text and its minimum line.
2. **8.2 Regen variants.** Make `RESOURCE_REGEN_INSTRUCTIONS` two-level: `{ tracked: {...}, untracked: {...} }` (or an equivalent table pair), the variant chosen by the same `story.resourceLabel?.trim()` presence test the exertion line uses. Use `ownTableValue` at both levels so inherited keys still fall back to no line. `registeredResourceRegenValues()` must still return exactly `none, slow, standard, fast` (keep the validators' behavior; check its callers). Tracked text stays **byte-identical** to today. Untracked text:
   - `none`: `''`
   - `slow`: `Characters recover on their own between fights. After every third turn with no fighting, move each character one tiredness band toward fresh, and none at all during a fight. Show the new band in the status block.`
   - `standard`: same, with `After every second turn with no fighting`
   - `fast`: same, with `After each turn with no fighting`
   The untracked lines must contain no `%`, no `maximum`, no `pool`. Update the JSDoc above the table to describe both variants.
3. **8.3 Reality Check** in `campaignFormatLines`. Replace "followed by in-fiction reasoning." with: "Explain each answer through the world's rules or a precedent already known in the story, and name the catch, if any, in one line. Never say whether the move will succeed or how the action ends; the prose shows that." Keep the four answers and the Gatekeeper sentence unchanged.
4. **8.4 Options.** Replace "Each option must be a concrete action plus one clause stating what it risks or costs, grounded in that character's current state and the open threads above." with "Each option must be a concrete action grounded in that character's current state and the open threads above. No risk labels." Keep "Each option differs in approach, target or risk; none is another reworded." and the rest of the Options block.
5. **8.5 Tests** (in `turn-modes.test.ts` unless an existing test file already covers the lookup):
   - `opening_call` prompt contains `1 to 5 player stops`, and with no previous stop contains no `Do not resolve the fight in this chapter` line; `before_first_blow` still contains `2 to 5` and that line.
   - For each of `slow`, `standard`, `fast`: tracked (resource label set) gives the old exact line; untracked (null and omitted label) gives the exact new line and the prompt's regen line has no `%`, `maximum` or `pool`. `none` and an unknown value and `constructor` add no regen line in both variants.
   - `registeredResourceRegenValues()` equals `['none','slow','standard','fast']`.
   - Campaign prompt contains the new Reality Check sentences and no longer contains `in-fiction reasoning`; Options text contains `No risk labels` and not `risks or costs`.
   - Fix any existing test that asserted the old wording; say which in the done note.
6. **8.6 Docs.** Update `docs/docs/architecture/turn-modes.md` for 8.1 to 8.4 (opening_call 1-5 with no first-chapter minimum; regen tracked/untracked; Reality Check and Options wording if the page describes them). Remember MDX: braces in prose need a code span. Internal links have no `/docs/` prefix.
7. Tick 8.1 to 8.6 in `tasks.md` when each is done. Leave 8.7 and 8.8 alone.

## Out of scope (do not touch)
- Any other file, table or behavior. No new packages. No `gm-rules/`, no `experiments/`, no `review-log.md`, no story data, no database, no servers, no git.

## Checks
From `apps/web`:
- `npm test -- --configLoader native --pool threads --maxWorkers 4`
- `npm run typecheck`
- Do **not** run `npm run build` or the docs build; the Manager runs them (your sandbox hits `spawn EPERM`).
- From the repo root: `npx openspec validate fight-chapter-structure`

## Return
Done note at handoffs/2026-11-30-done-fight-chapter-owner-decisions.md (template `~/.agents/templates/done-note.md`): what changed per task, files changed, checks with real output, anything skipped.

## When blocked
Stop and write the blocker in the done note. Do not guess at design changes.
