# Handoff: spec for the dice roll system

**From:** Manager  **To:** Reviewer lane, spec author (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new OpenSpec change `dice-roll-system`

## Goal
A validated OpenSpec change for a dice roll system that an implementer can build from directly: fair, server-rolled, auditable dice that decide uncertain actions and that the narrator must honor. You write the spec only; no application code.

## Owner's words (2026-11-22)
"Also solve planning and developing. A dice roll system."

## Read first
- `CLAUDE.md` (all eight constraints, spec workflow)
- `STORYFORGE_BUILD_PLAN.md`: turn loop, validation and gatekeeping, progression models
- `openspec/config.yaml` and two finished changes as format models: `openspec/changes/character-action-labels-and-gatekeeping/` and `openspec/changes/character-editor-presets-and-gm-rolls/` (the existing GM roll control for character fields; reuse its vocabulary, do not duplicate it)
- `docs/docs/architecture/turn-loop.md`, `validation-gatekeeping.md`, `schema-system.md`, `context-assembly.md`
- `apps/web/src/lib/engine/turns.ts`, `gatekeeper.ts`, `progression-models.ts` (the dispatch-table pattern to copy), `schema.ts` (field primitives), `context.ts`, `rule-engine.ts`
- `gm-rules/UNIVERSAL_GM_RULES_v2.md` and `gm-rules/lessons-from-past-campaigns.md` (how the owner's table wants fights paced: build up, stop before the first blow, resolve exchange by exchange)

## Design direction from the Manager (follow it; push back in the done note if the code makes part of it wrong)
1. **Resolution models are a dispatch table**, exactly like progression models: a universe version (or a story with no universe) names a resolution model slug and a config object. Ship at least `none` (today's behavior, the default, zero behavior change for existing stories), a single-die-versus-difficulty model, and a dice-pool model. Each model declares its config schema (Zod), how it maps an entity's schema fields to modifiers (by field key named in config, never by a hardcoded stat name), how it rolls, and how it grades the outcome into a small generic ladder (for example critical failure, failure, partial, success, critical success). No engine branch on genre, universe, media type or model slug outside the table (constraint 1).
2. **Who asks for a roll.** The Gatekeeper already reads every character action each turn. Extend its structured output so that, in the same pass, it can mark an action as uncertain and name the check (which configured stat, what difficulty tier). No new model role and no extra model call per turn. A GM can also call for a roll by hand, and a player can make a free roll from the turn panel with dice notation (`2d6+3`).
3. **The server rolls.** Rolls use a cryptographically secure source on the server, never the client and never a model. Each roll is stored append-only in a `dice_rolls` table (story, turn, entity, submission if any, notation, each die, modifiers with their source field, total, difficulty, outcome grade, who or what requested it), with RLS in the creating migration gated through `story_members`. Specify the migration and its policies.
4. **The narrator is bound by the result.** Roll outcomes enter context assembly as binding facts for the turn. A validator rule (block severity) flags narration that contradicts a recorded outcome. Say exactly where in the turn loop rolls happen (after lock and Gatekeeper, before generation), what happens on retry (a `failed` turn reuses the original rolls, mirroring constraint 4 for submissions: no generation outcome re-rolls or deletes a roll), and how fights that pause for player input map to one roll set per exchange.
5. **Players see the dice.** The chapter view shows the turn's rolls (notation, dice faces, modifiers, total, outcome), with a simple animated reveal. The roll log is visible to every member unless the GM marked the roll hidden (a GM-only roll shows that a hidden roll happened, not its result).
6. **Fairness controls.** A story setting for who may see hidden rolls, and a GM override that changes an outcome must write a visible audit entry rather than editing the roll row.
7. **Entity state.** If a roll outcome changes state (a resource spent, a condition gained), that change still goes through the normal extraction and `entity_history` path (constraint 3). The dice system records rolls; it does not write entity data itself.
8. **Local and hosted.** Nothing here may require a hosted model: the Gatekeeper extension must work with the local preset's Gatekeeper model, so keep the added output fields few, flat and optional.
9. **Phasing.** (A) dispatch table, config schema, pure roll and grading functions with exhaustive tests and seeded-source tests; (B) table, RLS, roll recording, manual and free rolls in the UI; (C) Gatekeeper-requested checks, context binding and the validator rule; (D) docs. Phase A must be mergeable alone.

## Deliverables
`openspec/changes/dice-roll-system/` with `.openspec.yaml`, `proposal.md`, `design.md` (decisions with alternatives and why, including the exact dice notation grammar and the outcome ladder), `specs/<capability>/spec.md` deltas (requirements use SHALL/MUST, every requirement has at least one scenario, scenarios use exactly four hashtags), and `tasks.md` (numbered groups, each task under two hours, each naming the files it touches, tests included, a docs task for `docs/docs/architecture/`). Scaffold with `npx openspec new change "dice-roll-system"` if it works offline, otherwise create the files by hand in the same layout as the model changes.

The proposal must include an **Owner decisions** section listing each choice the owner still has to make, with your recommended default, so implementation can start on the defaults.

## Scope
- **Do:** read code and write the files above plus your done note.
- **Do not touch:** application code, migrations, other OpenSpec changes, campaign folders, `.env*`. No commits, no database commands, no paid calls.

## Acceptance checks
- [ ] `npx openspec validate dice-roll-system` exits 0 (paste the output).
- [ ] The `dice_rolls` table has its RLS policies described, append-only, gated through `story_members`.
- [ ] No requirement or task introduces a conditional on genre, universe or media type, or a hardcoded stat name.
- [ ] A story with resolution model `none` behaves exactly as today; a scenario says so.
- [ ] Each file path a task names either exists or is marked as new.

## Return format
Write `handoffs/2026-11-22-done-spec-dice-roll-system.md` from `~/.agents/templates/done-note.md`: what you specified, the owner decisions with defaults, anything in the Manager's direction you changed and why, and the validate output.

## If blocked
Write the question in the done note and finish the rest on your recommended default.

## Gate
None for writing the spec. Implementation starts only after the Manager reviews it.
