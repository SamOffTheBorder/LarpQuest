# Done: export_jobs policy migration (finding 1) and failed-view draft keys (finding 6)

## Finding 1
Migration (written, NOT applied, no db/supabase command run):
`C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest\supabase\migrations\20261123000031_export_jobs_requester_only.sql`

Test (written, NOT run): `supabase/tests/export_jobs_requester_only.sql`

What it does:
- New helper `can_read_export_job(story_id, requested_by)`: security definer, `search_path = public, pg_temp`, true when the caller is a story member and either is owner/gm or is the requester. Execute granted to authenticated and service_role only.
- `export_jobs_select` (dropped and recreated, `to authenticated`): a row is readable by its requester (if still a member) or any owner/GM of the story. Players no longer see other members' jobs.
- `story_exports_bucket_select` on storage.objects (dropped and recreated): an object in `story-exports` is readable only if an `export_jobs` row has `storage_path = objects.name` (path is `<story_id>/<job_id>.<ext>`, engine/export.ts line 253) and that row passes the same helper.
- Insert/update/delete: unchanged. Insert already forces `requested_by = auth.uid()`; there is no update/delete policy, so no member can alter another's job. Nothing to tighten.
- Old migration not edited.

Apply and test (Manager runs from the repo root; `supabase migration up` also applies the unapplied `20261123000024_dice_turn_plans.sql` and `20261123000030_voice_cast.sql`):
```
npx supabase migration up --local
docker exec -i supabase_db_storyforge psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/tests/export_jobs_requester_only.sql
docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/rls_coverage.sql
```
(no `db reset`.) The test raises an exception on failure and ends in `rollback`.

## Finding 6
- `turn-panel.tsx`: failed-view forms are keyed by `submission.id`; form objects now carry `entityId`, used by the fallback save path instead of decoding the key (`form.entityId ?? ''`).
- `submission-form.tsx`: new optional `fieldKey` prop; textarea id is `content-${fieldKey ?? entityId ?? 'none'}`. The failed view passes `fieldKey={submission.id}`. Write view unchanged (keys are entity id / 'none'). `turn-panel-drafts.ts` needed no change (keys are opaque strings); no test added since the fix is in component wiring.

## Checks (from apps/web)
`npx vitest run "src/app/stories/[storyId]" src/lib/engine/export`:
```
 Test Files  31 passed (31)
      Tests  238 passed (238)
```
`npm run typecheck`: `tsc --noEmit` completed with no output (clean).

## Unsure
- SQL migration and test are unexecuted; the test inserts into `stories (id, owner_id, title, content_rating)` copying the neighbour test's columns, and assumes `request.jwt.claim.sub` drives `auth.uid()` as in that test. Storage policy is not exercised by the test with real `storage.objects` rows beyond a zero-row check.
- Treat the other (owner) of the story as able to read all jobs, matching "owner or GM".
