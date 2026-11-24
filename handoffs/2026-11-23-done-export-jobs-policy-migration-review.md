# Review: export_jobs policy migration (finding 1) and failed-view draft keys (finding 6)

Reviewer: Claude Opus (subagent). The author was Claude Sonnet. I only read files and ran the two required commands. I ran no database, supabase, build or git-write command, and did not read `.env*`.

## Verdict: APPROVE

- **The migration** `supabase/migrations/20261123000031_export_jobs_requester_only.sql` is correct.
- **The draft-key change** in `turn-panel.tsx` and `submission-form.tsx` is correct.
- **The SQL test** runs and rolls back, but proves less than it claims. Its object-download assertion passes even with no protection in place, and it has no removed-member case. Findings R1 and R2 are fix-now on the test only; the schema needs no change. Finding 1 should not be closed until they are done.

**It is safe to apply locally.** The migration only adds things, can be re-run safely, rewrites no data, edits no applied migration, and its file name sorts last. Note that `supabase migration up --local` will also apply `20261123000024_dice_turn_plans.sql` and `20261123000030_voice_cast.sql`. This review did not cover those two.

## Findings

| # | Sev | File:line | Finding | Mark |
|---|---|---|---|---|
| R1 | Medium | `supabase/tests/export_jobs_requester_only.sql:35-36` | **The storage check can never fail.** It counts `storage.objects` rows for the GM's object, but the test never inserts that object, so the count is always 0, with or without the policy. The prior review asked for proof that a player cannot read a GM's *object*, and this does not give it. **Fix:** while still `postgres`, before any role switch, insert two objects: `insert into storage.objects (bucket_id, name) values ('story-exports', story::text||'/'||gm_job::text||'.md'), ('story-exports', story::text||'/'||player_job::text||'.md');`. Then assert: other_player sees 0 of either; player sees their own object (1) and not the GM's (0); GM and owner see 2; outsider sees 0. If this local stack refuses a direct insert into `storage.objects` as postgres, say so in the done note rather than leaving the check empty. | fix-now |
| R2 | Medium | `supabase/tests/export_jobs_requester_only.sql` (after line 48) | **No removed-member case.** The brief requires that a requester who is removed from the story loses access. The policy does handle this, because the helper joins on `story_members`. Nothing tests it. **Fix:** while `postgres`, run `delete from story_members where story_id = story and user_id = player;`. Then, as player, assert 0 jobs and 0 objects. This deletes fixture rows inside a transaction that rolls back, so it does not count as a project delete. | fix-now |
| R3 | Low | same test, end of the DO block | **Grants are not asserted, and a pass prints nothing.** Add these checks: `has_function_privilege('anon', 'public.can_read_export_job(uuid,uuid)', 'execute')` is false; the same check for `authenticated` is true. Then add a final `raise notice 'export_jobs_requester_only: pass';` so a passing run can be told apart from one that never ran. | fix-now (cheap) |
| R4 | Info | `supabase/migrations/20260823000004_export_jobs.sql:28-29` | **Older issue, not caused by this change.** `export_jobs_insert` still calls `is_story_member`. `20260813000001` revoked execute on that function from authenticated, and I found no grant restoring it. Per the note in `20260824000002`, a user-session insert would therefore error, which fails closed. The app is not affected, because `requestExport` inserts through the service role (`engine/export.ts:214`). Fixing it belongs in a separate migration, not this one. | owner-decision (whether to queue it) |
| R5 | Low | `apps/web/src/app/stories/[storyId]/turn-panel-drafts.ts:12` | **Stale comment.** The doc comment on `DraftState.texts` says the keys are "entity id, or 'none'". In the failed view they are now submission ids. The keys are opaque, so this is a comment fix only. | fix-now (comment) |
| R6 | Info | `turn-panel.tsx:497-500` with `:313-326` | **Small behaviour change.** Suppose the user clicks "Generate without them" and generation then fails. The write-view drafts are keyed by entity id, so they no longer match the failed-view keys (submission ids). The discarded text is not put back in the failed boxes and does not trigger the unsaved prompt. Before this change it reappeared. The new behaviour fits "without them" better, and the orphaned drafts are cleared on the next turn. Calling it out only because it changes what the user sees. | owner-decision (low; recommend keep) |

## Check-by-check

