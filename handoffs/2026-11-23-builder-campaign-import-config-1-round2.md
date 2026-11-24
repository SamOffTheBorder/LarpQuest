# Handoff: campaign import, builder job 1, round 2: the configuration and the shared preflight

**From:** Manager  **To:** Builder (the same Codex session as round 1)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` tasks 1.1, 1.2, 1.3 and the universe-options half of 1.5

## Goal
Round 1 delivered two tested helpers (argument parsing with the locality check, and the configured chapter-boundary parser) and reported the rest of job 1 as not started. The job was too large for one run, so it is now two rounds. This round builds the middle: the configuration schema, source selection, the one preflight that both scripts will call, and the configured universe options. It does not touch the scripts or the database-facing checks: those are round 3.

## Read first
- Your own done note `handoffs/2026-11-23-done-campaign-import-config-1.md` and the first brief `handoffs/2026-11-23-builder-campaign-import-config-1.md` (its Manager decisions still bind)
- `openspec/changes/campaign-import-config/design.md` (decisions 1 to 5 and 8) and `tasks.md` section 1 ("May touch", "Frozen interfaces / ownership", tasks 1.1 to 1.3 and 1.5)

## What to build this round
1. **Task 1.1:** the strict version-1 Zod configuration schema in `campaign-import-config.ts` with every field of design decision 1, its loader (explicit path, or the campaign folder's `storyforge-import.json` when present, or none), and validation of registry names, settings, entity schema, path selectors, extra rule sources (resolved real paths), source ids and severity keys. An unknown or malformed configuration is an error, never a silent fallback to the no-configuration behaviour.
2. **Task 1.2:** `campaign-plan-types.ts` and `campaign-preflight.ts`: `preflightCampaign(folder, options)` returning the read-only prepared plan (selected sources after exclusion, loaded extra rule sources, configuration and source digests, parsed chapters, configured universe options, intended counts per sink, diagnostics). `campaign-folder.ts` gains configuration discovery, exclusion and extra-rule loading only.
3. **The audience seam:** the plan has one clearly named function where job 2 will put the audience split. Until then, when a configuration is present, that function fails closed with `configured_audience_not_ready`, so a configured import cannot produce any public payload. With no configuration the plan reproduces today's inputs exactly.
4. **Task 1.3 (integration half):** the preflight uses your configured chapter parser: with `allowEmptyTranscript` an empty transcript is a plan with 0 chapters and no error; a malformed chapter heading is still an error; without configuration, today's behaviour.
5. **Task 1.5 (first half):** configured universe name, entity schema, progression and resolution settings and the severity-override helper in `universe-builder.ts`, used when a configuration is present, with the existing exports and rule ids unchanged when it is not. No branch on a universe, genre or media name anywhere.

## Not this round
The two scripts, the target-eligibility checks, story defaults and model-preset flags, write accounting (tasks 1.4, 1.6 and the second half of 1.5). `campaign-importer.ts` is touched only if a type must be exported for the plan.

## Scope
- **Do:** the job 1 "May touch" files that the five items above need, their new tests, and a `## Round 2` section appended to your done note. Tick 1.1 and 1.2 only if fully done; leave 1.3 and 1.5 unticked (they close in round 3).
- **Do not touch:** the scripts, the campaign folder `HunterXHunterLarp/`, `apps/web/src/lib/engine/`, `apps/web/src/lib/ai/`, `apps/web/src/app/`, migrations, `package.json`, any `.env*` file. No new dependency.
- Checks from `apps/web`: the new test files and all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`; `openspec validate campaign-import-config` from the project root. Run the full suite once and paste its totals: failures in `claude-bridge.test.ts` and `src/app/stories/new/` belong to other builders working now and are reported, not fixed. No import run, database, model, network, build or git steps.

## Acceptance checks
- [ ] A valid configuration parses; each kind of invalid one (unknown field, bad registry name, path escaping the folder, missing extra rule file, unknown severity key) is refused with a message naming the field. Tests for each.
- [ ] With no configuration, the plan's inputs equal what the existing code builds for the existing NarutoLarp fixtures (a test compares them); every existing import test passes unedited.
- [ ] With a configuration: excluded paths are absent from the plan; extra rule sources are present and counted apart; an empty transcript gives 0 chapters and no error; a malformed heading is an error; the audience function fails closed.
- [ ] Import tests, typecheck and validate output pasted as they are.

## Return format
The `## Round 2` section: what exists now; the interface map for job 2 (types and functions with file and line, and the exact function where the audience split goes); real check output; anything not done.

## If blocked
Stop on that item, finish the others, and say so. If this is again too much for one run, finish items 1 and 2 completely before starting the others, and say where you stopped.

## Gate
None.
