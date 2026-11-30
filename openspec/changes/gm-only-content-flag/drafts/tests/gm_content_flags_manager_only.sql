-- DRAFT test (gm-only-content-flag, slice 2, task 2.2). Copy into
-- supabase/tests/ with the migration. Fails before the migration (the tables
-- and RPCs do not exist) and passes after. Real role switches; synthetic
-- prose only; rolled back. Run against a local database only.
begin;
do $$
declare
  story_owner uuid := gen_random_uuid();
  gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid();
  other_story uuid := gen_random_uuid();
  ch1 uuid := gen_random_uuid();
  ch2 uuid := gen_random_uuid();
  actor uuid;
  flag uuid;
  n integer;
  ok boolean;
  hash_a text := repeat('a', 64);
  hash_b text := repeat('b', 64);
  key_1 text := repeat('1', 64);
  key_2 text := repeat('2', 64);
  findings jsonb;
begin
  foreach actor in array array[story_owner, gm, player, outsider] loop
    insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@private-test.invalid', '', now(), 'authenticated', 'authenticated');
  end loop;
  insert into stories (id, owner_id, title, content_rating) values
    (story, story_owner, 'GM content flag fixture', 'teen'),
    (other_story, outsider, 'Other fixture', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, story_owner, 'owner'), (story, gm, 'gm'), (story, player, 'player'),
    (other_story, outsider, 'owner');
  insert into chapters (id, story_id, turn_number, turn_mode, prose) values
    (ch1, story, 1, 'fixture', 'The fixture lantern guild met at dusk.'),
    (ch2, story, 2, 'fixture', 'The fixture lantern guild met again.');

  findings := jsonb_build_array(
    jsonb_build_object('source_kind', 'universe_private_canon', 'source_ref', 'canon_documents:fixture#0',
      'span_start', 4, 'span_end', 25, 'score', 3, 'tier', 'phrase',
      'matched_terms', jsonb_build_array('lantern', 'guild'), 'suppression_key', key_1),
    jsonb_build_object('source_kind', 'gm_rule', 'source_ref', 'fixture.rule',
      'span_start', 0, 'span_end', 3, 'score', 2, 'tier', 'anchor',
      'matched_terms', jsonb_build_array('fixture'), 'suppression_key', key_2));

  -- Service role path (postgres stands in for it).
  n := public.record_gm_content_check(ch1, story, hash_a, hash_a, 1, 'terms', findings);
  if n <> 2 then raise exception 'expected 2 findings inserted, got %', n; end if;
  select count(*) into n from chapter_gm_content_checks where chapter_id = ch1;
  if n <> 1 then raise exception 'check row missing'; end if;

  -- Re-check supersedes previous open findings.
  n := public.record_gm_content_check(ch1, story, hash_a, hash_b, 1, 'terms', findings);
  select count(*) into n from chapter_gm_content_flags where chapter_id = ch1 and status = 'superseded';
  if n <> 2 then raise exception 'expected 2 superseded flags after re-check, found %', n; end if;
  select count(*) into n from chapter_gm_content_flags where chapter_id = ch1 and status = 'open';
  if n <> 2 then raise exception 'expected 2 open flags after re-check, found %', n; end if;

  -- A player cannot dismiss, even through the service-role RPC.
  select id into flag from chapter_gm_content_flags
   where chapter_id = ch1 and status = 'open' and suppression_key = key_1;
  begin
    perform public.set_gm_content_flag_status(flag, player, 'dismiss', 'story');
    raise exception 'player dismiss should fail';
  exception when insufficient_privilege then
    null;
  end;

  -- A GM dismisses for the whole story; the key is suppressed on chapter 2.
  ok := public.set_gm_content_flag_status(flag, gm, 'dismiss', 'story');
  if not ok then raise exception 'gm dismiss did not change the row'; end if;
  n := public.record_gm_content_check(ch2, story, hash_b, hash_b, 1, 'terms', findings);
  if n <> 1 then raise exception 'story-scoped dismissal should suppress 1 of 2 findings, inserted %', n; end if;
  select count(*) into n from chapter_gm_content_flags
   where chapter_id = ch2 and suppression_key = key_1;
  if n <> 0 then raise exception 'suppressed finding was written'; end if;

  -- Restore lifts the suppression.
  ok := public.set_gm_content_flag_status(flag, story_owner, 'restore');
  if not ok then raise exception 'owner restore did not change the row'; end if;

  -- The check wrote nothing to chapters.
  select count(*) into n from chapters
   where id in (ch1, ch2) and validation_report is not null and validation_report::text like '%gm_content%';
  if n <> 0 then raise exception 'check wrote to chapters.validation_report'; end if;

  -- Owner and GM read both tables.
  foreach actor in array array[story_owner, gm] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from chapter_gm_content_flags where story_id = story;
    if n < 1 then raise exception 'owner/gm read no flags'; end if;
    select count(*) into n from chapter_gm_content_checks where story_id = story;
    if n <> 2 then raise exception 'owner/gm should read 2 check rows, read %', n; end if;
    reset role;
  end loop;

  -- Player in the same story and a member of another story read nothing.
  foreach actor in array array[player, outsider] loop
    perform set_config('request.jwt.claim.sub', actor::text, true);
    set local role authenticated;
    select count(*) into n from chapter_gm_content_flags where story_id = story;
    if n <> 0 then raise exception 'player/non-member reads % flags', n; end if;
    select count(*) into n from chapter_gm_content_checks where story_id = story;
    if n <> 0 then raise exception 'player/non-member reads % check rows', n; end if;
    reset role;
  end loop;

  -- Browser writes are refused, managers included.
  perform set_config('request.jwt.claim.sub', gm::text, true);
  set local role authenticated;
  begin
    update chapter_gm_content_flags set status = 'dismissed' where story_id = story;
    raise exception 'gm direct update should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub', story_owner::text, true);
  set local role authenticated;
  begin
    perform public.record_gm_content_check(ch1, story, hash_a, hash_a, 1, 'terms', '[]'::jsonb);
    raise exception 'owner RPC call should fail';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- Privileges.
  if has_table_privilege('anon', 'public.chapter_gm_content_flags', 'select')
     or has_table_privilege('anon', 'public.chapter_gm_content_checks', 'select') then
    raise exception 'anon has select on a gm content table';
  end if;
  if has_function_privilege('authenticated',
       'public.record_gm_content_check(uuid, uuid, text, text, integer, text, jsonb)', 'execute')
     or has_function_privilege('authenticated',
       'public.set_gm_content_flag_status(uuid, uuid, text, text)', 'execute') then
    raise exception 'authenticated can execute a gm content RPC';
  end if;

  -- Never in realtime.
  select count(*) into n from pg_publication_tables
   where pubname = 'supabase_realtime'
     and schemaname = 'public'
     and tablename in ('chapter_gm_content_flags', 'chapter_gm_content_checks');
  if n <> 0 then raise exception 'a gm content table is in supabase_realtime'; end if;

  raise notice 'gm_content_flags_manager_only: pass';
end
$$;
rollback;
