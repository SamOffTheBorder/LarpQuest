# Review: F5, before/after history for premise and story-plan edits

Handoff: `handoffs/2026-11-26-reviewer-premise-edit-history.md`. Reviewer: Claude Opus subagent. Author: Claude Sonnet.
Judged against `handoffs/2026-11-25-builder-premise-edit-history.md`, the done note `handoffs/2026-11-25-done-premise-edit-history.md`, and CLAUDE.md rules 1-8. Review only. No files under review were edited. No database, SQL, supabase, git or network calls were made.

## Verdict: REQUEST CHANGES

The migration, RPCs, engine wiring, UI and types meet the standard. The SQL test would fail when the Manager runs it, at two points (F1, F2). Both fixes are confined to `supabase/tests/story_plan_edits.sql`. Re-review only needs that file.

## Findings (ranked)

### F1. fix-now (high): SQL case 2 cannot conflict, so the test fails at line 70
- Where: `supabase/tests/story_plan_edits.sql:48` and `:69-70`.
- Why: the test runs in one transaction (`begin` :12). Two values are both `now()`, which is fixed at the transaction start:
  - the `stories.updated_at` default (`20260812000001_stories_and_members.sql:22`);
  - the `touch_updated_at` trigger (`20260813000001_harden_helper_functions.sql:23`).
- Effect: after case 1's update, `updated_at` still equals `stale`. Case 2 then:
  - returns `'applied'`, not `'conflict'`;
  - writes "Stale write" plus a second history row;
  - raises `stale edit did not conflict: applied`.
- Fix: pass a value that cannot equal the stored one, for example `stale - interval '1 millisecond'`.
- Note: one transaction cannot show the trigger bumping `updated_at`. The test can only prove that a mismatched token conflicts.

### F2. fix-now (high): SQL case 6 raises 42501 instead of counting rows
- Where: `supabase/tests/story_plan_edits.sql:128-131` (and :134-137).
- Why:
  - The new policy calls `is_story_role` (`20261125000010_story_plan_edits.sql:30`).
  - Execute on that function is already revoked from `authenticated` by a committed migration (`20260820000004_harden_invite_functions.sql:7`). `supabase/tests/storage_policies_granted_helpers.sql:192-194` asserts that it stays revoked.
  - Postgres checks EXECUTE on policy functions when it initialises the policy (explained at `20261124000001_policy_helpers_and_storage.sql:7-11`).
  - So the player's `select count(*)` as `authenticated` raises "permission denied for function is_story_role". Nothing catches the error, so the DO block aborts.
- Fix: grant the helpers for the transaction only and revoke them afterwards, as `supabase/tests/dice_turn_plans.sql:450-460` does: `grant execute on function is_story_member(uuid), is_story_owner(uuid), is_story_role(uuid,text[]) to authenticated;` before case 6, and the matching `revoke` after it.
- How this differs from the known item: the known item treats the revoke as planned for slice 10. It is already in effect. So today every session-client read of `story_plan_edits` fails closed, GM reads included.
  - No leak: the app reads with the service role.
  - The "a GM sees rows by RLS" half of Q4 does not hold today.
- Owner-decision, folded into the known slice-10 routing: switch the policy to `can_read_private_story(story_id)` with `to authenticated`.
  - That function checks owner/gm and is granted to authenticated (`20261122000002_gm_only_rule_visibility.sql:27-41`).
  - `gatekeeper_rulings` already uses it (`20261123000013_gatekeeper_rulings.sql:38`).
  - The switch would remove the need for the test-only grant. I did not demand it, because the brief specified `is_story_role`.

### F3. fix-now (low): grant style differs from recent migrations
- Where: `supabase/migrations/20261125000010_story_plan_edits.sql:34` and `:29-30`.
- What differs:
  - The revoke omits `public`.
  - The policy has no `to authenticated`.
  - Recent migrations, for example `20261123000013_gatekeeper_rulings.sql:38-42`, use `for select to authenticated`, `revoke all ... from public, anon, authenticated` and `grant all ... to service_role`.
- Harmless in practice: tables grant nothing to PUBLIC by default, and `anon` is revoked. Match the house style when the test is touched, or leave it for the slice-10 rewrite.

### F4. owner-decision (low): the World page has no fallback if the history read fails; deploy order matters
- Where: `apps/web/src/app/stories/[storyId]/world/page.tsx:43`.
- Problem: `listStoryPlanEdits(...)` has no `.catch`, unlike `getArcPlanDraft(...).catch(() => null)` at :38. A failure in the read, in `getUsernames`, or a missing table takes down the whole World tab for the owner and GMs.
- Deploy order: the migration must be applied before this code ships. Otherwise:
  - premise saves fail ("Could not save the premise.");
  - `setArcPlan`, `fireBeat` and `voidBeat` throw;
  - beat arming (`turns.ts:929` try/catch, post-publish) and story-creation scheduling (`premise.ts:536-542` try/catch) fail silently, logged only. Rule 2 still holds, because publication is never blocked.
