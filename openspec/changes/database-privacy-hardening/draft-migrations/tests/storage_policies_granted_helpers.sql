-- DRAFT test (database-privacy-hardening, slice 1, task 1.2). Copy into
-- supabase/tests/ with the slice. Fails before 20261124000001 (every
-- storage.objects read raises 42501 through a revoked helper) and passes after.
-- Real role switches, so RLS is exercised; synthetic text only; rolled back.
--
-- If the local storage schema has a trigger that refuses direct DELETE on
-- storage.objects, the delete check below still holds: the error is caught and
-- the object is confirmed present afterwards.
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  ch_visible uuid := gen_random_uuid();
  ch_hidden uuid := gen_random_uuid();
  img_prefix text;
  vid_prefix text;
  actor uuid;
  n integer;
begin
  foreach actor in array array[story_owner, gm, player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating)
  values (story, story_owner, 'Storage policy fixture', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player');

  insert into chapters (id, story_id, turn_number, turn_mode, prose, hidden_at) values
    (ch_visible, story, 1, 'fixture', 'Fixture prose one.', null),
    (ch_hidden, story, 2, 'fixture', 'Fixture prose two.', now());

  img_prefix := story::text || '/';
  vid_prefix := story::text || '/';

  -- Rows whose storage_path matches an object below.
  insert into chapter_images (chapter_id, story_id, storage_path, status) values
    (ch_visible, story, img_prefix || 'complete-visible.png', 'complete'),
    (ch_visible, story, img_prefix || 'queued-visible.png', 'queued'),
    (ch_hidden, story, img_prefix || 'complete-hidden.png', 'complete');
  insert into chapter_videos (chapter_id, story_id, storage_path, status) values
    (ch_visible, story, vid_prefix || 'complete-visible.mp4', 'complete'),
    (ch_visible, story, vid_prefix || 'running-visible.mp4', 'running');

  insert into storage.buckets (id, name) values
    ('chapter-images', 'chapter-images'),
    ('chapter-videos', 'chapter-videos'),
    ('story-import-assets', 'story-import-assets'),
    ('entity-reference-images', 'entity-reference-images')
  on conflict (id) do nothing;

  insert into storage.objects (bucket_id, name) values
    ('chapter-images', img_prefix || 'complete-visible.png'),
    ('chapter-images', img_prefix || 'queued-visible.png'),
    ('chapter-images', img_prefix || 'complete-hidden.png'),
    ('chapter-images', img_prefix || 'orphan.png'),
    ('chapter-videos', vid_prefix || 'complete-visible.mp4'),
    ('chapter-videos', vid_prefix || 'running-visible.mp4'),
    ('story-import-assets', story::text || '/source.png'),
    ('entity-reference-images', story::text || '/ref.png'),
    ('entity-reference-images', 'not-a-uuid/' || story::text || '.png');

  -- Sanity as postgres: every fixture object exists.
  select count(id) into n from storage.objects
   where name like story::text || '/%' or name = 'not-a-uuid/' || story::text || '.png';
  if n <> 9 then raise exception 'fixture objects not inserted, found %', n; end if;

  -- Pure helper, checked as postgres.
  if public.storage_object_story_id(story::text || '/ref.png') is distinct from story then
    raise exception 'storage_object_story_id did not return the story id';
  end if;
  if public.storage_object_story_id('not-a-uuid/x.png') is not null then
    raise exception 'storage_object_story_id should return null for a non-uuid folder';
  end if;

  -- Player: one chapter image (complete, visible chapter), one video
  -- (complete), no import asset, the reference image, and no error on the
  -- non-uuid object name.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(id) into n from storage.objects
   where bucket_id = 'chapter-images' and name like img_prefix || '%';
  if n <> 1 then raise exception 'player should read 1 chapter image object, read %', n; end if;
  select count(id) into n from storage.objects
   where bucket_id = 'chapter-images' and name = img_prefix || 'complete-visible.png';
  if n <> 1 then raise exception 'player cannot read the complete visible image'; end if;
  select count(id) into n from storage.objects
   where bucket_id = 'chapter-videos' and name like vid_prefix || '%';
  if n <> 1 then raise exception 'player should read 1 chapter video object, read %', n; end if;
  select count(id) into n from storage.objects
   where bucket_id = 'story-import-assets' and name like story::text || '/%';
  if n <> 0 then raise exception 'player reads % import asset objects', n; end if;
  select count(id) into n from storage.objects
   where bucket_id = 'entity-reference-images' and name like story::text || '/%';
  if n <> 1 then raise exception 'player should read the reference image, read %', n; end if;
  select count(id) into n from storage.objects
   where bucket_id = 'entity-reference-images' and name = 'not-a-uuid/' || story::text || '.png';
  if n <> 0 then raise exception 'player reads the non-uuid reference object'; end if;
  reset role;

  -- Player cannot upload a reference image (RLS refuses: 42501).
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  begin
    insert into storage.objects (bucket_id, name)
    values ('entity-reference-images', story::text || '/player-upload.png');
    raise exception 'player reference image insert should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- Player cannot delete a reference image: zero rows or a refusal.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  begin
    delete from storage.objects
     where bucket_id = 'entity-reference-images' and name = story::text || '/ref.png';
  exception when insufficient_privilege then
    null;
  end;
  reset role;
  select count(id) into n from storage.objects
   where bucket_id = 'entity-reference-images' and name = story::text || '/ref.png';
  if n <> 1 then raise exception 'player deleted the reference image object'; end if;

  -- GM and owner: three matched chapter images (not the orphan), both videos,
  -- the import asset and the reference image.
  foreach actor in array array[gm, story_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(id) into n from storage.objects
     where bucket_id = 'chapter-images' and name like img_prefix || '%';
    if n <> 3 then raise exception 'owner/gm should read 3 chapter image objects, read %', n; end if;
    select count(id) into n from storage.objects
     where bucket_id = 'chapter-images' and name = img_prefix || 'orphan.png';
    if n <> 0 then raise exception 'owner/gm reads the orphan image object'; end if;
    select count(id) into n from storage.objects
     where bucket_id = 'chapter-videos' and name like vid_prefix || '%';
    if n <> 2 then raise exception 'owner/gm should read 2 video objects, read %', n; end if;
    select count(id) into n from storage.objects
     where bucket_id = 'story-import-assets' and name like story::text || '/%';
    if n <> 1 then raise exception 'owner/gm should read the import asset, read %', n; end if;
    select count(id) into n from storage.objects
     where bucket_id = 'entity-reference-images' and name like story::text || '/%';
    if n <> 1 then raise exception 'owner/gm should read the reference image, read %', n; end if;
    reset role;
  end loop;

  -- Non-member: nothing in any of the four buckets.
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  select count(id) into n from storage.objects
   where bucket_id in ('chapter-images', 'chapter-videos', 'story-import-assets', 'entity-reference-images')
     and (name like story::text || '/%' or name = 'not-a-uuid/' || story::text || '.png');
  if n <> 0 then raise exception 'non-member reads % fixture objects', n; end if;
  reset role;

  -- Helper execute grants: authenticated yes, anon no.
  if not has_function_privilege('authenticated', 'public.can_read_story(uuid)', 'execute') then
    raise exception 'authenticated cannot execute can_read_story';
  end if;
  if has_function_privilege('anon', 'public.can_read_story(uuid)', 'execute') then
    raise exception 'anon can execute can_read_story';
  end if;
  if not has_function_privilege('authenticated', 'public.storage_object_story_id(text)', 'execute') then
    raise exception 'authenticated cannot execute storage_object_story_id';
  end if;
  if has_function_privilege('anon', 'public.storage_object_story_id(text)', 'execute') then
    raise exception 'anon can execute storage_object_story_id';
  end if;
  if not has_function_privilege('authenticated', 'public.can_read_chapter_media_object(text,text)', 'execute') then
    raise exception 'authenticated cannot execute can_read_chapter_media_object';
  end if;
  if has_function_privilege('anon', 'public.can_read_chapter_media_object(text,text)', 'execute') then
    raise exception 'anon can execute can_read_chapter_media_object';
  end if;

  -- The revoked helpers stay revoked.
  if to_regprocedure('public.is_story_member(uuid)') is not null
     and has_function_privilege('authenticated', 'public.is_story_member(uuid)', 'execute') then
    raise exception 'is_story_member was re-granted to authenticated';
  end if;
  if to_regprocedure('public.is_story_owner(uuid)') is not null
     and has_function_privilege('authenticated', 'public.is_story_owner(uuid)', 'execute') then
    raise exception 'is_story_owner was re-granted to authenticated';
  end if;
  if to_regprocedure('public.is_story_role(uuid,text[])') is not null
     and has_function_privilege('authenticated', 'public.is_story_role(uuid,text[])', 'execute') then
    raise exception 'is_story_role was re-granted to authenticated';
  end if;

  raise notice 'storage_policies_granted_helpers: pass';
end
$$;
rollback;
