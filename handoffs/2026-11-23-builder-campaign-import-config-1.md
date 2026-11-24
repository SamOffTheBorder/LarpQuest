# Handoff: campaign import, builder job 1: configuration, shared preflight, empty transcript, script safety

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` tasks 1.1 to 1.6

## Goal
The owner wants to start their Hunter x Hunter campaign in the local StoryForge. The current importer is shaped around the NarutoLarp folder and would also publish GM-only files to players, so a specified change makes the import configurable and audience-safe in three builder jobs. This is the first: the configuration file and its schema, one preflight shared by the dry run and the real import, an allowed empty transcript, and the two scripts' flags and guards. Jobs 2 (the audience split) and 3 (heading recognition and the campaign's own configuration file) follow, by other sessions, on the interfaces you leave.

## Read first
- `openspec/changes/campaign-import-config/proposal.md`, `design.md`, `specs/campaign-import/spec.md`, and `tasks.md` section 1 (its "May touch" list, "Frozen interfaces / ownership" paragraph, tasks 1.1 to 1.6 and "Acceptance" are your brief)
- `handoffs/2026-11-23-done-hxh-storyforge-readiness-plan.md` sections 1 to 3 and 6 (what the importer does today, with file and line)
- `apps/web/src/lib/import/` (the files the task list names), `apps/web/scripts/run-import.ts`, `dry-run-import.ts`
- `CLAUDE.md` (the eight constraints; number 1 matters most here)

## Manager decisions (binding, in addition to the change)
1. The four scope interpretations in `handoffs/2026-11-23-done-campaign-import-config-spec.md` ("Decisions needing a scope interpretation") are accepted as written: private images are left out with a path-only note; the unused-target check is repeated, not transactional; the script guard and the unused-target refusal apply to imports without a configuration file too; rules from the extra rule source are counted separately from the campaign's 49.
2. **Where the work happens:** the shared working tree, like every other job tonight. There is no branch step and nothing is committed (your `.git` is read-only). "Isolated" in the task list means: no import, no database, no model call.
3. **Models for a story the script creates (addition to task 1.5):** `run-import.ts` accepts `--model-preset local|hosted|claude` and, with `claude`, optional `--claude-model <name>` and `--claude-effort <level>`. They are validated with the existing `subscriptionChoiceSchema` and passed to `createStory` through its existing fields (`useLocalModelPreset`, `subscriptionChoice`). With no flag the script does what it does today (`useLocalModelPreset: true`). No model name appears in the configuration file or in the script. For a supplied story id the flags are refused with a plain message (its models are already set).
4. If the fail-closed seam for the audience split is needed so the tree compiles, a configured import must refuse to run until job 2 lands. The no-configuration path must keep working throughout: the owner's existing NarutoLarp import behaviour is pinned by the existing fixtures, and those tests must stay green without being edited to fit.

## Scope
- **Do:** exactly the files in the task list's "May touch" for job 1; tick 1.1 to 1.6 only for what is really done; the done note.
- **Do not touch:** the campaign folder `HunterXHunterLarp/` (job 3 writes its configuration file), `apps/web/src/lib/engine/`, `apps/web/src/lib/ai/`, `apps/web/src/app/`, `apps/web/scripts/claude-bridge.*`, migrations, `package.json`, any `.env*` file, docs, launchers. No new dependency. Other builders are finishing work in `apps/web/src/app/stories/new/` and `apps/web/src/lib/engine/premise*.ts` now.
- Checks from `apps/web`: the new and changed test files, the existing import tests, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`; `openspec validate campaign-import-config` from the project root. Do not run either import script against anything, and no database, model, network, build or git steps. Failures in files other agents are editing are reported, not fixed.

## Acceptance checks
- [ ] The task list's "Acceptance" paragraph for job 1, item by item, each with the test that shows it.
- [ ] Every existing import test passes unedited (say so explicitly, or list each edited test and why).
- [ ] The model-preset flags of decision 3, with tests for each value, a bad model, a bad effort, and a supplied story id.
- [ ] Suite, typecheck and validate output pasted as they are.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-1.md` from `~/.agents/templates/done-note.md`: what exists now, the interface map job 2 needs (types and functions with file and line, and exactly where the audience split plugs in), the script usage text, real check output, anything not done as specified, and any place where the specification could not be followed (file and line, and what you did instead).

## If blocked
A task that needs an engine change, a migration or a file outside the list: stop on that task, finish the others, and write the question in the done note. Do not widen scope.

## Gate
None for this job. The real import is the Manager's step after all three jobs are reviewed.
