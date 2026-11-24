# Done note: review of the unlogged-model-calls fix

**Reviewer:** Claude Sonnet 5.5 (a different model than the author, Codex gpt-6.1-terra). **Date:** 2026-11-22.
Brief: `handoffs/2026-11-22-reviewer-unlogged-model-calls.md`. No builder note exists; this note stands in for it.

## What was done (reconstructed from `git diff HEAD` and the new files)
- `apps/web/src/lib/engine/baseline.ts`: `assertMember` became `requireRole(storyId, userId, ['owner'])`, still the first statement, before the service client is created or any chapter or submission read. `nullUsageRecorder` became `createUsageRecorder(storyId, userId)`. `createBudgetGuard(storyId, userId)`, role `narrator`, model resolution, prompt and return value are unchanged. Root cause: the recorder was deliberately a no-op, so spend never moved and the budget guard never tripped; the member-level check let any member trigger the call.
- `apps/web/src/app/stories/new/guided-actions.ts`: `nullUsageRecorder` and `nullBudgetGuard` became `createUsageRecorder(null, user.id)` and `createBudgetGuard(null, user.id)` (same shape as `premise.ts`). Nothing else in the diff. Root cause: the story-less call was attributed to nobody, so it was neither logged nor capped.
- New, untracked tests: `src/lib/engine/baseline.test.ts` (new, not changed), `src/app/stories/new/guided-actions.test.ts`, `src/lib/ai/null-dependencies.test.ts`.
- `premise-model-grid.tsx` in `src/app/stories/new/` also shows as modified; it is outside this brief (finding 5).

## Answers
1. **Baseline.** The role check is the first line of `generateBaseline`; only `owner` passes (`hasRole` is an exact list match, no hierarchy). A non-member gets `notFound()` from the page's `getStory`. A player, GM or spectator passes `getStory` (they can already see the story), then `generateBaseline` throws `InsufficientRoleError`; the page catches it and renders red text with the raw message "User <their id> does not hold one of the required roles [owner] in story <id>." plus a Back link. No story content, no chapter text, no model call. The message exposes only their own user id, the story id they already have, and the role name (finding 3, minor). `getStory` leaks nothing a member could not already see.
2. **Guided pitch.** Recorder and guard are user-scoped with a null story. The rate limit still runs first (lines unchanged). A budget refusal goes through the action's existing catch and returns the error state; the test confirms no draft. With no story only the user's cap applies (`readStoryCap` returns null for a null story); a user with no `user_preferences` row or a null cap is allowed (`readUserCap` returns null).
3. **Guard test.** It scans every `.ts/.tsx/.js/.jsx/.mjs/.cjs/.mts/.cts` file under `apps/web/src`, recursively (route files included), excluding `*.test.*` and `*.spec.*`; whole-word regex for both names; the allowed list is exactly three files, each with a reason. Gaps: (a) files outside `src`, for example `apps/web/scripts/`, are not scanned; (b) a hand-written inline recorder or guard such as `{ record: async () => {} }` or `{ assertWithinBudget: async () => {} }` is not caught; (c) a re-export or import alias still contains the identifier and is caught. (a) and (b) are real but moderate (finding 2).
4. **Acceptance checks versus tests**
   - Baseline recorder inserts with story id and acting user id: `baseline.test.ts` "records the owner's comparison against the story and acting user" (asserts the inserted row has `story_id`, `user_id`, `role`). Covered.
   - Player, GM, spectator, non-member refused before any chapter or submission read and any model call: `baseline.test.ts` `it.each` over player, gm, spectator, null (asserts no `chapters` or `submissions` read and zero model calls). Covered. It does not assert that `stories` is unread.
   - Owner succeeds: same first test. Covered.
   - Budget guard still passed to the baseline narrator call: missing (`createBudgetGuard` is mocked away and never asserted). Not a listed acceptance check.
   - Guided action passes user-scoped dependencies: `guided-actions.test.ts` "attributes usage and budget to the user without a story" (asserts RPC args with null story and the user id, and the inserted row). Covered, using the real recorder and guard on a mocked database.
   - Budget refusal returns error state and creates no draft: "returns the budget refusal and creates no draft". Covered.
   - Guard test fails when a new use is added: covered by the test itself and demonstrated by breaks 1 and 4 below (each re-introduced a null name and tripped it). No separate temporary-file demonstration.
   - Each fix shown failing before the change: no builder evidence; the sensitivity breaks stand in for it.
   - Full suite and typecheck: see Checks.
