# Handoff: model tiers, Phase A (tier table, resolution, settings UI)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` Phase A tasks

## Goal
A GM picks models through five tiers (writer, judge, bookkeeper, author, artist) instead of fifteen separate pickers, with the per-role override still available under "advanced". A story with an existing per-role `model_config` behaves exactly as before. No model call is added, removed or merged in this phase.

## Read first
- `CLAUDE.md` (constraints 1, 6; the Zod 4 gotcha about partial maps; Verification)
- `openspec/changes/model-tiers-and-pass-consolidation/proposal.md`, `design.md` (tier mapping and precedence rules), `specs/model-tiers/spec.md`, `specs/ai-gateway/spec.md`, and the Phase A group in `tasks.md`
- `apps/web/src/lib/ai/roles.ts` and `roles.test.ts`, `gateway.ts` (`resolveModel` callers), `apps/web/src/app/stories/[storyId]/model-settings.tsx`, `apps/web/src/app/stories/new/premise-model-grid.tsx`, `apps/web/src/lib/ai/deployment-preflight.ts` and its test
- `docs/docs/reference/model-roles.md`

## Scope
- **Do:** every Phase A task in `tasks.md`, as written. Also the two stale-doc fixes the spec lists if they are in Phase A or Phase F with no other dependency (`docs/docs/architecture/turn-loop.md` line 90, the comment at `roles.ts:64`).
- **Do not change:** any default model id, the fast preset or the local preset (the default refresh is Phase E and waits for the owner); any call site's role; `turns.ts`, `gatekeeper.ts`, `moderate.ts`, `extraction-worker.ts`, `beat-check.ts`, `image-prompts.ts`, `universes.ts` (Phases B and C); `apps/web/scripts/` and gateway usage recording (a parallel job builds the bake-off there); migrations; `package.json`; deployment files; other OpenSpec changes; `.env*`.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. Other jobs are editing `src/lib/import/`, `src/lib/engine/rules/`, `src/lib/engine/dice*`, `experiments/` and deployment files. No commits, no database commands, no model calls.

## Acceptance checks
- [ ] `npx openspec validate model-tiers-and-pass-consolidation` exits 0.
- [ ] From `apps/web`: `npm test -- --configLoader native --pool threads` passes with zero failures (plain `npm test` fails in your sandbox with `spawn EPERM`). Report, do not fix, a failure inside another job's files.
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] Tests cover the precedence rules in the design case by case: role value only, tier value only, both, neither, unknown key rejected, every role belongs to exactly one tier or is listed as fixed, and a snapshot of the resolved model for every role under an existing per-role config before and after your change (must be identical).
- [ ] Scoped ESLint on the files you changed reports nothing.
- [ ] Phase A tasks checked off in `tasks.md`.
- Do **not** run `npm run build`.

## Self-check before handing back (Builder)
Paste the real result and exit code of each check in the done note. Check every `file:line` you cite. Recount any counts. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-phase-a.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions.

## Gate
None for Phase A. Default model changes (Phase E) wait for the owner.
