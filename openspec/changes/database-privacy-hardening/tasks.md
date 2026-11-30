The SQL drafts live in `draft-migrations/`. Their file names use proposed timestamps. When a slice is approved, the Manager copies its draft into `supabase/migrations/` under the next free timestamp, keeping the suffix. Every draft is additive and re-runnable, and any new table creates its RLS in the same file (rule 5). After each migration the Manager:

- applies it locally;
- runs the slice's test from `draft-migrations/tests/`, copied into `supabase/tests/`;
- runs `supabase/tests/rls_coverage.sql` and `supabase db advisors`;
- re-runs `supabase/tests/export_jobs_requester_only.sql`.

Dispatched Builders write the app code and the colocated tests. Only the Manager runs database commands.

Each slice ends green on `npm test`, `npm run typecheck` and (once per slice) `npm run build` from `apps/web`. The old helpers `is_story_member`, `is_story_owner` and `is_story_role` are never re-granted.

## 0. Specification

- [ ] 0.1 The owner reviews `proposal.md` and the open questions Q1-Q8 in `design.md` section 13, then either picks answers or accepts the recommendations.
- [ ] 0.2 Run `openspec validate database-privacy-hardening`.

## 1. Slice 1: policy helpers and storage policies

- [ ] 1.1 Copy `draft-migrations/20261124000001_policy_helpers_and_storage.sql`. It adds the helpers `can_read_story`, `storage_object_story_id` and `can_read_chapter_media_object`, and replaces the six storage policies that call revoked helpers.
- [ ] 1.2 Copy `draft-migrations/tests/storage_policies_granted_helpers.sql` into `supabase/tests/`. It must fail before the migration and pass after it.
- [ ] 1.3 Confirm that `supabase/tests/export_jobs_requester_only.sql` passes unchanged. This is the slice's acceptance check.

## 2. Slice 2: `export_jobs_insert`

- [ ] 2.1 Copy `draft-migrations/20261124000002_export_jobs_insert.sql`, or use the Q5 alternative if the owner picks it.
- [ ] 2.2 Re-run `export_jobs_requester_only.sql`. Add a check that an `authenticated` insert into `export_jobs` is refused.

## 3. Slice 3: app prerequisites (Builder, `apps/web`, no migration)

- [x] 3.1 `lib/engine/search.ts`: after `search_story` succeeds, read the matched chapters with the service role, scoped to the story id and the returned ids, not with the session client. Add a test with the service client mocked.
- [x] 3.2 `app/settings/spending/page.tsx`: surface read errors instead of treating them as zero rows. Add a test.
- [x] 3.3 `lib/ai/spend-actions.ts`: assert ownership server-side (owner role from the service-role membership read), then update `stories.spend_cap_usd` with the service role. Add tests for the owner, a GM (refused), a player (refused) and a non-member (refused).
- [x] 3.4 Grep check: no other `createClient()` (session-client) read of `chapters`, `stories`, `usage_log`, `chapter_images` or `chapter_videos` remains in `apps/web/src`. Record the result in the done note.

## 4. Slice 4: `usage_log`

- [ ] 4.1 Copy `draft-migrations/20261124000004_usage_log_select.sql`.
- [ ] 4.2 Copy `draft-migrations/tests/usage_log_own_rows.sql` into `supabase/tests/`.
- [ ] 4.3 Check by hand that the spending page shows the user's own rows on the local stack.

## 5. Slice 5: chapter media rows

- [ ] 5.1 Copy `draft-migrations/20261124000005_chapter_media_rows.sql`.
- [ ] 5.2 Copy `draft-migrations/tests/chapter_media_visibility.sql` into `supabase/tests/`.
- [ ] 5.3 Grep check: no browser or session-client code selects `prompt` or `error` from either media table.

## 6. Slice 6: `chapters` manager-only (after slice 3.1)

- [ ] 6.1 Copy `draft-migrations/20261124000006_chapters_manager_only.sql`.
- [ ] 6.2 Copy `draft-migrations/tests/chapters_manager_only.sql` into `supabase/tests/`.

## 7. Slice 7: search without GM notes

