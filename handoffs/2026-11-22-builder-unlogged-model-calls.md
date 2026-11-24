# Handoff: two model calls that write no usage row (baseline comparison, guided world pitch)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** bug fix against project constraint 8 (no OpenSpec task; recorded in `handoffs/STATUS.md`)

## Goal
Project constraint 8 (`CLAUDE.md`): every model call writes a `usage_log` row. Two call sites pass a recorder that writes nothing. Spend caps are computed from recorded usage, so an unrecorded call is also an uncapped one. Fix both, and add a guard test so a third cannot appear unnoticed.

## The two call sites (verify each before changing it)
1. `apps/web/src/lib/engine/baseline.ts` (about line 124): the baseline comparison makes a real narrator call on the story's key with `nullUsageRecorder`. It checks the budget, but because nothing is recorded the budget never moves. The page `apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx` runs it on every visit, and the function admits any story member (`assertMember`), while the only link to the page is shown to the story owner (`apps/web/src/app/stories/[storyId]/page.tsx`, about line 325). So any member who knows the address can spend the owner's money repeatedly with no record.
2. `apps/web/src/app/stories/new/guided-actions.ts` (about line 77): the guided "one sentence" flow calls `readWorldPitch` on the platform key with `nullUsageRecorder` and `nullBudgetGuard`. No story exists yet, but a user does.

## Read first
- The three files above; `apps/web/src/lib/ai/usage.ts`, `spend.ts` (`createBudgetGuard`, `nullBudgetGuard`), `apps/web/src/lib/ai/world-pitch-call.ts`
- How story-less calls are recorded elsewhere: `apps/web/src/lib/engine/premise.ts` (about line 173), `apps/web/src/inngest/functions/run-research-pipeline.ts` (about line 138): `createUsageRecorder(null, userId)` and `createBudgetGuard(null, userId)`
- `apps/web/src/lib/engine/membership.ts` (`requireRole`, `InsufficientRoleError`), `apps/web/src/lib/engine/universes.ts` lines about 298 to 310 and 353 to 362 (the one remaining legitimate use of `nullUsageRecorder`: a default argument that the function refuses to use when a model call would follow)
- `CLAUDE.md` constraints 6 and 8; `apps/web/AGENTS.md` (Next.js 16)

## Manager decisions (binding)
1. **Baseline comparison records usage** with the story and the acting user, through the ordinary recorder, and keeps its budget check. The comment saying it is deliberately unlogged is replaced by one that says why it is logged. Nothing else about the comparison changes (role, model resolution, prompt, read-only).
2. **Baseline comparison is for the story owner only,** enforced on the server where the call is made (the existing role check helper, role `owner`), matching the only place the link is shown. A member who is not the owner gets the page's existing not-found or error rendering and no model call is made. The check happens before any read of chapter or submission text.
3. **Guided world pitch records usage and checks the budget for the acting user** with no story, exactly like the premise call does. A budget refusal is shown through the action's existing error return, with the guard's message; no draft is created.
4. **Guard test.** One structural test that reads the source tree and fails if any non-test file other than `usage.ts`, `spend.ts` and `universes.ts` references `nullUsageRecorder` or `nullBudgetGuard`. Put the allowed list in the test with one line each saying why it is allowed. Do not remove the two exports.
5. **Unchanged:** `usage.ts`, `spend.ts`, `gateway.ts` (another job is editing it), what either flow returns on success, rate limits, model choice.

## Scope
- **Do:** `apps/web/src/lib/engine/baseline.ts` with a new or existing test file next to it; the baseline page only if decision 2 needs its error handling adjusted; `apps/web/src/app/stories/new/guided-actions.ts` with its test; the new guard test (place it under `apps/web/src/lib/ai/`); the done note.
- **Do not touch:** `gateway.ts`, `gateway.test.ts`, `usage.ts`, `spend.ts`, `budget.ts`, `universes.ts`, `world-pitch-call.ts`, `validator-call.ts`, `lib/engine/validator.ts`, `roles.ts`, anything dice, migrations, docs, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`. No network or provider call (mock the gateway functions), no database commands, no registry access, no build, no dev server, no git branch or commit steps. Other builders are editing `gateway*`, `validator*`, `roles.ts`, the settings actions and dice test files: a failure located only there is theirs; rerun once, then report it.

## Acceptance checks
- [ ] Baseline tests with the narrator call mocked: the recorder passed to it is a real story recorder (assert it is not the null recorder and that recording a row inserts with the story id and the acting user id, using the mocked database client the neighbouring tests use); a player, a GM, a spectator and a non-member are refused before any model call and before any chapter read; the owner succeeds.
- [ ] Guided action tests: the recorder and guard passed to `readWorldPitch` are user-scoped (no story id, the acting user's id); a budget refusal returns the action's error state and creates no draft.
- [ ] The guard test fails when a `nullUsageRecorder` import is added to any other file (show once with a temporary file or a temporary import, then remove it and confirm).
- [ ] Each of the two fixes shown failing before the change (run the new tests first, paste the failing summary).
- [ ] Full suite green and typecheck clean (paste totals; a typecheck failure located only in the validator files is another job's: report it).

## Return format
Write `handoffs/2026-11-22-done-unlogged-model-calls.md` from `~/.agents/templates/done-note.md`: for each call site what was recorded before and now, the root cause in one or two sentences, real check output, anything not done as decided, and any other unrecorded model call you noticed while reading (report only).

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
