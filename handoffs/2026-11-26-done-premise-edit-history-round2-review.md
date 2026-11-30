# Review round 2: F5 premise and story-plan history

Handoff: `handoffs/2026-11-26-reviewer-premise-edit-history-round2.md`. Reviewer: Claude Opus subagent. Author: Claude Sonnet.
Judged against the round 1 review (`handoffs/2026-11-26-done-premise-edit-history-review.md`), the Manager's fix brief (`handoffs/2026-11-26-builder-premise-edit-history-fixes.md`), the done note (`handoffs/2026-11-26-done-premise-edit-history-fixes.md`) and CLAUDE.md rules 1-8. Review only. No files under review were edited. No build, database, SQL, supabase, git or network calls were made.

## Verdict: APPROVE

Every fix-now item from round 1 is fixed as the Manager specified. The Manager's transactional run of the migration plus the SQL test passed. The two findings below are low-severity test gaps and do not block.

## F1-F8 status

| Item | Status | Where |
|---|---|---|
| F1 SQL case 2 cannot conflict | Fixed | `supabase/tests/story_plan_edits.sql:69-71`: token is `stale - interval '1 millisecond'`, with the comment the brief asked for. |
| F2 case 6 raises 42501 / policy helper | Fixed | Migration `:29-30` now `for select to authenticated using (can_read_private_story(story_id))`. No grant of `is_story_role` anywhere in the test. Case 6 at test `:129-169`. |
| F3 grant style | Fixed | Migration `:34-36`: `revoke all ... from public, anon, authenticated; grant select ... to authenticated; grant all ... to service_role`. RPC grants unchanged (`:99-100`, `:164-165`). |
| F4 page fallback | Fixed | `world/page.tsx:43-51` try/catch sets `historyUnavailable`; `:113-117` shows "History unavailable." in place of `PlanHistory`. Test at `plan-history-page.test.ts:87-93`. |
| F5, F6 | Logged follow-ups (not re-reported) | n/a |
| F7 premise half | Fixed | `premise-edit.ts:114,132,138`: `changed` flag, early return before the RPC. Test at `premise-edit.test.ts:176-181`. |
| F7 arc-plan half | Logged follow-up (not re-reported) | n/a |
| F8 owner branch untested | Fixed | `plan-history-page.test.ts:80-85`: `owner = true`, role `player`, expects 1 history call. |

## Findings (ranked)

### R1. fix-now (low, tests): the fallback test does not prove "only on failure" or "rest still renders"
- Where: `apps/web/src/app/stories/[storyId]/world/plan-history-page.test.ts:74-78` and `:87-93`.
- Gap: the GM success test (`:74-78`) never renders the page, so a regression that always showed "History unavailable." (or showed it alongside the empty list) would pass. The failure test checks the text but not that another part of the World tab rendered (for example the `Author` heading or "Plan history" being absent).
- Code is correct today (`page.tsx:113-117` is an either/or). Fix: in the GM test, render and assert `not.toContain('History unavailable.')` and `toContain('No premise or story-plan edits recorded yet.')`; in the failure test, also assert `toContain('Author')` and `not.toContain('Plan history')`.

### R2. owner-decision (low, tests): the no-op test covers only the no-originals path
- Where: `apps/web/src/lib/engine/premise-edit.test.ts:176-181`.
- The new test calls `setPremiseSections` without `originals`. The originals path (`premise-edit.ts:118-123`) also reaches `if (!changed) return;` when every submitted section equals its shown value, but no test pins it. The early return is shared, so removing it would still fail the existing test; this only matters if the two branches are later split. Optional one-line addition.

### Notes (no action)
- Behaviour change, acceptable: an unchanged save on a stale form now returns silently instead of reaching the RPC's `'conflict'`. Nothing is written, so nothing can be lost.
- Case 6 does not test the owner. `can_read_private_story` (`20261122000002:27-31`) checks `story_members.role in ('owner','gm')`, and the owner's member row has role `owner` (test `:41`, `membership.ts:52`). The owner and GM go through the same `in` predicate, so the GM half already exercises the mechanism. The only untested part is the literal `'owner'` in an already-reviewed, committed helper. Not required.

## Answers

