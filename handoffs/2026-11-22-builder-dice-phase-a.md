# Handoff: dice roll system, Phase A (pure functions)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` tasks 1.1 to 1.4

## Goal
The pure, dependency-free core of the dice system exists and is fully tested: dice notation parsing, the resolution-model dispatch table with `none`, `single_die` and `dice_pool`, rolling from an injected random source, and outcome grading. Nothing calls it yet and no behavior changes.

## Read first
- `CLAUDE.md` (constraint 1 above all; Verification; the Zod 4 gotcha)
- `openspec/changes/dice-roll-system/proposal.md`, `design.md` (D1 and D2 are your scope; read the "Manager review" section at the end), `specs/dice-resolution/spec.md`, `tasks.md` group 1
- `apps/web/src/lib/engine/progression-models.ts` and its test (the dispatch-table pattern to match), `schema.ts` (field primitives), `genre-agnosticism.test.ts` (it scans `lib/engine` and will scan your files)

## Scope
- **Do:** tasks 1.1, 1.2, 1.3 and 1.4 exactly as written in `tasks.md`, in the new files they name. Random numbers come from an injected source interface; ship the secure server source and a seeded test source as the design says. No `Math.random`, no time, no model calls.
- **Do not touch:** any existing file except to add your tests' fixtures if the tasks say so; `turns.ts`, `gatekeeper.ts`, `context.ts`, migrations, UI, `package.json`, other OpenSpec changes, campaign folders, `.env*`. Phases B to D are not yours.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. Other jobs are editing `src/lib/import/`, `src/lib/engine/rules/`, deployment files and `experiments/` at the same time; leave them alone. No commits, no database commands, no paid calls.

## Decisions already made (do not reopen)
- Outcome ladder, notation grammar and model configs are as specified in `design.md` D1 and D2. Owner defaults were accepted by the Manager (see the Manager review section).
- No new npm dependency.

## Acceptance checks
- [ ] From `apps/web`: `npm test -- --configLoader native --pool threads` passes with zero failures (plain `npm test` fails in your sandbox with `spawn EPERM`). If a failure is clearly inside another job's files, report it and continue.
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] Tests cover: every grammar production and each rejection in D2; canonical form round trip; boundary values for every outcome grade in both models; exhaustive enumeration where the design asks for it; identical results from the seeded source on repeat; modifiers resolved by configured field key with a missing or non-numeric field handled as the design says; `none` returns no roll; adding a model slug without handling it fails typecheck.
- [ ] `genre-agnosticism.test.ts` passes and your files name no universe, genre, media type or stat.
- [ ] Check off tasks 1.1 to 1.4 in `tasks.md`.
- Skip the `npm run build` step that task 1.4 mentions; the Manager runs one build for all parallel jobs.

## Self-check before handing back (Builder)
Paste the real result and exit code of each check in the done note. Check every `file:line` you cite. Recount any counts. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-a.md` from `~/.agents/templates/done-note.md`, including the public API you exported (names and signatures) so the Phase B builder can use it without rereading the code.

## If blocked
Stop and write the question in the done note. Do not guess on design decisions.

## Gate
None.
