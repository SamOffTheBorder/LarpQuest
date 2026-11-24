# Handoff: campaign import, builder job 1, round 3: the scripts, the target check and the write report

**From:** Manager  **To:** Builder (the same Codex session as rounds 1 and 2)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` tasks 1.3 to 1.6 (and what your round 2 note lists as incomplete in 1.1 and 1.2)

## Goal
Rounds 1 and 2 built the argument parser with the locality check, the configured chapter parser, the configuration schema and loader, source selection, a preliminary preflight and the configured universe options. None of it is called by the two scripts or the importer yet. This round wires it in and finishes job 1. Two other builders are, right now, writing the audience split (`campaign-audience.ts`, new file) and the configured heading parser (`entity-block-parser.ts`): do not touch those two files. The audience stub in `campaign-preflight.ts` stays a stub that fails closed; the wiring job after this one replaces its body.

## Read first
- Your done note `handoffs/2026-11-23-done-campaign-import-config-1.md` (rounds 1 and 2, including "Incomplete / deviations") and the first brief's Manager decisions (they still bind, including the `--model-preset` flags)
- `openspec/changes/campaign-import-config/tasks.md` section 1 (tasks 1.3 to 1.6, "Acceptance") and the design decisions they cite

## What to build, in this order (finish each before starting the next)
1. **Both scripts call the preflight.** `dry-run-import.ts` and `run-import.ts` parse their arguments with `parseCampaignCli`, load the configuration (explicit `--config`, or the folder's `storyforge-import.json`, or none) and call `preflightCampaign`. With no configuration both behave as today (the existing dry-run report and import flow), except for the two guards in items 2 and 3. With a configuration, until the audience split is wired, the dry run prints the configuration summary, the selected and excluded source paths, the chapter result ("0 chapters" allowed by `allowEmptyTranscript`) and one line saying the audience split is not available yet, and exits with a distinct non-zero code; the real import refuses before any write or model call. Raw source text is never printed.
2. **Locality guard in `run-import.ts`:** `assertSupabaseLocality` on the address the script will really use, before anything else; `--allow-remote` is the only way past it. The address itself is not printed.
3. **Unused-target check** (task 1.4): before any model call or write, and again immediately before the universe is pinned: the acting user owns the story; the story was never pinned to a universe, has `current_turn` 0, and has no chapter, entity or turn. A refusal names which condition failed. Applies with and without a configuration.
4. **Story the script creates** (task 1.5, second half): title, chapter format, `combat_pause` and `resource_regen` from `storyDefaults` through the existing engine functions, and the `--model-preset` flags through `createStory`'s existing fields. A supplied story id keeps its own title, models and settings, and the model flags are refused.
5. **Configured universe options reach `createUniverse`** when a configuration is present: name, entity schema, progression and resolution settings, severity overrides by stable section id (an unknown id is an error naming it). Without a configuration, today's values.
6. **Write report** (task 1.6): the story id, universe id and version, and the number of rows written per table as confirmed by the calls' results; a count that cannot be confirmed prints `unknown`; on failure, the phase that failed and the ids created so far.
7. **Left over from round 2:** unmatched selectors reported as diagnostics; the plan frozen (`Object.freeze` at the top level and its arrays); the test for path escapes through `..` and absolute paths in every path field.

## Scope
- **Do:** `apps/web/scripts/run-import.ts`, `dry-run-import.ts`; in `apps/web/src/lib/import/`: `campaign-cli.ts`, `campaign-preflight.ts` (not the audience stub's body), `campaign-plan-types.ts`, `campaign-import-config.ts`, `campaign-folder.ts`, `campaign-importer.ts` (target check, options, report only), `universe-builder.ts` (options and severity only), `dry-run-report.ts` (the configured summary only), and tests beside them; a `## Round 3` section appended to your done note. Tick 1.1 to 1.6 only for what is fully done and tested.
- **Do not touch:** `campaign-audience.ts`, `entity-block-parser.ts`, `private-content.ts`, `public-archive.ts`, `campaign-supplemental.ts`, the campaign folder `HunterXHunterLarp/`, `apps/web/src/lib/engine/`, `apps/web/src/lib/ai/`, `apps/web/src/app/`, migrations, `package.json`, any `.env*` file. No new dependency.
- Checks from `apps/web`: the new and changed test files, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), the full suite once, `npm run typecheck`; `openspec validate campaign-import-config` from the project root. Do not run either script against anything: script behaviour is tested through the functions they call, with the database and model calls mocked. No database, model, network, build or git steps.

## Acceptance checks
- [ ] Every existing import test passes unedited (or each edit listed with its reason).
- [ ] Tests: a remote address is refused without `--allow-remote` and accepted with it; each unused-target condition is refused with its own message and no creation, compression or write call is made; a configured real import refuses before any call while the audience stub stands; script-created story gets the defaults and the model preset, a supplied story does not; configured universe options and severity overrides reach the universe creation call; an unknown severity id is refused; the write report prints confirmed counts and `unknown` where a result gives none.
- [ ] Suite, typecheck and validate output pasted as they are.

## Return format
The `## Round 3` section: what is wired (file and line), the scripts' usage text, the exact line in `campaign-preflight.ts` and in `campaign-importer.ts` where the wiring job will connect the audience split and the configured entity parser, real check output, anything not done. If you could not finish all seven items, say exactly which are complete and tested.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
