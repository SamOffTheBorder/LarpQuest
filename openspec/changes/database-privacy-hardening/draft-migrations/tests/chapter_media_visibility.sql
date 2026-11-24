-- DRAFT test (database-privacy-hardening, slice 5, task 5.2). Copy into
-- supabase/tests/ with the slice. Fails before 20261124000005 (the select
-- policies call the revoked is_story_member, so every read raises 42501) and
-- passes after. Real role switches; synthetic rows only; rolled back.
--
-- The column checks encode the Q4 recommendation (prompt and error text are
-- not readable through the session client by anyone, managers included; the
-- server reads them with the service role). If the owner answers Q4
-- differently, change the column checks with the migration.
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
  img_complete uuid := gen_random_uuid();
  vid_complete uuid := gen_random_uuid();
  actor uuid;
  n integer;
  t text;
begin
  foreach actor in array array[story_owner, gm, player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating)
  values (story, story_owner, 'Chapter media fixture', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player');
  insert into chapters (id, story_id, turn_number, turn_mode, prose, hidden_at) values
    (ch_visible, story, 1, 'fixture', 'Fixture prose one.', null),
    (ch_hidden, story, 2, 'fixture', 'Fixture prose two.', now());

  insert into chapter_images (id, chapter_id, story_id, prompt, status, error) values
    (img_complete, ch_visible, story, 'fixture prompt a', 'complete', null);
  insert into chapter_images (chapter_id, story_id, prompt, status, error) values
    (ch_visible, story, 'fixture prompt b', 'queued', null),
    (ch_visible, story, 'fixture prompt c', 'failed', 'fixture error'),
    (ch_hidden, story, 'fixture prompt d', 'complete', null);
  insert into chapter_videos (id, chapter_id, story_id, status) values
    (vid_complete, ch_visible, story, 'complete');
  insert into chapter_videos (chapter_id, story_id, status) values
    (ch_visible, story, 'running');

  select count(id) into n from chapter_images where story_id = story;
  if n <> 4 then raise exception 'fixture images not inserted, found %', n; end if;

  -- Player: only the complete image of the visible chapter, only the complete
  -- video.
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(id) into n from chapter_images where story_id = story;
  if n <> 1 then raise exception 'player should see 1 image row, saw %', n; end if;
  select count(id) into n from chapter_images where id = img_complete;
  if n <> 1 then raise exception 'player cannot see the complete visible image'; end if;
  select count(id) into n from chapter_images where chapter_id = ch_hidden;
  if n <> 0 then raise exception 'player sees an image of a hidden chapter'; end if;
  select count(id) into n from chapter_videos where story_id = story;
  if n <> 1 then raise exception 'player should see 1 video row, saw %', n; end if;
  select count(id) into n from chapter_videos where id = vid_complete;
  if n <> 1 then raise exception 'player cannot see the complete video'; end if;
  reset role;

  -- Player cannot select the excluded columns (column privilege: 42501).
  foreach t in array array[
    'select prompt from chapter_images where story_id = $1',
    'select error from chapter_images where story_id = $1',
    'select error from chapter_videos where story_id = $1'
  ] loop
    perform set_config('request.jwt.claim.sub', player::text, true);
    set local role authenticated;
    begin
      execute t using story;
      raise exception 'player column read should fail: %', t;
    exception when insufficient_privilege then
      null;
    end;
    reset role;
  end loop;

  -- GM and owner: every row of the story.
  foreach actor in array array[gm, story_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(id) into n from chapter_images where story_id = story;
    if n <> 4 then raise exception 'owner/gm should see 4 image rows, saw %', n; end if;
    select count(id) into n from chapter_videos where story_id = story;
    if n <> 2 then raise exception 'owner/gm should see 2 video rows, saw %', n; end if;
    reset role;
  end loop;

  -- The column rule applies to managers too (Q4).
  perform set_config('request.jwt.claim.sub', gm::text, true);
  set local role authenticated;
  begin
    perform prompt from chapter_images where story_id = story;
    raise exception 'gm prompt read should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- Non-member: nothing.
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  select count(id) into n from chapter_images where story_id = story;
  if n <> 0 then raise exception 'non-member sees % image rows', n; end if;
  select count(id) into n from chapter_videos where story_id = story;
  if n <> 0 then raise exception 'non-member sees % video rows', n; end if;
  reset role;

  -- Helper grants: authenticated yes, anon no.
  if not has_function_privilege('authenticated', 'public.can_read_chapter_media(uuid,uuid,text)', 'execute') then
    raise exception 'authenticated cannot execute can_read_chapter_media';
  end if;
  if has_function_privilege('anon', 'public.can_read_chapter_media(uuid,uuid,text)', 'execute') then
    raise exception 'anon can execute can_read_chapter_media';
  end if;

  raise notice 'chapter_media_visibility: pass';
end
$$;
rollback;
