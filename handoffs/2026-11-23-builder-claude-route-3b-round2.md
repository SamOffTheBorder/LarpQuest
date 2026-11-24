# Handoff: Claude subscription route, story creation, round 2 (the tests you reported missing)

**From:** Manager  **To:** Builder (the same Codex session that built part 3b)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half), round 2

## Goal
Your done note says two groups of tests were not written. Write them. If one of them exposes a defect, fix it in the files you already changed and record the root cause.

## What to add
1. **Research entry points.** A test for the first run (`apps/web/src/inngest/functions/run-research-pipeline.ts`) and one for a stage re-run (`rerun-research-stage.ts`), each proving that a draft stored with the subscription preset and a choice of one model and one effort reaches `runStage` with a subscription `ModelConfig` for the stage's role, and that a draft stored with `'local'` or `'hosted'` and no choice reaches it with exactly today's config. Use the existing test style for those functions if there is one; otherwise test the smallest function that both entry points call to build the config, and say which lines of the entry points remain covered only by reading.
2. **Creation actions refuse bad input on the server.** For the blank-story action and the premise action in `apps/web/src/app/stories/new/actions.ts`: an unknown model, an unknown effort, and the subscription and local presets together are each refused with a plain message and nothing is created (the engine function is not called).
3. **Before and after.** For each new test, show it failing with the relevant line of your change temporarily reverted, then restore the line (paste the failing line of output). Where a revert is not practical, say so for that test.

## Scope
- **Do:** test files beside the files you changed in part 3b; those source files only if a new test exposes a defect; a `## Round 2` section appended to `handoffs/2026-11-23-done-claude-route-3b-creation.md`.
- **Do not touch:** `roles.ts` and `gateway.test.ts` (another builder is editing them now: if your test needs a change there, report it instead), `api-key.ts`, `apps/web/src/app/stories/[storyId]/`, `apps/web/scripts/`, docs, launchers, migrations, `package.json`, any `.env*` file. Do not tick tasks.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`. Failures in files other agents are editing are reported, not fixed. No network, model, database, build, dev server or git steps.

## Return format
The `## Round 2` section: the tests added (name, file), the before/after evidence, any defect found with its root cause, real check output.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
