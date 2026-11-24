# Done: export_jobs policy test fix (R1, R2, R3, R5)

Builder: Claude Sonnet. Not reviewed yet (needs a different agent).

## Changed
- `supabase/tests/export_jobs_requester_only.sql` (DO block, lines ~29-120):
  - R1: as postgres, inserts the `story-exports` bucket (`on conflict do nothing`) and two real `storage.objects` rows (`<story>/<gm_job>.md`, `<story>/<player_job>.md`), then asserts both exist so the check cannot pass empty.
  - R1 checks: other player sees 0 jobs and 0 objects; player sees own job and own object, not the GM's; GM and owner see 2 jobs and 2 objects; outsider sees 0 jobs and 0 objects.
  - R2: `delete from story_members` for the player, then as player asserts 0 jobs and 0 objects.
  - R3: `has_function_privilege` checks on `public.can_read_export_job(uuid,uuid)` (authenticated true, anon false), then `raise notice 'export_jobs_requester_only: pass'`.
  - Still `begin ... rollback`, self-contained.
- `apps/web/src/app/stories/[storyId]/turn-panel-drafts.ts:11-14` (R5): comment now says keys are opaque; entity id or 'none' in write view, submission id in failed view. No code change.

## Checks (from apps/web)
`npx vitest run "src/app/stories/[storyId]/turn-panel"`: 2 files passed, 7 tests passed.
`npm run typecheck`: `tsc --noEmit`, no errors printed (the earlier agy-image-bridge error is gone).

## Not run
The SQL test was not run (no database commands allowed; migration unapplied).

## Open questions
- The direct insert into `storage.objects` (and the bucket insert) may be refused or constrained by the local storage schema (extra required columns, triggers). If so the test errors loudly; adjust columns then.
- Migration looked fine; I did not edit it.
- The test uses `delete from story_members` on fixture rows only, inside the rolled-back transaction.