5. **Sensitivity.** Files are LF-only (0 CR bytes); each was backed up by byte copy and restored by byte copy.
   Original SHA-256: baseline.ts `13c99af98b34b023950753b5db88f80e04298380385ab0992aa3da85e7678e30`; guided-actions.ts `e53ea63a269694232e9a95c46bf79bebbef4e3236e8a0d479f27d4669ec7e3e8`.

   | Break | Test files run | Failed tests |
   |---|---|---|
   | `nullUsageRecorder` back in baseline.ts | baseline.test.ts, null-dependencies.test.ts | null-dependencies "limits null usage..."; baseline "records the owner's comparison..." |
   | role list `['owner', 'gm']` | baseline.test.ts | "refuses role gm..." only (correct) |
   | role check moved after the Promise.all chapter reads | baseline.test.ts | all four refusals (player, gm, spectator, null) |
   | `nullBudgetGuard` back in guided-actions.ts | guided-actions.test.ts, null-dependencies.test.ts | null-dependencies; "attributes usage and budget..."; "returns the budget refusal and creates no draft" |

   Hash equal to the original after every restore and again at the end. One slip: a stray empty heredoc command hung and was stopped; it modified nothing (hashes matched afterwards).
6. **Other unrecorded calls (report only).**
   - `apps/web/scripts/model-bakeoff.ts` (untracked, outside `src`, not seen by the guard): defines its own recorder (line 294) and passes `budget: { assertWithinBudget: async () => {} }` (lines 327, 333, 341), with its own reserve and spending controls and a fetch allow-list. A manual evaluation script, not a product path.
   - `src/lib/engine/gatekeeper.ts` line 303: wrapper recorder that forwards to `args.usage.record`; not a no-op.
   - No production file imports `budget.test-helpers.ts`; no model-completion `fetch` in `src` outside `gateway.ts` and `media-gateway.ts` (other `openrouter.ai` fetches are model-list reads).
7. **Changes outside the brief.** None in the three source files. `premise-model-grid.tsx` is modified in the same folder and was not examined; many other files in the tree belong to other jobs.

## Findings
1. `apps/web/src/lib/engine/baseline.test.ts` line 12: `createBudgetGuard` is mocked and never asserted, so removing the baseline budget guard would pass. Root cause: guard mocked wholesale. owner-decision (low).
2. `apps/web/src/lib/ai/null-dependencies.test.ts` lines 5 and 17-19: scans `src` only and matches only the two names, so a new inline no-op recorder or guard, or one in `scripts/`, passes. Root cause: name-based scan. owner-decision (consider scanning `scripts/` and flagging `assertWithinBudget: async () => {}` literals).
3. `apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx` lines 41-53: a non-owner member sees the raw `InsufficientRoleError` message with their user id and story id. No story data leaks. Root cause: page prints any error message. owner-decision (low; could map to `notFound()`).
4. `apps/web/src/lib/engine/baseline.test.ts` lines 47-48: refusal test does not assert `stories` is unread. owner-decision (trivial).
5. `apps/web/src/app/stories/new/premise-model-grid.tsx`: modified but not reviewed (outside scope). owner-decision.

No fix-now findings.

## Checks (real output, from `apps/web`)
- `npx vitest run src/lib/engine/baseline.test.ts src/app/stories/new/guided-actions.test.ts src/lib/ai/null-dependencies.test.ts`: Test Files 3 passed (3), Tests 8 passed (8), exit 0.
- `npm test`: Test Files 162 passed (162), Tests 2044 passed (2044), exit 0.
- `npm run typecheck` (`tsc --noEmit`): exit 0, no output.
- Not run: build, dev server, database commands, network or model calls.
- Run versus read: tests, breaks and typecheck were run; page, membership, spend, usage, universes, gatekeeper and the bakeoff script were read only.

## Final hash confirmation
Computed after the last restore: baseline.ts `13c99af98b34b023950753b5db88f80e04298380385ab0992aa3da85e7678e30`, guided-actions.ts `e53ea63a269694232e9a95c46bf79bebbef4e3236e8a0d479f27d4669ec7e3e8`. Both match the originals.

**Verdict: APPROVE**
