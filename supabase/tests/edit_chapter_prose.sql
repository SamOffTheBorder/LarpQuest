-- edit_chapter_prose end to end (see migration 20260905000003_chapter_lifecycle.sql).
--
-- A chapter applies two diffs; a later manual edit moves one field on. Editing
-- the chapter's prose must reverse the still-clean diff, report the touched
-- field as a conflict, mark extraction pending, re-arm the extraction_queue
-- row, and keep the same row + turn_number. A byte-identical re-edit is a
-- no-op. An archived chapter refuses the edit.
--
-- Transactional — safe against a live database, leaves no trace.
--   docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/edit_chapter_prose.sql

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_story uuid;
  test_entity uuid;
  ch uuid;
  v_reversed int;
  v_conflicts int;
  v_changed boolean;
  final_location text;
  final_morale text;
  q_status text;
  q_attempts int;
  ex_status text;
  ex_diffs jsonb;
  turn_no int;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values (test_owner, test_owner::text || '@edit-prose-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating, current_turn)
  values (gen_random_uuid(), test_owner, 'Edit Prose Test Story', 'teen', 1)
  returning id into test_story;

  insert into story_members (story_id, user_id, role) values (test_story, test_owner, 'owner');

  insert into entities (id, story_id, type, name, data)
  values (gen_random_uuid(), test_story, 'character', 'Test Character', '{"location": "harbor", "morale": 3}'::jsonb)
  returning id into test_entity;

  insert into chapters (id, story_id, turn_number, turn_mode, prose, extraction_status)
  values (gen_random_uuid(), test_story, 1, 'freeform', 'The original prose.', 'complete')
  returning id into ch;

  -- The chapter already has a (completed) extraction queue row.
  insert into extraction_queue (chapter_id, story_id, status, attempt_count)
  values (ch, test_story, 'complete', 2);

  -- The chapter's diffs: location harbor -> citadel, morale 3 -> 1.
  insert into entity_history (entity_id, story_id, chapter_id, diff, is_reversal)
  values
    (test_entity, test_story, ch,
     jsonb_build_object('entity_id', test_entity, 'field', 'location', 'from', 'harbor', 'to', 'citadel', 'evidence', 'test'),
     false),
    (test_entity, test_story, ch,
     jsonb_build_object('entity_id', test_entity, 'field', 'morale', 'from', 3, 'to', 1, 'evidence', 'test'),
     false);

  update entities set data = jsonb_build_object('location', 'citadel', 'morale', 1) where id = test_entity;

  -- A later manual edit moves morale on again; location untouched.
  update entities set data = jsonb_set(data, '{morale}', '5') where id = test_entity;

  -- --- Edit the prose. ---
  select e.reversed_count, e.conflict_count, e.changed
  into v_reversed, v_conflicts, v_changed
  from edit_chapter_prose(ch, test_owner, 'The revised prose.') e;

  if not v_changed then
    raise exception 'changed should be true for a real prose change';
  end if;
  if v_reversed <> 1 then
    raise exception 'expected 1 reversed field (location), got %', v_reversed;
  end if;
  if v_conflicts <> 1 then
    raise exception 'expected 1 conflicted field (morale), got %', v_conflicts;
  end if;

  select data ->> 'location', data ->> 'morale' into final_location, final_morale
  from entities where id = test_entity;
  if final_location <> 'harbor' then
    raise exception 'location should be reversed to harbor, got %', final_location;
  end if;
  if final_morale <> '5' then
    raise exception 'morale should stay at the later value 5, got %', final_morale;
  end if;

  -- Prose swapped on the same row, turn_number unchanged, extraction re-armed.
  select prose, turn_number, extraction_status, extracted_diffs
  into final_location, turn_no, ex_status, ex_diffs
  from chapters where id = ch;

  if final_location <> 'The revised prose.' then
    raise exception 'prose was not overwritten, got %', final_location;
  end if;
  if turn_no <> 1 then
    raise exception 'turn_number should be unchanged (1), got %', turn_no;
  end if;
  if ex_status <> 'pending' then
    raise exception 'extraction_status should be pending, got %', ex_status;
  end if;
  if ex_diffs is not null then
    raise exception 'extracted_diffs should be cleared, got %', ex_diffs;
  end if;

  select status, attempt_count into q_status, q_attempts
  from extraction_queue where chapter_id = ch;
  if q_status <> 'queued' or q_attempts <> 0 then
    raise exception 'extraction_queue row should be re-armed (queued, 0 attempts), got % / %', q_status, q_attempts;
  end if;

  -- A byte-identical re-edit is a no-op.
  select e.reversed_count, e.conflict_count, e.changed
  into v_reversed, v_conflicts, v_changed
  from edit_chapter_prose(ch, test_owner, 'The revised prose.') e;
  if v_changed then
    raise exception 'a byte-identical re-edit should report changed=false';
  end if;
  if v_reversed <> 0 or v_conflicts <> 0 then
    raise exception 'a no-op edit should reverse nothing, got % / %', v_reversed, v_conflicts;
  end if;

  -- An archived chapter refuses the edit.
  perform archive_chapter(ch, test_owner);
  begin
    perform edit_chapter_prose(ch, test_owner, 'Another revision.');
    raise exception 'editing an archived chapter should have raised';
  exception
    when others then
      if sqlerrm not like '%archived%' then
        raise;
      end if;
  end;

  raise notice 'edit_chapter_prose.sql: all assertions passed';
end;
$$;

rollback;
