-- take_as_fact audit uniqueness (see migration 20260905000004).
--
-- A submission marked take_as_fact gets exactly one canon_exceptions audit row,
-- keyed by submission_id. A turn retry re-running the ruling pass must not be
-- able to insert a second row for the same submission — the partial unique
-- index enforces that.
--
-- Transactional — safe against a live database, leaves no trace.
--   docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/take_as_fact_audit.sql

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_story uuid;
  test_turn uuid;
  test_entity uuid;
  test_submission uuid;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values (test_owner, test_owner::text || '@takeasfact-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating)
  values (gen_random_uuid(), test_owner, 'Take As Fact Test Story', 'teen')
  returning id into test_story;

  insert into story_members (story_id, user_id, role) values (test_story, test_owner, 'owner');

  insert into entities (id, story_id, type, name, data)
  values (gen_random_uuid(), test_story, 'character', 'Test Character', '{}'::jsonb)
  returning id into test_entity;

  insert into turns (id, story_id, turn_number, mode, status)
  values (gen_random_uuid(), test_story, 1, 'freeform', 'open')
  returning id into test_turn;

  insert into submissions (id, turn_id, story_id, entity_id, user_id, content, take_as_fact)
  values (gen_random_uuid(), test_turn, test_story, test_entity, test_owner, 'Sammy simply walks through the wall.', true)
  returning id into test_submission;

  -- First audit row: ok.
  insert into canon_exceptions (story_id, rule_id, entity_id, exception_note, created_by, submission_id)
  values (test_story, 'take_as_fact', test_entity, 'Sammy simply walks through the wall.', test_owner, test_submission);

  -- Retry re-runs the ruling pass: a second insert for the same submission must fail.
  begin
    insert into canon_exceptions (story_id, rule_id, entity_id, exception_note, created_by, submission_id)
    values (test_story, 'take_as_fact', test_entity, 'Sammy simply walks through the wall.', test_owner, test_submission);
    raise exception 'a second canon_exceptions row for the same submission_id should have been rejected';
  exception
    when unique_violation then
      null; -- expected
  end;

  if (select count(*) from canon_exceptions where submission_id = test_submission) <> 1 then
    raise exception 'expected exactly one audit row for the bypassed submission';
  end if;

  -- A different submission with take_as_fact gets its own row.
  insert into submissions (id, turn_id, story_id, entity_id, user_id, content, take_as_fact)
  values (gen_random_uuid(), test_turn, test_story, test_entity, test_owner, 'Noah conjures a lake.', true)
  returning id into test_submission;

  insert into canon_exceptions (story_id, rule_id, entity_id, exception_note, created_by, submission_id)
  values (test_story, 'take_as_fact', test_entity, 'Noah conjures a lake.', test_owner, test_submission);

  raise notice 'take_as_fact_audit.sql: all assertions passed';
end;
$$;

rollback;
