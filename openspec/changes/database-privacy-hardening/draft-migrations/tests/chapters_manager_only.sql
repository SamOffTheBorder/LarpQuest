-- DRAFT test (database-privacy-hardening, slice 6, task 6.2). Copy into
-- supabase/tests/ with the slice. Fails before 20261124000006 (chapters_select
-- calls the revoked is_story_member, so the manager read raises 42501) and
-- passes after. Real role switches; synthetic prose only; rolled back.
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  ch_visible uuid := gen_random_uuid();
  actor uuid;
  n integer;
begin
  foreach actor in array array[story_owner, gm, player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating)
  values (story, story_owner, 'Chapters fixture', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player');

  -- Visible, hidden, archived and rolled-back chapters.
  insert into chapters (id, story_id, turn_number, turn_mode, prose) values
    (ch_visible, story, 1, 'fixture', 'Fixture prose one.');
  insert into chapters (story_id, turn_number, turn_mode, prose, hidden_at, archived_at, rolled_back_at) values
    (story, 2, 'fixture', 'Fixture prose two.', now(), null, null),
    (story, 3, 'fixture', 'Fixture prose three.', null, now(), null),
    (story, 4, 'fixture', 'Fixture prose four.', null, null, now());

  select count(id) into n from chapters where story_id = story;
  if n <> 4 then raise exception 'fixture chapters not inserted, found %', n; end if;

  -- Player: zero raw rows, and no error (players read chapters through
  -- server code that applies the visibility rules).
  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  select count(id) into n from chapters where story_id = story;
  if n <> 0 then raise exception 'player reads % raw chapter rows', n; end if;
  reset role;

  -- GM and owner: all four raw rows.
  foreach actor in array array[gm, story_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(id) into n from chapters where story_id = story;
    if n <> 4 then raise exception 'owner/gm should read 4 chapter rows, read %', n; end if;
    reset role;
  end loop;

  -- Non-member: nothing.
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  set local role authenticated;
  select count(id) into n from chapters where story_id = story;
  if n <> 0 then raise exception 'non-member reads % chapter rows', n; end if;
  reset role;

  -- Browser writes are refused, managers included.
  perform set_config('request.jwt.claim.sub', gm::text, true);
  set local role authenticated;
  begin
    insert into chapters (story_id, turn_number, turn_mode, prose)
    values (story, 5, 'fixture', 'Fixture prose five.');
    raise exception 'gm chapter insert should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub', gm::text, true);
  set local role authenticated;
  begin
    update chapters set summary = 'fixture summary' where id = ch_visible;
    raise exception 'gm chapter update should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub', story_owner::text, true);
  set local role authenticated;
  begin
    delete from chapters where id = ch_visible;
    raise exception 'owner chapter delete should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  select count(id) into n from chapters where story_id = story and summary is null;
  if n <> 4 then raise exception 'a browser write changed chapter rows'; end if;

  -- Table privileges.
  if has_table_privilege('anon', 'public.chapters', 'select') then
    raise exception 'anon has select on chapters';
  end if;
  if not has_table_privilege('authenticated', 'public.chapters', 'select') then
    raise exception 'authenticated lost select on chapters';
  end if;
  if has_table_privilege('authenticated', 'public.chapters', 'insert')
     or has_table_privilege('authenticated', 'public.chapters', 'update')
     or has_table_privilege('authenticated', 'public.chapters', 'delete') then
    raise exception 'authenticated still has a write privilege on chapters';
  end if;

  raise notice 'chapters_manager_only: pass';
end
$$;
rollback;
