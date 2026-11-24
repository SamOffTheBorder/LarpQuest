# Handoff: review the fix for two model calls that wrote no usage row

**From:** Manager  **To:** Reviewer (a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** bug fix against project constraint 8, review 1

## Situation
The builder was cut off by a usage limit after changing the code and before writing its done note. There is no done note and no evidence that the new tests fail without the fix. The Manager confirmed only that the tree compiles and the full suite passes (162 files / 2038 tests at 8:27 PM) and that these changes are present: `apps/web/src/lib/engine/baseline.ts` (owner-only role check, real usage recorder), `apps/web/src/app/stories/new/guided-actions.ts` (user-scoped recorder and budget guard), new `apps/web/src/app/stories/new/guided-actions.test.ts`, new guard test `apps/web/src/lib/ai/null-dependencies.test.ts`, and `apps/web/src/lib/engine/baseline.test.ts` (new or changed: establish which). So this review also has to establish what a done note would have: what was done, and whether each acceptance check of the brief is met.

## Goal
Decide whether both calls now write a usage row attributed to the right story and user and are budget-checked, whether the baseline comparison can be run only by the story owner with no model call and no chapter read for anyone else, and whether the guard test really stops a third unrecorded call from appearing.

## Read first
- `handoffs/2026-11-22-builder-unlogged-model-calls.md` (five binding decisions and the acceptance checks)
- The files named above; `apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx`; `apps/web/src/lib/ai/usage.ts`, `spend.ts`, `world-pitch-call.ts`; `apps/web/src/lib/engine/membership.ts`; `apps/web/src/lib/engine/universes.ts` about lines 298 to 310 and 353 to 362; how story-less calls are recorded in `apps/web/src/lib/engine/premise.ts` (about line 173)
- The versions before the change: `git show HEAD:apps/web/src/lib/engine/baseline.ts` and `git show HEAD:apps/web/src/app/stories/new/guided-actions.ts` (read-only git is allowed)
- `CLAUDE.md` constraints 6 and 8; `apps/web/AGENTS.md`

## Questions to answer
1. **Baseline.** The role check is the first thing the function does, before the service client reads any chapter or submission; it admits the owner only; what does a player, GM, spectator or non-member get from the page (which error, rendered how, any information about the story)? The recorder is the ordinary story recorder with the acting user; the budget guard is unchanged; role `narrator` and model resolution unchanged; nothing else about the comparison changed (compare with HEAD). Does the page itself still call `getStory` first, and does that leak anything to a non-owner member that they could not already see?
2. **Guided world pitch.** Recorder and guard are user-scoped with no story, as `premise.ts` does; a budget refusal returns the action's error state with the guard's message and creates no draft; the rate limit still runs first; nothing else changed (compare with HEAD). With no story, which cap applies and is a user without a cap still allowed?
3. **Guard test.** Does it scan every non-test source file under `apps/web/src` (extensions, nested folders, route files), match the two names as whole words, and allow exactly three files with a stated reason each? Could a new unrecorded call slip past it (a re-export under another name, an inline object with an empty `record`, a file outside `src`)? Say which of these matter.
4. **Tests.** For each acceptance check in the brief, name the test that covers it or say it is missing: the baseline recorder inserts with story id and acting user id; player, GM, spectator and non-member are refused before any model call and any chapter read; the owner succeeds; the guided action passes user-scoped dependencies; a budget refusal creates no draft; the guard test fails when a new use is added.
5. **Sensitivity (nobody has shown it).** You are authorised to make controlled, temporary breaks, one at a time, of `baseline.ts` and `guided-actions.ts` only: record the file's SHA-256, make the break, run only the matching test file, record which tests fail, restore exactly, confirm the hash. Breaks: put `nullUsageRecorder` back in `baseline.ts` (the guard test and a baseline test should fail); change the role list to include `gm`; move the role check after the first chapter read; put `nullBudgetGuard` back in the guided action. If you cannot restore a file exactly, do not break it and say so.
6. **Other unrecorded calls.** Search for any other model call that reaches the gateway or the media gateway without a real recorder (a locally defined no-op recorder, a test helper imported by production code, a `fetch` to a model provider outside the gateways). Report only.
7. Anything changed outside the brief's scope?

## Scope
- **Do:** read; read-only git; the controlled breaks of question 5; from `apps/web` run `npx vitest run src/lib/engine/baseline.test.ts src/app/stories/new/guided-actions.test.ts src/lib/ai/null-dependencies.test.ts`, the full suite `npm test` and `npm run typecheck` (a Codex reviewer adds `--configLoader native --pool threads` to the vitest commands). Write only the review note under `handoffs/`.
- **Do not:** leave any source or test changed; edit specs, migrations or docs; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-unlogged-model-calls-review.md`: first a short "What was done" (standing in for the missing builder note) with the root cause of each bug in one or two sentences; then ranked findings with file and line and a root cause, each marked fix-now or owner-decision; the result of each controlled break and the final hash confirmation; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