- [ ] 7.1 Before copying, check whether the sibling change `player-privacy-and-profiles` has already replaced `search_story`. If it has, rebase this draft's `search_story` body on the sibling's version, keeping both changes.
- [ ] 7.2 Copy `draft-migrations/20261124000007_search_without_gm_notes.sql`. It needs Postgres 17 (`alter column ... set expression`). Confirm the local and hosted versions first.
- [ ] 7.3 Copy `draft-migrations/tests/search_without_gm_notes.sql` into `supabase/tests/`.
- [ ] 7.4 Builder: add a shared fixture file `apps/web/src/lib/markdown/gm-notes.fixtures.json` (synthetic text only) and a vitest that runs it through `stripGmNotes`. The Manager runs the same fixtures through `strip_gm_note_paragraphs` locally and records any mismatch. Known difference: JavaScript's `trim()` also strips Unicode whitespace, which the SQL `\s` class may not. Add a fixture that covers it.

## 8. Slice 8: `stories`, `turn_config` and `world_ledger` (after slices 1 and 3.3)

- [ ] 8.0 Builder: move `world_ledger` reads off the session client. Inventory of every app read of `stories.world_ledger` (2026-11-25; no `select('*')` on `stories` exists anywhere in `apps/web/src`):
  - `lib/engine/stories.ts:137` (`STORY_COLUMNS`, used at :192, :226, :263, :421 and by `createStory` through the `create_story` RPC row): service role (`createServiceRoleClient`, after `requireMember` in `getStory`). Replacement: none needed for the revoke. `getStory` returns the raw `worldLedger` to any member's server code, so members must only ever receive `publicPremise(...)` output; callers today are `page.tsx:97` and `world/page.tsx:41` (both `publicPremise`) and the GM-only `world/page.tsx:88`. Guard that already exists: `app/stories/[storyId]/turn-panel-story.ts` with `turn-panel-story.test.ts`, used at `page.tsx:148`, strips the story before it reaches the client turn panel. Still missing: a test that no `'use client'` component takes a `Story`-typed prop. The advisor path (see the `world-advisor.ts:180` item below) is closed by restricting asking to owner and GM.
  - `lib/engine/turns.ts:1398` (`buildTurnContext`, :1396): service role. No change; the narrator needs the full ledger.
  - `lib/engine/chapter-revision.ts:105`: service role (`createServiceRoleClient`, :78). No change.
  - `lib/engine/premise-edit.ts:97` (read, `.from('stories')` at :98, select at :99) and :140 (write through the `apply_premise_edit` RPC): service role (client created at :96). No change; the caller gates on GM.
  - `lib/engine/premise.ts:498` (write in `approvePremise`): service role. No change.
  - `app/stories/[storyId]/world/page.tsx:88`: `rawPremiseSections(story.worldLedger)` from `getStory` (service role), rendered only inside `isGM`. No change; keep the `isGM` condition.
  - `lib/engine/world-advisor.ts:180` consumes `story.worldLedger` from `getStory` and sends it to the model. Until part B of the F2 round 2 job, any member could ask the World Advisor and was shown the answer, so a player could draw GM-private premise triggers and hook gates out of it. That path is now closed: asking is owner and GM only (`requireRole(..., ['owner', 'gm'])` in `askWorldAdvisor`, checked before `getStory` or any model call; the panel is not rendered for players). `lib/engine/context.ts:276` (`assembleContext`) is not fed by `getStory`: it is fed by `turns.ts:1533` (the narrator) and `chapter-revision.ts:152` (owner or GM only). Neither returns the raw ledger to members.
  - Database functions `apply_world_advisor_edit` and `apply_gm_canon_edit` read and write the column as security definer: unaffected.
  - Database functions `apply_premise_edit` and `apply_arc_plan_edit` (`20261125000010_story_plan_edits.sql`, F5) read and write the column (premise and arc plan) as security definer, and append the `story_plan_edits` history row: unaffected. They are called only by the service role (`premise-edit.ts:140`).
  - Result: no session-client read of `world_ledger` exists today, so no replacement is required before the revoke. Re-run the grep (`world_ledger`, `worldLedger`, `select('*')` on `stories`, users of `STORY_COLUMNS`) at build time to confirm nothing was added.