- Suggested fix: add `.catch(() => [])`, or show "history unavailable".

### F5. owner-decision (low, pre-existing race): beat writers read the plan without the lock
- Where: `apps/web/src/lib/engine/world-authoring.ts:696` (`mutateBeat`) and `:817` (`addPrivateArmedBeat`).
- Problem: the RPC locks only around the final set. Two concurrent arc-plan writers, for example a post-publish beat arm while the GM fires a beat, can still lose one change inside `arc_plan`.
- Mitigation: the history row's `before_value` is read under the lock, so the loss is at least visible in history.
- Possible fix: pass the expected prior plan to the RPC (compare-and-set) and retry once.

### F6. owner-decision (low): whole-`turn_config` writers can still revert `arc_plan` with no history row
- Twelve call sites still read the whole `turn_config` and write it back:
  - `chapter-illustration.ts:86`;
  - `chapter-video.ts:78`;
  - `dice-switch.ts:32`;
  - `mode-switching.ts:90,146,205,226,263`;
  - `stories.ts:334,472`;
  - `world-authoring.ts:341,389`.
- Effect: one of these that interleaves with an arc-plan RPC writes back the stale `arc_plan`. The history then shows an edit that was silently undone.
- `world_ledger` is safe: the advisor and canon-edit RPCs lock the row (`20260906000002_world_advisor.sql:83-86`, `20260907000001_gm_canon_edit.sql:117-120`).
- Not a regression. Worth a later "patch one key" helper.

### F7. fix-now (low): an edge case writes an "applied" row with no visible change
- Where: `apps/web/src/lib/engine/premise-edit.ts:108-113,135` with the RPC at `20261125000010_story_plan_edits.sql:82`.
- Case: when `world_ledger` has no `premise` key, saving the form unchanged sends `{}`. The RPC compares NULL with `{}`, writes `premise: {}`, and logs a row with before null and after `{}`. That breaks "an unchanged value writes nothing" in this edge case.
- Fix: skip the RPC when no section changed.
- Arc plan: `before_value` is the raw stored plan and `after_value` is the Zod-parsed plan (`world-authoring.ts:734`). A no-op save over un-normalised data can log a row that differs only by defaults. Owner-decision, low.

### F8. fix-now (low, tests): the owner branch of `isGM` is untested
- Where: `apps/web/src/app/stories/[storyId]/world/plan-history-page.test.ts:66-77`.
- Gap: the test covers a player and a GM, but not `h.owner = true` with a non-gm member role. That is the `owner ||` branch at `page.tsx:40`.
- Fix: add one test that expects `historyCalls` to be 1.

### Minor notes (no action required)
- `summarizeArcPlanEdit` diffs beat status by index. Reordering beats shows spurious status changes.
- The brief's "advisor requester name" pattern does not exist; the World advisor panel shows no names. `getUsernames` plus `fallbackName` (`story-plan-history.ts:132,142`) is the same pattern `membership.listMembers` uses, so the builder's choice is correct.
- A SQL `NULL` `p_premise` or `p_plan` would hit the NOT NULL constraint on the column, through `jsonb_set` returning NULL. The app never passes NULL.
- Both RPCs check the role before taking the row lock. This is benign.
- The initial premise write at story creation (`premise.ts:498`) logs no row. That is reasonable, because the first edit's `before_value` captures it.

## Answers

1. **Null and missing values: OK.**
   - `world_ledger` and `turn_config` are `jsonb not null default '{}'` (`20260812000001_stories_and_members.sql:17-18`).
   - Both RPCs also coalesce a NULL or non-object value to `{}` (:77-79, :143-145).
   - `jsonb_set(..., create_missing => true)` adds a missing `premise` or `arc_plan` key, and `before_value` is then NULL.
   - A first edit can neither wipe the column nor silently do nothing.
2. **`updated_at`: OK.**
   - The BEFORE UPDATE trigger bumps `updated_at` on every `stories` update, the same as under the old `.update` path.
   - Precision is safe. PostgREST returns the microsecond string, `premise-edit.ts:138` passes it back as a string, and no JS `Date` is involved.
   - An arc-plan write, including an automatic beat-check arm, does bump `updated_at`. A GM editing the premise therefore gets a conflict after a beat check. This was already true, because the old `persistArcPlan` `.update` fired the same trigger. `'unchanged'` now avoids needless bumps.
3. **RPCs: OK.**
   - Both are security definer with `search_path = public, pg_temp`.
   - Both are revoked from public, anon and authenticated, and granted to `service_role` (:98-99, :163-164).
   - The owner/gm check uses `story_members`. The owner holds a members row (`membership.ts:52`).
   - `beat_check` and `story_creation` skip the RPC check, but every app path checks first:
     - `mutateBeat` calls `requireRole(owner, gm)` at :694 for every source;
     - `armBeat` gets `story.owner_id` from `beat-check.ts:207`;
     - `addPrivateArmedBeat` calls `requireRole` at :815, reached from `premise.ts:537`.
   - No user path reaches either source without a role check.
   - `for update` comes before the read, "unchanged" uses `is not distinct from` (semantic jsonb equality), and an unknown or NULL source raises.
