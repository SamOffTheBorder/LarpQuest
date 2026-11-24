-- Run only after the Manager applies 20261123000031. Real role changes test RLS,
-- not a service role that bypasses it. Leaves no rows (rolled back).
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  other_player uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  gm_job uuid := gen_random_uuid();
  player_job uuid := gen_random_uuid();
  actor uuid;
  n integer;
begin
  foreach actor in array array[story_owner, gm, player, other_player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating)
  values (story, story_owner, 'Export policy fixture', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'),
    (story, player, 'player'), (story, other_player, 'player');
  insert into export_jobs (id, story_id, requested_by, format, status, storage_path) values
    (gm_job, story, gm, 'markdown', 'complete', story::text || '/' || gm_job::text || '.md'),
    (player_job, story, player, 'markdown', 'complete', story::text || '/' || player_job::text || '.md');

  -- Real object rows, inserted as postgres before any role switch, so the
  -- download checks below can actually fail. If this local stack refuses a direct
  -- insert into storage.objects, the test errors here rather than passing empty.
  insert into storage.buckets (id, name) values ('story-exports', 'story-exports')
  on conflict (id) do nothing;
  insert into storage.objects (bucket_id, name) values
    ('story-exports', story::text || '/' || gm_job::text || '.md'),
    ('story-exports', story::text || '/' || player_job::text || '.md');

  -- Sanity: as postgres both objects exist (guards against an empty check).
  select count(*) into n from storage.objects
   where bucket_id = 'story-exports' and name like story::text || '/%';
  if n <> 2 then raise exception 'fixture objects not inserted, found %', n; end if;

  -- Another player cannot select either job, nor download either file.
  perform set_config('request.jwt.claim.sub', other_player::text, true);
  set local role authenticated;
  select count(*) into n from export_jobs where story_id = story;
  if n <> 0 then raise exception 'player sees % jobs requested by others', n; end if;
  select count(*) into n from storage.objects where bucket_id = 'story-exports' and name like story::text || '/%';
  if n <> 0 then raise exception 'other player can read % export objects', n; end if;
  reset role;

  -- A player can select their own job and file, not the GM's.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(*) into n from export_jobs where story_id = story;
  if n <> 1 then raise exception 'player should see exactly their own job, saw %', n; end if;
  select count(*) into n from export_jobs where id = player_job;
  if n <> 1 then raise exception 'player cannot see own job'; end if;
  select count(*) into n from export_jobs where id = gm_job;
  if n <> 0 then raise exception 'player sees the GM job'; end if;
  select count(*) into n from storage.objects where bucket_id = 'story-exports' and name = story::text || '/' || player_job::text || '.md';
  if n <> 1 then raise exception 'player cannot read own export object'; end if;
  select count(*) into n from storage.objects where bucket_id = 'story-exports' and name = story::text || '/' || gm_job::text || '.md';
  if n <> 0 then raise exception 'player can read the GM export object'; end if;
  reset role;

  -- A GM (and the owner) can select every job and file in the story.
  foreach actor in array array[gm, story_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from export_jobs where story_id = story;
    if n <> 2 then raise exception 'owner/gm should see both jobs, saw %', n; end if;
    select count(*) into n from storage.objects where bucket_id = 'story-exports' and name like story::text || '/%';
    if n <> 2 then raise exception 'owner/gm should read both objects, saw %', n; end if;
    reset role;
  end loop;

  -- A non-member selects no job and no file.
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  select count(*) into n from export_jobs where story_id = story;
  if n <> 0 then raise exception 'non-member sees % jobs', n; end if;
  select count(*) into n from storage.objects where bucket_id = 'story-exports' and name like story::text || '/%';
  if n <> 0 then raise exception 'non-member can read % export objects', n; end if;
  reset role;

  -- A requester removed from the story loses the job row and the file
  -- (fixture rows only; the transaction rolls back).
  delete from story_members where story_id = story and user_id = player;
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(*) into n from export_jobs where story_id = story;
  if n <> 0 then raise exception 'removed member still sees % jobs', n; end if;
  select count(*) into n from storage.objects where bucket_id = 'story-exports' and name like story::text || '/%';
  if n <> 0 then raise exception 'removed member can still read % export objects', n; end if;
  reset role;

  -- Helper execute grants: authenticated yes, anon no.
  if not has_function_privilege('authenticated', 'public.can_read_export_job(uuid,uuid)', 'execute') then
    raise exception 'authenticated cannot execute can_read_export_job';
  end if;
  if has_function_privilege('anon', 'public.can_read_export_job(uuid,uuid)', 'execute') then
    raise exception 'anon can execute can_read_export_job';
  end if;

  raise notice 'export_jobs_requester_only: pass';
end
$$;
rollback;
