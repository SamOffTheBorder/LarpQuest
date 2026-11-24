# Handoff: model bake-off script, round 1 (current contracts)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` Phase D, round 1

## Goal
Same as `handoffs/2026-11-22-builder-model-bakeoff.md`: one command that compares candidate models on the same fixtures and never spends money without `--confirm-spend` and `--max-usd`. This round removes the dependency that stopped the first attempt.

## Read first
- `handoffs/2026-11-22-builder-model-bakeoff.md` in full: everything in it applies except where the scope change below overrides it
- `handoffs/2026-11-22-done-model-bakeoff.md` (why the first attempt stopped)
- The files that brief lists under "Read first"

## Scope change (overrides the first brief and task 4.5 for this round)
The merged lock and digest schemas do not exist, and the merged lock call has since been dropped from the design. Do not create either. Judge and bookkeeper evaluation uses the structured-output contracts that exist in production today, each through its real prompt builder and Zod schema imported from the production module: moderator, Gatekeeper (per action), validator, extractor, summarizer, beat checker. Build the evaluation as a registry of contracts (name, role, prompt builder, Zod schema, fixtures with known answers, scoring function) so later contracts are added as registry entries with no other change. If a production prompt builder or schema is not exported, add an export only (no behavior change) and list each one in the done note.

In `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`, add a short "Round 1 scope" note to the Phase D section and split task 4.5 into "current contracts (this round)" and "later contracts"; check off only what you complete. A parallel job may be revising other parts of that change's files: touch only the Phase D section of `tasks.md`.

## Additional constraints
- Do not modify `package.json` or `package-lock.json`.
- Fixture story is original, written by you, teen-rated, with one fight scene so refusals show up. Never copy from `NarutoLarp/`, `BlackCloverLarp/`, `HunterXHunterLarp/` or any campaign folder.
- Image candidates: test text-only prompts if `generateImage` cannot pass a reference image today, and state that reference-image comparison waits for the image change.
- No real model, image or other paid call under any circumstances. Your sandbox has no network, so the price table comes from the snapshot file: copy the model ids and prices you need from `handoffs/2026-11-22-done-model-role-research.md` into `apps/web/scripts/bakeoff/prices.snapshot.json` with the date 2026-11-22 and the note that the Manager refreshes it from the live list.

## Acceptance checks
All acceptance checks of the first brief, plus: each contract's scoring function gives the expected score on its fixtures; adding a contract to the registry needs no change outside the registry (show it with a test that registers a dummy contract).

## Return format
Write `handoffs/2026-11-22-done-model-bakeoff-round1.md` from `~/.agents/templates/done-note.md`, with the exports you added, the exact commands for a dry run and a paid run, and the dry run's printed cost estimate.

## If blocked
Stop and write the question in the done note.

## Gate
Running the bake-off for real is the owner's decision each time.
