-- apply_gm_canon_edit: direct GM canon authoring (see migration 20260907000001).
--
-- A GM's set op adds the ledger key, writes an `applied` world_advisor_requests
-- row with the note as `question`, and a canon_exceptions row with
-- rule_id = 'gm_canon_edit' and the note. A non-member/player caller raises and
-- writes nothing; an empty note raises; an 11-op array raises.
--
-- Transactional — safe against a live database, leaves no trace.
--   docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/gm_canon_edit.sql

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_player uuid := gen_random_uuid();
  test_story uuid;
  applied_request uuid;
  before_l jsonb;
  after_l jsonb;
  many_ops jsonb;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values
    (test_owner, test_owner::text || '@gmcanon-test.invalid', '', now(), 'authenticated', 'authenticated'),
    (test_player, test_player::text || '@gmcanon-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating, world_ledger)
  values (gen_random_uuid(), test_owner, 'GM Canon Edit Test', 'teen', '{"existing": true}'::jsonb)
  returning id into test_story;

  insert into story_members (story_id, user_id, role) values
    (test_story, test_owner, 'owner'),
    (test_story, test_player, 'player');

  -- 1. A GM set op applies and writes both audit rows.
  select request_id, before_ledger, after_ledger
  into applied_request, before_l, after_l
  from apply_gm_canon_edit(
    test_story, test_owner,
    '[{"op":"set","key":"treaty_signed","value":"Konoha and Suna, ch.40"}]'::jsonb,
    'The border treaty is now canon.'
  );

  if (select world_ledger ->> 'treaty_signed' from stories where id = test_story)
     <> 'Konoha and Suna, ch.40' then
    raise exception 'set op did not land on the ledger';
  end if;
  if (select world_ledger -> 'existing' from stories where id = test_story) is null then
    raise exception 'set op clobbered an unrelated ledger key';
  end if;
  if (before_l -> 'treaty_signed') is not null or (after_l ->> 'treaty_signed') is null then
    raise exception 'returned before/after snapshots are wrong';
  end if;

  if not exists (
    select 1 from world_advisor_requests
    where id = applied_request
      and story_id = test_story
      and status = 'applied'
      and question = 'The border treaty is now canon.'
      and applied_by = test_owner
      and applied_at is not null
  ) then
    raise exception 'no applied world_advisor_requests row with the note as its question';
  end if;

  if not exists (
    select 1 from canon_exceptions
    where story_id = test_story
      and rule_id = 'gm_canon_edit'
      and exception_note = 'The border treaty is now canon.'
      and created_by = test_owner
      and entity_id is null
      and capability_id is null
  ) then
    raise exception 'no gm_canon_edit canon_exceptions row with the note';
  end if;

  -- 2. A remove op deletes the key.
  perform apply_gm_canon_edit(
    test_story, test_owner,
    '[{"op":"remove","key":"treaty_signed"}]'::jsonb,
    'Retconning the treaty.'
  );
  if (select world_ledger ? 'treaty_signed' from stories where id = test_story) then
    raise exception 'remove op did not delete the key';
  end if;

  -- 3. A player caller raises and writes nothing.
  begin
    perform apply_gm_canon_edit(
      test_story, test_player,
      '[{"op":"set","key":"hacked","value":true}]'::jsonb,
      'I should not be allowed to do this.'
    );
    raise exception 'a player was allowed to author a direct canon edit';
  exception
    when others then
      if sqlerrm like '%player was allowed%' then raise; end if;
  end;
  if (select world_ledger ? 'hacked' from stories where id = test_story) then
    raise exception 'a rejected player edit still mutated the ledger';
  end if;
  if exists (select 1 from canon_exceptions where story_id = test_story and exception_note like '%not be allowed%') then
    raise exception 'a rejected player edit still wrote a canon_exceptions row';
  end if;

  -- 4. An empty note raises.
  begin
    perform apply_gm_canon_edit(
      test_story, test_owner,
      '[{"op":"set","key":"k","value":1}]'::jsonb,
      '   '
    );
    raise exception 'an empty note was accepted';
  exception
    when others then
      if sqlerrm like '%empty note was accepted%' then raise; end if;
  end;

  -- 5. An 11-op array raises.
  select jsonb_agg(jsonb_build_object('op', 'set', 'key', 'k' || g, 'value', g))
  into many_ops
  from generate_series(1, 11) g;
  begin
    perform apply_gm_canon_edit(test_story, test_owner, many_ops, 'Too many at once.');
    raise exception 'an 11-op canon edit was accepted';
  exception
    when others then
      if sqlerrm like '%11-op canon edit was accepted%' then raise; end if;
  end;

  raise notice 'gm_canon_edit.sql: all assertions passed';
end;
$$;

rollback;