4. **Table and RLS: OK except F2 and F3.**
   - RLS is on, there is one select policy, and there are no write policies.
   - `editor_id` references `auth.users on delete set null`.
   - Only the edited subtree is stored, and the index is `(story_id, created_at desc)`.
   - Players and spectators get no rows: the policy limits rows to owner/gm, and as built it errors for everyone on a session client.
5. **App code: OK except F4.**
   - `requireRole` runs before the read (`story-plan-history.ts:118`).
   - History is fetched only when `isGM`, and `isGM` includes the owner (`page.tsx:40,43`). It renders inside the `isGM` block (:75, :105).
   - `plan-history.tsx` uses JSX text and `<pre>` only, with no `dangerouslySetInnerHTML`.
   - The caller mapping matches the brief: `setArcPlan`, `fireBeat` and `voidBeat` are `gm`, `armBeat` is `beat_check`, and `addPrivateArmedBeat` is `story_creation`.
   - `stashArcPlanDraft` and `clearArcPlanDraft` are unchanged.
   - `story_plan_edits` appears only in `premise-edit`, `story-plan-history`, `world-authoring`, their tests and the types. It is in no export, sheet or share path.
6. **SQL test: covers every listed case and is wrapped in `begin` / `rollback`, but two cases are broken.**
   - Case 2 cannot fail for the right reason (F1).
   - Case 6 errors before it asserts anything (F2).
   - The other cases would fail if the behaviour broke: cases 1, 3, 4, 5 and 7, plus the insert, update and delete refusals, which fail on missing table privileges before RLS is checked.
7. **Vitest: OK.**
   - The mocks record reads (`h.reads` at `.single()` and `.limit()`) and RPC calls (`h.rpcCalls`, and the `rpc` recorder at `world-authoring.test.ts:26-30`). A stray read or RPC would show up.
   - Changes to `premise-edit.test.ts`:
     - The player test adds "0 reads, no RPC" (:68-74).
     - New test: the RPC arguments (:76-88).
     - New test: an RPC error is not a conflict (:90-95).
     - The conflict test is renamed and now asserts `p_expected_updated_at` plus the `'conflict'` result, replacing the old 0-rows-matched assertion (:120-133).
     - The stale-originals test adds "no RPC" (:173).
   - Every change follows the move from `.update` to the RPC. None weakens a test.
8. **Types: OK.** `database.types.ts:2215-2255` and the function entries at :2534-2551 match the SQL signatures, and both return `string`.
9. **Checks: see below.**

## Checks run (PowerShell, `apps/web`, real output)

- `npx vitest run src/lib/engine/premise-edit.test.ts src/lib/engine/world-authoring.test.ts src/lib/engine/story-plan-history.test.ts "src/app/stories/[storyId]/world/plan-history-page.test.ts" "src/app/stories/[storyId]/world/premise-visibility.test.ts"`: `Test Files  5 passed (5)`, `Tests  63 passed (63)`, exit=0.
- `npm run typecheck` (`tsc --noEmit`): no diagnostics, exit=0.
- Not run, as the handoff rules require: the SQL test, migration apply, db advisors and the RLS coverage query.

## Line endings (byte count, `[IO.File]::ReadAllBytes`)

Every count matches the done note's table.

| File | CR | LF | Ending |
|---|---|---|---|
| lib/engine/premise-edit.ts | 143 | 143 | CRLF |
| lib/engine/world-authoring.ts | 850 | 850 | CRLF |
| lib/supabase/database.types.ts | 3221 | 3221 | CRLF |
| world/page.tsx | 110 | 110 | CRLF |
| lib/engine/world-authoring.test.ts | 609 | 609 | CRLF |
| lib/engine/premise-edit.test.ts | 0 | 181 | LF (original unknown; not a finding) |
| lib/engine/story-plan-history.test.ts | 0 | 93 | LF |
| world/plan-history-page.test.ts | 0 | 112 | LF |
| lib/engine/story-plan-history.ts | 0 | 151 | LF |
| world/plan-history.tsx | 0 | 114 | LF |
| migrations/20261125000010_story_plan_edits.sql | 0 | 164 | LF |
| tests/story_plan_edits.sql | 0 | 187 | LF |

## CLAUDE.md rules 1-8

All hold.
- Rule 1: there is no branch on genre, universe or media type. The `target` and `source` labels are data.
- Rule 2: beat-arm failures stay post-publish inside a try/catch.
- Rule 3: does not apply. These are story columns, not entities, and the history table is append-only with no update or delete path.
- Rule 4: untouched.
- Rule 5: RLS is enabled in the migration that creates the table.
- Rules 6 and 8: there are no model calls.
- Rule 7: the arc plan goes through `arcPlanSchema.parse` before the write.
