-- delete_chapter end to end (see migration 20260905000002_delete_chapter.sql).
--
-- Covers the three things the function does: reverse the chapter's still-live
-- entity effects (skipping a field a later change has since touched), delete
-- the row with its derived rows cascading, and recompute stories.current_turn
-- down from a now-missing turn number.
--
-- Everything runs inside a transaction that rolls back at the end, so this is
-- safe against a live database and leaves no trace.
--
-- Run with:
--   supabase db query --linked --file supabase/tests/delete_chapter.sql

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_story uuid;
  test_entity uuid;
  ch1 uuid;
  ch2 uuid;
  reversed_count int;
  conflict_count int;
  final_location text;
  final_morale text;
  story_turn int;
  ch2_still_there int;
  queue_still_there int;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values (test_owner, test_owner::text || '@delete-chapter-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating, current_turn)
  values (gen_random_uuid(), test_owner, 'Delete Chapter Test Story', 'teen', 2)
  returning id into test_story;

  insert into story_members (story_id, user_id, role)
  values (test_story, test_owner, 'owner');

  insert into entities (id, story_id, type, name, data)
  values (gen_random_uuid(), test_story, 'character', 'Test Character', '{"location": "harbor", "morale": 3}'::jsonb)
  returning id into test_entity;

  -- Chapter 1 stays. Chapter 2 is the one we delete.
  insert into chapters (id, story_id, turn_number, turn_mode, prose)
  values (gen_random_uuid(), test_story, 1, 'freeform', 'Chapter one.')
  returning id into ch1;

  insert into chapters (id, story_id, turn_number, turn_mode, prose)
  values (gen_random_uuid(), test_story, 2, 'freeform', 'Chapter two.')
  returning id into ch2;

  -- Chapter 2 has a published turns row — purge must clean it up as an orphan
  -- so the sequence has no gap (migration 20260905000005).
  insert into turns (story_id, turn_number, mode, status)
  values (test_story, 2, 'freeform', 'published');

  -- A derived row that must cascade away with the chapter.
  insert into extraction_queue (chapter_id, story_id) values (ch2, test_story);

  -- Chapter 2's diffs: location harbor -> citadel, morale 3 -> 1.
  insert into entity_history (entity_id, story_id, chapter_id, diff, is_reversal)
  values
    (test_entity, test_story, ch2,
     jsonb_build_object('entity_id', test_entity, 'field', 'location', 'from', 'harbor', 'to', 'citadel', 'evidence', 'test'),
     false),
    (test_entity, test_story, ch2,
     jsonb_build_object('entity_id', test_entity, 'field', 'morale', 'from', 3, 'to', 1, 'evidence', 'test'),
     false);

  update entities set data = jsonb_build_object('location', 'citadel', 'morale', 1) where id = test_entity;

  -- A later manual edit moves morale on again; location is untouched.
  update entities set data = jsonb_set(data, '{morale}', '5') where id = test_entity;

  -- Purge is refused until the chapter is archived.
  begin
    perform delete_chapter(ch2, test_owner);
    raise exception 'purge of a non-archived chapter should have raised';
  exception
    when others then
      if sqlerrm not like '%must be archived%' then
        raise;
      end if;
  end;

  perform archive_chapter(ch2, test_owner);

  select d.reversed_count, d.conflict_count
  into reversed_count, conflict_count
  from delete_chapter(ch2, test_owner) d;

  if reversed_count <> 1 then
    raise exception 'expected 1 reversed field (location), got %', reversed_count;
  end if;
  if conflict_count <> 1 then
    raise exception 'expected 1 conflicted field (morale), got %', conflict_count;
  end if;

  select data ->> 'location', data ->> 'morale' into final_location, final_morale
  from entities where id = test_entity;

  if final_location <> 'harbor' then
    raise exception 'location should have been restored to harbor, got %', final_location;
  end if;
  if final_morale <> '5' then
    raise exception 'morale should remain at the manually-edited 5, got % (delete clobbered a newer change)', final_morale;
  end if;

  -- The chapter row is gone; the derived queue row cascaded.
  select count(*) into ch2_still_there from chapters where id = ch2;
  if ch2_still_there <> 0 then
    raise exception 'chapter 2 row should have been deleted';
  end if;

  select count(*) into queue_still_there from extraction_queue where chapter_id = ch2;
  if queue_still_there <> 0 then
    raise exception 'extraction_queue row should have cascaded on chapter delete';
  end if;

  -- Chapter 1 survives.
  if not exists (select 1 from chapters where id = ch1) then
    raise exception 'chapter 1 should not have been touched';
  end if;

  -- The chapter's own published turns row was removed as an orphan, so the
  -- turn sequence has no gap at 2.
  if exists (select 1 from turns where story_id = test_story and turn_number = 2) then
    raise exception 'the purged chapter''s published turns row should have been deleted';
  end if;

  -- current_turn recomputed from the highest remaining turn number (1).
  select current_turn into story_turn from stories where id = test_story;
  if story_turn <> 1 then
    raise exception 'current_turn should be recomputed to 1 after deleting turn 2, got %', story_turn;
  end if;

  -- A non-published turn (open / generating) at a purged chapter's number is
  -- NOT an orphan and must be left intact.
  declare
    ch3 uuid;
  begin
    insert into chapters (id, story_id, turn_number, turn_mode, prose)
    values (gen_random_uuid(), test_story, 3, 'freeform', 'Chapter three.')
    returning id into ch3;
    insert into turns (story_id, turn_number, mode, status)
    values (test_story, 3, 'freeform', 'open');

    perform archive_chapter(ch3, test_owner);
    perform delete_chapter(ch3, test_owner);

    if not exists (
      select 1 from turns where story_id = test_story and turn_number = 3 and status = 'open'
    ) then
      raise exception 'an open turn at the purged chapter''s number should be left intact';
    end if;
  end;

  -- The reversal history rows survive the delete (chapter_id SET NULL), so the
  -- ledger still shows the diffs were reversed.
  if not exists (
    select 1 from entity_history
    where entity_id = test_entity and is_reversal = true and chapter_id is null
  ) then
    raise exception 'reversal history rows should survive with chapter_id set null';
  end if;

  raise notice 'delete_chapter.sql: all assertions passed';
end;
$$;

rollback;
