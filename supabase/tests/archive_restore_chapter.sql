-- archive_chapter / restore_chapter (see migration 20260905000003_chapter_lifecycle.sql).
--
-- Archive sets the flags and touches nothing else — prose, turn_number, entity
-- history, and entity data all unchanged. Restore clears the flags. Archiving
-- an already-archived chapter and restoring a live one both raise. A chapter
-- can still be rolled back after being archived.
--
-- Transactional — safe against a live database, leaves no trace.
--   docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/archive_restore_chapter.sql

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_story uuid;
  test_entity uuid;
  ch uuid;
  trailing_ch uuid;
  before_prose text;
  before_turn int;
  before_history int;
  before_data jsonb;
  after_prose text;
  after_turn int;
  after_history int;
  after_data jsonb;
  arch_at timestamptz;
  arch_by uuid;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values (test_owner, test_owner::text || '@archive-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating, current_turn)
  values (gen_random_uuid(), test_owner, 'Archive Test Story', 'teen', 1)
  returning id into test_story;

  insert into story_members (story_id, user_id, role) values (test_story, test_owner, 'owner');

  insert into entities (id, story_id, type, name, data)
  values (gen_random_uuid(), test_story, 'character', 'Test Character', '{"location": "harbor"}'::jsonb)
  returning id into test_entity;

  insert into chapters (id, story_id, turn_number, turn_mode, prose)
  values (gen_random_uuid(), test_story, 1, 'freeform', 'Chapter prose here.')
  returning id into ch;

  insert into entity_history (entity_id, story_id, chapter_id, diff, is_reversal)
  values (test_entity, test_story, ch,
    jsonb_build_object('entity_id', test_entity, 'field', 'location', 'from', 'harbor', 'to', 'citadel', 'evidence', 'test'),
    false);
  update entities set data = jsonb_build_object('location', 'citadel') where id = test_entity;

  select prose, turn_number,
         (select count(*) from entity_history where chapter_id = ch),
         (select data from entities where id = test_entity)
  into before_prose, before_turn, before_history, before_data
  from chapters where id = ch;

  -- --- Archive. ---
  perform archive_chapter(ch, test_owner);

  select archived_at, archived_by into arch_at, arch_by from chapters where id = ch;
  if arch_at is null or arch_by <> test_owner then
    raise exception 'archived_at / archived_by not set correctly (% / %)', arch_at, arch_by;
  end if;

  select prose, turn_number,
         (select count(*) from entity_history where chapter_id = ch),
         (select data from entities where id = test_entity)
  into after_prose, after_turn, after_history, after_data
  from chapters where id = ch;

  if after_prose <> before_prose then raise exception 'archive changed prose'; end if;
  if after_turn <> before_turn then raise exception 'archive changed turn_number'; end if;
  if after_history <> before_history then raise exception 'archive changed entity_history row count'; end if;
  if after_data is distinct from before_data then raise exception 'archive changed entity data'; end if;

  -- Double archive raises.
  begin
    perform archive_chapter(ch, test_owner);
    raise exception 'archiving an already-archived chapter should have raised';
  exception when others then
    if sqlerrm not like '%already archived%' then raise; end if;
  end;

  -- A chapter can still be rolled back while archived.
  perform rollback_chapter(ch, test_owner);
  if (select data ->> 'location' from entities where id = test_entity) <> 'harbor' then
    raise exception 'rollback of an archived chapter should still reverse its diffs';
  end if;

  -- --- Restore. ---
  perform restore_chapter(ch, test_owner);
  select archived_at, archived_by into arch_at, arch_by from chapters where id = ch;
  if arch_at is not null or arch_by is not null then
    raise exception 'restore did not clear the archive flags';
  end if;

  -- Restore of a live chapter raises.
  begin
    perform restore_chapter(ch, test_owner);
    raise exception 'restoring a non-archived chapter should have raised';
  exception when others then
    if sqlerrm not like '%not archived%' then raise; end if;
  end;

  -- A trailing archived chapter moves the visible current_turn back, and
  -- restoring it moves the counter forward again.
  insert into chapters (id, story_id, turn_number, turn_mode, prose)
  values (gen_random_uuid(), test_story, 2, 'freeform', 'Trailing chapter.')
  returning id into trailing_ch;
  update stories set current_turn = 2 where id = test_story;

  perform archive_chapter(trailing_ch, test_owner);
  if (select current_turn from stories where id = test_story) <> 1 then
    raise exception 'archiving the trailing chapter should drop current_turn to 1';
  end if;

  perform restore_chapter(trailing_ch, test_owner);
  if (select current_turn from stories where id = test_story) <> 2 then
    raise exception 'restoring the trailing chapter should raise current_turn to 2';
  end if;

  -- Archiving a non-trailing chapter must not move the counter past the live
  -- trailing chapter.
  perform archive_chapter(ch, test_owner);
  if (select current_turn from stories where id = test_story) <> 2 then
    raise exception 'archiving a non-trailing chapter should leave current_turn at 2';
  end if;

  raise notice 'archive_restore_chapter.sql: all assertions passed';
end;
$$;

rollback;
