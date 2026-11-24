-- DRAFT test (database-privacy-hardening, slice 9, task 9.2). Copy into
-- supabase/tests/ with the slice. Fails before 20261124000009 (the tables and
-- backfill_manager_store do not exist) and passes after. Real role switches;
-- synthetic prose only; rolled back.
--
-- backfill_manager_store() scans the whole database, not just this fixture, so
-- its return values are checked with >= and the fixture rows are checked
-- directly. Run it against a local database only.
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  ch1 uuid := gen_random_uuid();
  ch_long uuid := gen_random_uuid();
  actor uuid;
  n integer;
  r record;
begin
  foreach actor in array array[story_owner, gm, player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating, turn_config)
  values (story, story_owner, 'Manager store fixture', 'teen',
          '{"arc_plan": {"beats": ["fixture beat one", "fixture beat two"]}}'::jsonb);
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player');

  -- Paragraphs: note (top), text, note (before "Second scene"), heading,
  -- text, note (end).
  insert into chapters (id, story_id, turn_number, turn_mode, prose) values
    (ch1, story, 1, 'fixture',
        E'**GM note:** Fixture opening note.\n\n'
     || E'The fixture caravan reached the gate.\n\n'
     || E'**GM Note (pacing):** Fixture pacing note.\n\n'
     || E'## Second scene\n\n'
     || E'The fixture gate opened.\n\n'
     || E'**GM note:** Fixture closing note.'),
    (ch_long, story, 2, 'fixture',
        E'Fixture text.\n\n**GM note:** ' || repeat('x', 20001));

  -- Run the backfill as postgres (stands in for the service role).
  select * into r from public.backfill_manager_store();
  if r.arc_rows < 1 then raise exception 'backfill reported % arc rows', r.arc_rows; end if;
  if r.note_rows < 3 then raise exception 'backfill reported % note rows', r.note_rows; end if;
  if r.skipped_long_notes < 1 then raise exception 'backfill did not count the long note'; end if;

  -- Fixture rows.
  select count(*) into n from story_arc_direction
   where story_id = story
     and arc_plan = '{"beats": ["fixture beat one", "fixture beat two"]}'::jsonb
     and arc_plan_draft is null;
  if n <> 1 then raise exception 'arc direction row missing or wrong'; end if;

  select count(*) into n from chapter_gm_notes where chapter_id = ch1;
  if n <> 3 then raise exception 'expected 3 notes for the fixture chapter, found %', n; end if;
  select count(*) into n from chapter_gm_notes
   where chapter_id = ch1 and ordinal = 0 and anchor = '{"kind": "top"}'::jsonb
     and body = '**GM note:** Fixture opening note.' and source = 'backfill';
  if n <> 1 then raise exception 'note 0 should be anchored top with its lead-in kept'; end if;
  select count(*) into n from chapter_gm_notes
   where chapter_id = ch1 and ordinal = 1
     and anchor = '{"kind": "before-heading", "heading": "Second scene"}'::jsonb
     and body = '**GM Note (pacing):** Fixture pacing note.';
  if n <> 1 then raise exception 'note 1 should be anchored before the Second scene heading'; end if;
  select count(*) into n from chapter_gm_notes
   where chapter_id = ch1 and ordinal = 2 and anchor = '{"kind": "end"}'::jsonb;
  if n <> 1 then raise exception 'note 2 should be anchored at the end'; end if;

  select count(*) into n from chapter_gm_notes where chapter_id = ch_long;
  if n <> 0 then raise exception 'an over-long note was stored instead of skipped'; end if;

  -- The backfill copies; it does not touch the source columns.
  select count(id) into n from chapters where id = ch1 and prose like '%Fixture opening note.%';
  if n <> 1 then raise exception 'backfill modified chapters.prose'; end if;
  select count(id) into n from stories where id = story and turn_config ? 'arc_plan';
  if n <> 1 then raise exception 'backfill modified stories.turn_config'; end if;

  -- Re-runnable: a second run inserts nothing.
  select * into r from public.backfill_manager_store();
  if r.arc_rows <> 0 or r.note_rows <> 0 then
    raise exception 'second backfill run inserted % arc rows and % note rows', r.arc_rows, r.note_rows;
  end if;
  select count(*) into n from chapter_gm_notes where chapter_id = ch1;
  if n <> 3 then raise exception 'second backfill run changed the fixture notes'; end if;

  -- GM and owner read both tables.
  foreach actor in array array[gm, story_owner] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from chapter_gm_notes where story_id = story;
    if n <> 3 then raise exception 'owner/gm should read 3 notes, read %', n; end if;
    select count(*) into n from story_arc_direction where story_id = story;
    if n <> 1 then raise exception 'owner/gm should read the arc direction row, read %', n; end if;
    reset role;
  end loop;

  -- Player and non-member read nothing, without an error.
  foreach actor in array array[player, outsider] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from chapter_gm_notes where story_id = story;
    if n <> 0 then raise exception 'player/non-member reads % notes', n; end if;
    select count(*) into n from story_arc_direction where story_id = story;
    if n <> 0 then raise exception 'player/non-member reads the arc direction row'; end if;
    reset role;
  end loop;

  -- Browser writes are refused, managers included.
  perform set_config('request.jwt.claim.sub', gm::text, true);
  set local role authenticated;
  begin
    insert into chapter_gm_notes (chapter_id, story_id, ordinal, body, source)
    values (ch1, story, 9, '**GM note:** Fixture browser note.', 'gm');
    raise exception 'gm chapter_gm_notes insert should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  begin
    update story_arc_direction set arc_plan = '{}'::jsonb where story_id = story;
    raise exception 'player story_arc_direction update should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub', player::text, true);
  set local role authenticated;
  begin
    insert into story_arc_direction (story_id, arc_plan) values (story, '{}'::jsonb);
    raise exception 'player story_arc_direction insert should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- The backfill is service-role only.
  if has_function_privilege('authenticated', 'public.backfill_manager_store()', 'execute') then
    raise exception 'authenticated can execute backfill_manager_store';
  end if;
  if has_function_privilege('anon', 'public.backfill_manager_store()', 'execute') then
    raise exception 'anon can execute backfill_manager_store';
  end if;
  if not has_function_privilege('service_role', 'public.backfill_manager_store()', 'execute') then
    raise exception 'service_role cannot execute backfill_manager_store';
  end if;
  perform set_config('request.jwt.claim.sub', story_owner::text, true);
  set local role authenticated;
  begin
    perform * from public.backfill_manager_store();
    raise exception 'owner backfill call should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- Table privileges.
  if has_table_privilege('anon', 'public.chapter_gm_notes', 'select')
     or has_table_privilege('anon', 'public.story_arc_direction', 'select') then
    raise exception 'anon has select on a manager store table';
  end if;

  raise notice 'manager_store: pass';
end
$$;
rollback;
