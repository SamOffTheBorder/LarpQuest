-- delete_orphan_turn (see migration 20260905000003_chapter_lifecycle.sql).
--
-- Deleting a published turn row whose chapter has been purged frees the turn
-- number and drops stories.current_turn back to the highest that remains. A
-- turn that still has a chapter, or one that is not published, refuses.
--
-- Transactional — safe against a live database, leaves no trace.
--   docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/delete_orphan_turn.sql

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_story uuid;
  t_orphan uuid;
  t_withchapter uuid;
  story_turn int;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values (test_owner, test_owner::text || '@orphan-turn-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating, current_turn)
  values (gen_random_uuid(), test_owner, 'Orphan Turn Test Story', 'teen', 3)
  returning id into test_story;

  insert into story_members (story_id, user_id, role) values (test_story, test_owner, 'owner');

  -- Turn 3 is an orphan (no chapter). Turn 2 has a chapter.
  insert into turns (id, story_id, turn_number, mode, status)
  values (gen_random_uuid(), test_story, 3, 'freeform', 'published')
  returning id into t_orphan;

  insert into turns (id, story_id, turn_number, mode, status)
  values (gen_random_uuid(), test_story, 2, 'freeform', 'published')
  returning id into t_withchapter;

  insert into chapters (id, story_id, turn_number, turn_mode, prose)
  values (gen_random_uuid(), test_story, 2, 'freeform', 'Chapter two.');

  -- A turn that still has a chapter refuses.
  begin
    perform delete_orphan_turn(t_withchapter, test_owner);
    raise exception 'deleting a turn that still has a chapter should have raised';
  exception when others then
    if sqlerrm not like '%still has a chapter%' then raise; end if;
  end;

  -- The orphan is deleted and current_turn drops to 2.
  perform delete_orphan_turn(t_orphan, test_owner);

  if exists (select 1 from turns where id = t_orphan) then
    raise exception 'orphan turn row was not deleted';
  end if;

  select current_turn into story_turn from stories where id = test_story;
  if story_turn <> 2 then
    raise exception 'current_turn should have been recomputed to 2, got %', story_turn;
  end if;

  raise notice 'delete_orphan_turn.sql: all assertions passed';
end;
$$;

rollback;