- [ ] 8.1 Copy `draft-migrations/20261124000008_stories_select_and_turn_config.sql`.
- [ ] 8.2 Add a SQL test (Builder authors it, Manager runs it) in the house style. It asserts that a member can read `stories.title`, that selecting `turn_config` as `authenticated` raises 42501, that selecting `world_ledger` as `authenticated` raises 42501, that only the owner can update, and that delete is refused. (No slice 8 test exists yet in `draft-migrations/tests/`.)
- [ ] 8.3 Grep check: no session-client code selects `turn_config`, `world_ledger` or `*` from `stories`.

## 9. Slice 9: manager-only store (after slices 6 and 8)

- [ ] 9.1 Copy `draft-migrations/20261124000009_manager_store.sql`. It creates the tables, RLS, grants and `backfill_manager_store()`. The migration does not run the backfill.
- [ ] 9.2 Copy `draft-migrations/tests/manager_store.sql` into `supabase/tests/`. The test calls `backfill_manager_store()`, which scans the whole database, so run it against a local database only; it is rolled back.
- [ ] 9.3 The Manager runs `select * from public.backfill_manager_store();` once with the service role locally, inspects row counts per story against `extractGmNotes`, reviews any `skipped_long_notes` (notes over 20000 characters are skipped, not truncated), and re-runs it to confirm it is idempotent.
- [ ] 9.4 Builder: add the service-only RPCs `set_story_arc_direction` and `publish_chapter_with_gm_notes` in a new migration, with RLS unchanged. Then dual-write from `world-authoring.ts:341, 389, 731`, `premise.ts:557`, chapter publish, revision, manual chapters and both importers. A failed note insert logs and continues, and never blocks publication (rule 2).
- [ ] 9.5 Builder: add a parity test of `extractGmNotes(prose).notes` against the stored rows, using synthetic fixtures.
- [ ] 9.6 Builder: switch readers (`turns.ts:1419`, `world-authoring.ts:228, 252, 358`, `chapter-prose.tsx`). Keep a one-time `turn_config` fallback that logs when a story has no `story_arc_direction` row.
- [ ] 9.7 Builder: stop writing `arc_plan` and `arc_plan_draft` into `turn_config`. The keys stay in place, unread.
- [ ] 9.8 GATE: removing the old keys or rewriting `chapters.prose` is an owner decision (Q1, Q3). It is not part of this change.

## 10. Slice 10: remaining policy replacements

- [ ] 10.0 Inventory note (2026-11-26): `story_plan_edits_select` (`20261125000010_story_plan_edits.sql:29-30`, F5) is already `for select to authenticated using (can_read_private_story(story_id))`. It does not call `is_story_role` or any revoked helper, so slice 10 does not replace it; keep it in the `policy_inventory_no_revoked_helpers.sql` run and in the owner/GM group.
- [ ] 10.1 Re-run the service-role writer grep from `design.md` section 3. Confirm that no browser-side insert, update or delete on the slice 10 tables exists, apart from the `security definer` RPCs.
- [ ] 10.2 Copy `draft-migrations/20261124000010_remaining_policy_replacements.sql`.
- [ ] 10.3 Copy `draft-migrations/tests/policy_inventory_no_revoked_helpers.sql` into `supabase/tests/`. It passes fully only after slice 11.

## 11. Slice 11: `story_members` dead write policies

- [ ] 11.1 Copy `draft-migrations/20261124000011_story_members_dead_policies.sql`, or drop the policies instead if the owner approves Q6.
- [ ] 11.2 Re-run `policy_inventory_no_revoked_helpers.sql`. It must now pass.

## 12. Close-out per slice

- [ ] 12.1 Independent review by a different model for every slice with a migration. Security risk is high for slices 1, 6, 8, 9 and 10.
- [ ] 12.2 Write a done note per slice. Report failing or skipped checks as such, and record each bug fixed with its root cause (`design.md` section 10).
- [ ] 12.3 Hosted promotion (`supabase db push`) is an owner step after local verification.
