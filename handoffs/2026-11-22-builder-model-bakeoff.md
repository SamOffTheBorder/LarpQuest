# Handoff: model bake-off script (model tiers Phase D)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` Phase D tasks

## Goal
The owner can run one command that sends the same story context to a list of candidate models and get back: chapters to read blind (model names hidden behind letters), pass rates and timings for the cheap structured-output models and for Jev, and comparison images, each with its cost. The script never spends money unless the owner passes an explicit confirmation flag and a dollar ceiling. You build and test it with the network mocked; you make no model call.

## Read first
- `CLAUDE.md` (constraints 6, 7, 8; hard rule in `~/.agents/AGENTS.md`: no paid API calls without the owner's approval for that run)
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` (bake-off section), `specs/model-bakeoff/spec.md`, `specs/ai-gateway/spec.md` (the file-only evaluation usage sink), and the Phase D group in `tasks.md`
- `handoffs/2026-11-22-done-model-role-research.md` section 4 (candidate ids and prices; unverified items stay labelled unverified)
- `apps/web/src/lib/ai/gateway.ts` (dependency injection: `apiKey`, `usage`, `budget`, `fetchImpl`), `usage.ts`, `media-gateway.ts`, `validator-call.ts`, `apps/web/src/lib/engine/context.ts`, `gatekeeper.ts`, `apps/web/src/lib/moderation/moderate.ts`, `beat-check.ts`
- `apps/web/scripts/dry-run-import.ts` and `run-import.ts` (how scripts in this repo are structured and run, including `scripts/server-only-shim.cjs`)

## Scope
- **Do:** every Phase D task in `tasks.md`, as written, plus these Manager requirements where the tasks are silent:
  1. Default mode is a dry run: it prints the candidate list, the estimated cost per candidate and in total (from a price table the script loads from OpenRouter's public model list when online, or from a checked-in snapshot file with its date when not), and exits without any model call.
  2. A paid run requires both `--confirm-spend` and `--max-usd <n>`. The script stops before the call that would exceed the ceiling, counting actual usage as it goes, and reports what was skipped. A candidate with an unknown or variable price (for example a router id) is skipped unless the owner passes an explicit per-token bound for it.
  3. No database reads or writes. Story context comes from fixture files under `apps/web/scripts/bakeoff/fixtures/` that you write: one fully assembled writer context built from a small original fixture story of your own (not from `NarutoLarp/` or any campaign folder, because fixtures are sent to outside providers), a set of 20 or more judge and bookkeeper cases with known answers, and three image prompts. Usage goes to a file sink, not to `usage_log`.
  4. Outputs go to `apps/web/scripts/bakeoff/out/<timestamp>/` (add the folder to `.gitignore`): blind chapters `writer-A.md`, `writer-B.md` and so on, a sealed `key.json` mapping letters to models, a `report.md` with per-candidate time to first token, total time, tokens, cost, Zod pass rate, agreement with known answers and refusals, and image files with cost per image.
  5. The API key is read from the environment at run time and never printed or written to any output.
- **Do not touch:** `roles.ts` defaults or presets, model settings UI (a parallel job builds tiers there), `turns.ts` and the other engine call sites, migrations, `package.json` (no new dependency), deployment files, other OpenSpec changes, campaign folders, `.env*`.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. No commits, no database commands, and **no real model or image call under any circumstances**: test with an injected fetch.

## Acceptance checks
- [ ] `npx openspec validate model-tiers-and-pass-consolidation` exits 0.
- [ ] From `apps/web`: `npm test -- --configLoader native --pool threads` passes with zero failures. Report, do not fix, a failure inside another job's files.
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] Tests with a mocked fetch prove: no request is made without `--confirm-spend`; no request is made without `--max-usd`; the run stops before exceeding the ceiling; an unknown-price candidate is skipped without a bound; blind files contain no model id; the key file maps correctly; the API key appears in no output file; a refusal and a malformed structured output are recorded, not thrown.
- [ ] Run the dry-run mode offline and paste its output in the done note (if `tsx` cannot spawn in your sandbox, use the in-process loader from `handoffs/logs/import-polish-typescript-loader.cjs` as the import job did, and say so).
- [ ] The done note gives the exact command the owner runs for a dry run and for a paid run.
- [ ] Phase D tasks checked off in `tasks.md`.
- Do **not** run `npm run build`.

## Self-check before handing back (Builder)
Paste the real result and exit code of each check in the done note. Recount any counts. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-model-bakeoff.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions.

## Gate
Running the bake-off for real is the owner's decision each time.
