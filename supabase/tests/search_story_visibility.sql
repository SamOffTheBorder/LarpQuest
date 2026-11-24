-- Verify direct RPC visibility and membership. Transactional; leaves no rows.
begin;
do $$
declare
  test_owner uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  test_story uuid := gen_random_uuid();
  found_count integer;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values (test_owner, test_owner::text || '@search-test.invalid', '', now(), 'authenticated', 'authenticated'),
         (outsider, outsider::text || '@search-test.invalid', '', now(), 'authenticated', 'authenticated');
  insert into stories (id, owner_id, title, content_rating, current_turn)
  values (test_story, test_owner, 'Search visibility test', 'teen', 4);
  insert into story_members (story_id, user_id, role) values (test_story, test_owner, 'owner');
  insert into chapters (id, story_id, turn_number, turn_mode, prose, hidden_at, archived_at, rolled_back_at)
  values (gen_random_uuid(), test_story, 1, 'freeform', 'harbor', null, null, null),
         (gen_random_uuid(), test_story, 2, 'freeform', 'harbor', now(), null, null),
         (gen_random_uuid(), test_story, 3, 'freeform', 'harbor', null, now(), null),
         (gen_random_uuid(), test_story, 4, 'freeform', 'harbor', null, null, now());
  perform set_config('request.jwt.claim.sub', test_owner::text, true);
  select count(*) into found_count from search_story(test_story, 'harbor') where kind = 'chapter';
  if found_count <> 1 then raise exception 'expected one visible chapter, got %', found_count; end if;
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  begin
    perform * from search_story(test_story, 'harbor');
    raise exception 'non-member should have been rejected';
  exception when others then
    if sqlerrm not like '%not a member%' then raise; end if;
  end;
  raise notice 'search_story_visibility.sql: all assertions passed';
end;
$$;
rollback;