1. **The policies are correct.**
   - `export_jobs_select` (`:33-36`) allows only the requester, the story owner and GMs, and requires a membership row in every case. A removed member or an outsider gets nothing.
   - If the requester's account was deleted, `requested_by` is null, so `p_requested_by = auth.uid()` is never true and only the owner and GMs can see the row.
   - The storage policy (`:41-52`) matches the bucket id exactly and requires `j.storage_path = storage.objects.name` exactly. There is no prefix or folder parsing, and a null `storage_path` cannot match.
   - The policy is scoped to `story-exports`. The chapter_media, campaign_import_sources and entity_reference_images policies each filter on their own `bucket_id` and are untouched.
2. **The helper function is sound.**
   - It needs `security definer`: a plain read of `story_members` would go back through that table's own RLS.
   - `search_path` is pinned to `public, pg_temp`.
   - It reads `(select auth.uid())` itself. It never trusts a user id passed in, because `p_requested_by` comes from the row, not from the caller.
   - It is safe to call through RPC: it only returns a boolean about the caller's own access.
   - The execute grant to `authenticated` (`:31`) is required. Without it, the policy fails as authenticated; this is the lesson recorded in `20260824000002`. It follows the `is_story_member_for_universe` precedent.
   - The `service_role` grant is unneeded, because the service role bypasses RLS, but it does no harm.
3. **It is safe on an existing database.**
   - `create or replace function` plus `drop policy if exists` and `create policy` makes the migration safe to re-run.
   - No `ALTER TABLE` and no data rewrite.
   - The original migration is unedited.
   - `000031` sorts after `000030`.
4. **The app still works.** `requestExport` (`export.ts:210`), `listExportJobs` (`:294`) and `getExportDownloadUrl` (`:315`) all use the service-role client. They check access in code with `assertMember` plus the requester-or-owner/GM rule. Downloads use signed URLs, which do not go through RLS on `storage.objects`. The worker's status updates go through the service role, so the absence of an update policy is unchanged. No app path reads these tables as the user, so the new RLS cannot break the requester, owner, GM or worker flows.
5. **The SQL test** follows the house pattern: `begin`, then a DO block using `set_config('request.jwt.claim.sub', …, true)`, `set local role authenticated` and `reset role`, then `rollback`. Its fixture columns match the schema: `content_rating 'teen'`, format `markdown`, status `complete`, and there is no trigger on stories that would add a duplicate owner member. Its row assertions cover:
   - a player cannot see another member's job;
   - a player sees their own job;
   - the owner and a GM see every job;
   - an outsider sees nothing.

   The object case and the removed-member case are missing (R1, R2). It has not been run; that is the Manager's job after applying.
6. **The draft keys are correct.**
   - Failed-view forms are keyed by `submission.id` (`turn-panel.tsx:319`) and pass `fieldKey={submission.id}` (`:596`). The textarea id therefore becomes `content-<submissionId>` (`submission-form.tsx:40`), so two submissions with no character attached no longer share `content-none`.
   - Recording (`:375-383`), restoring (`:153-161`), the dirty check (`:329`) and the lookup of the live form in save (`:352`) all derive from the same key, so they agree.
   - The fallback save path sends `submissionId` from `form.saved.id` and `entityId` from `form.entityId` (`:355-356`), not from the decoded key, which is correct now that the key is not an entity id.
   - The live form's hidden inputs (`submission-form.tsx:45-46`) are unchanged.
   - Write-view keys are still the entity id or `'none'`, so the drafts logic approved earlier behaves the same there.
   - The new `disabled` prop only adds to `pending`.

## Checks run (from apps/web)

`npx vitest run "src/app/stories/[storyId]" src/lib/engine/export`: **PASS** (exit 0)
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  32 passed (32)
      Tests  242 passed (242)
   Start at  22:05:04
   Duration  2.45s (transform 4.03s, setup 0ms, import 11.60s, tests 458ms, environment 3ms)
```
(The author reported 31 files and 238 tests. Other jobs have since added tests to these folders.)

`npm run typecheck`: **FAIL** (exit 2). The single error is in a file outside this change:
```
> web@0.1.0 typecheck
> tsc --noEmit

src/lib/ai/agy-image-bridge.test.ts(145,33): error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
  Type 'undefined' is not assignable to type 'string'.
```
`src/lib/ai/agy-image-bridge.test.ts` is untracked and was last modified at 22:03:55 today, about a minute before this run. Another concurrent job is writing it, and none of the files under review are involved. `turn-panel.tsx` and `submission-form.tsx` produced no type errors. The Manager should route that error to whoever owns the agy-image-bridge job. Typecheck is still red until then.