1. **F1-F8:** see the table.
2. **Grants and case 6.** The migration's grants (`:34-36`) match `20261122000002:39-52` in shape, and add `public` to the revoke as `20261123000013` does. `can_read_private_story` is executable by `authenticated` (`20261122000002:41`), so the policy no longer fails closed. Case 6 sets `request.jwt.claim.sub` and `request.jwt.claim.role` with `set_config(..., true)` and then `set local role authenticated`, the same pattern 14 other files in `supabase/tests/` use; Supabase's `auth.uid()` reads `request.jwt.claim.sub` first. Both halves are proven: the player count must be 0 (`:133-134`), the GM count must be at least 2 (`:140-141`), and the Manager's run printed "all checks passed". The owner gap does not matter (see Notes).
3. **Wrong-reason passes.** The player half alone could pass with unset claims (`auth.uid()` NULL gives 0 rows). It is protected by the GM half, which uses the same claim mechanism and must see at least 2 rows; if claims were not reaching `auth.uid()`, the GM half would fail. A missing `select` grant would raise 42501, which is uncaught and aborts the block, so a 0 cannot come from a privilege error. The write refusals (`:143-168`) pass on missing table privileges, which is the intended defence. Case 2 now cannot pass by accident: the token differs from the stored value by construction, and the test also checks no row and an unchanged ledger. Cases 4 and 5 compare counts against `n` taken after the prior writes, so they are meaningful.
4. **Premise no-op.** `changed` is set only after the same compare that the conflict check uses (`premise-edit.ts:118-126`): with originals, a section is changed only when `submitted !== shown`, and the conflict check runs against `shown` in the same branch; without originals, against `stored`. No real change can be skipped: any submitted value different from the comparison baseline sets `changed = true` (`:132`). Clearing a section when the stored key is missing: the stored value normalises to `''`, so `''` is not a change and no write happens, which is correct (nothing to remove). With originals, if the form showed text but the key is now missing, clearing it hits the conflict check (`stored '' !== shown`), as before. The round 1 F7 case (`{}` written over a missing key) can no longer occur: a delete requires a non-empty baseline, which implies the key exists.
5. **"History unavailable."** Shown only when `listStoryPlanEdits` throws (`page.tsx:46-50`, `:113-117`). An empty history renders `PlanHistory`, which shows "No premise or story-plan edits recorded yet." (`plan-history.tsx:77-78`). The catch is local to the history read, so the rest of the page renders. Test coverage of the negative half is R1.
6. **Tests.** Each new test would fail if its behaviour broke: removing `if (!changed) return;` makes the RPC mock record a call (`premise-edit.test.ts:179`); dropping `owner ||` from `isGM` makes `historyCalls` 0 (`plan-history-page.test.ts:84`); removing the try/catch makes the page reject (`:90`). No existing assertion was weakened or removed; the 63 prior tests are intact and 3 were added.
7. **New issues.** None in code. Test gaps R1, R2 only.
8. **Checks:** below.

## Checks run (PowerShell, `apps/web`, real output)

- `npx vitest run src/lib/engine/premise-edit.test.ts src/lib/engine/world-authoring.test.ts src/lib/engine/story-plan-history.test.ts "src/app/stories/[storyId]/world/plan-history-page.test.ts" "src/app/stories/[storyId]/world/premise-visibility.test.ts"`: `Test Files  5 passed (5)`, `Tests  66 passed (66)`, exit=0.
- `npm run typecheck` (`tsc --noEmit`): no diagnostics, exit=0.
- Not run, per the rules: SQL test, migration apply, advisors. The Manager's transactional run is the SQL evidence.

## Line endings (`[IO.File]::ReadAllBytes`, CR / LF)

All match the done note.

| File | CR | LF | Ending |
|---|---|---|---|
| lib/engine/premise-edit.ts | 148 | 148 | CRLF |
| world/page.tsx | 122 | 122 | CRLF |
| lib/engine/premise-edit.test.ts | 0 | 188 | LF |
| world/plan-history-page.test.ts | 0 | 129 | LF |
| migrations/20261125000010_story_plan_edits.sql | 0 | 165 | LF |
| tests/story_plan_edits.sql | 0 | 191 | LF |
| handoffs/2026-11-26-done-premise-edit-history-fixes.md | 0 | 23 | LF |

## CLAUDE.md rules 1-8

All still hold. Rule 5: RLS is enabled in the creating migration and now uses a helper `authenticated` can execute. Rule 2: unchanged. Rules 6-8: no model calls.
