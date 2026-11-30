# Done: F5 premise and story-plan history, round 2 fixes

Builder: Claude Sonnet. Handoff: `handoffs/2026-11-26-builder-premise-edit-history-fixes.md`.

## Fixes
1. F1: `supabase/tests/story_plan_edits.sql` case 2 now passes `stale - interval '1 millisecond'` with a comment that one transaction cannot show the trigger bump.
2. F2: migration policy is now `for select to authenticated using (can_read_private_story(story_id))`. Case 6 sets `request.jwt.claim.role` as well as `sub` before each `set local role authenticated`. No helper grants added.
3. F3: migration now `revoke all ... from public, anon, authenticated; grant select ... to authenticated; grant all ... to service_role`. RPC grants unchanged.
4. F4: `world/page.tsx` catches a failed `listStoryPlanEdits`; the history section shows "History unavailable." and the rest renders. Test added (rejecting reader).
5. F7: `premise-edit.ts` tracks `changed`; returns before the RPC when no section changed. Test added (no `premise` key, all sections empty, no RPC call).
6. F8: `plan-history-page.test.ts` test for owner with a player member role; expects one history call.

## Checks (apps/web, PowerShell)
- vitest, 5 files: `Test Files 5 passed (5)`, `Tests 66 passed (66)` (63 before, 3 new).
- `npm run typecheck`: no diagnostics, exit 0.
- SQL test not run (not allowed). Case 6 does not test the owner explicitly; GM and player only.

## Line endings (CR / LF)
- premise-edit.ts 148/148 (CRLF); world/page.tsx 122/122 (CRLF)
- premise-edit.test.ts 0/188; plan-history-page.test.ts 0/129; migration 0/165; SQL test 0/191 (LF)

## Skipped / unsettled
Logged items (F5, F6, F7 arc-plan half, minor notes) untouched. No open questions.
