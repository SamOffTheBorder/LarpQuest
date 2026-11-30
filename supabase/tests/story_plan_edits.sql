-- story_plan_edits: before/after history for premise and arc-plan edits
-- (migration 20261125000010). NOT RUN by the Builder; the Manager runs it after
-- applying the migration. Transactional, leaves no rows.
--   docker exec -i supabase_db_storyforge psql -U postgres -d postgres < supabase/tests/story_plan_edits.sql
--
-- Covers: premise RPC writes ledger and row together and keeps other ledger
-- keys; stale updated_at conflicts with no row; a player p_user_id is refused;
-- an equal premise writes no row; the arc RPC keeps other turn_config keys;
-- as authenticated a player sees 0 rows and a GM sees rows; insert/update/delete
-- are refused; anon and authenticated cannot execute either RPC.

begin;

do $$
declare
  test_owner uuid := gen_random_uuid();
  test_gm uuid := gen_random_uuid();
  test_player uuid := gen_random_uuid();
  test_story uuid;
  stale timestamptz;
  fresh timestamptz;
  outcome text;
  n integer;
  refused boolean;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
  values
    (test_owner, test_owner::text || '@planedits-test.invalid', '', now(), 'authenticated', 'authenticated'),
    (test_gm, test_gm::text || '@planedits-test.invalid', '', now(), 'authenticated', 'authenticated'),
    (test_player, test_player::text || '@planedits-test.invalid', '', now(), 'authenticated', 'authenticated');

  insert into stories (id, owner_id, title, content_rating, world_ledger, turn_config)
  values (
    gen_random_uuid(), test_owner, 'Plan Edits Test', 'teen',
    '{"other": {"keep": true}, "premise": {"tldr": "Old"}}'::jsonb,
    '{"dice": {"on": true}, "arc_plan_draft": [{"name": "Draft"}]}'::jsonb
  )
  returning id into test_story;

  insert into story_members (story_id, user_id, role) values
    (test_story, test_owner, 'owner'),
    (test_story, test_gm, 'gm'),
    (test_story, test_player, 'player');

  select count(*) into n from story_plan_edits where story_id = test_story;
  raise notice 'rows before: %', n;

  select updated_at into stale from stories where id = test_story;

  -- 1. Premise RPC: ledger and row written together, other keys untouched.
  outcome := apply_premise_edit(test_story, test_gm, stale, '{"tldr": "New"}'::jsonb);
  if outcome <> 'applied' then raise exception 'premise edit not applied: %', outcome; end if;
  if (select world_ledger -> 'premise' ->> 'tldr' from stories where id = test_story) <> 'New' then
    raise exception 'premise did not land';
  end if;
  if (select world_ledger -> 'other' ->> 'keep' from stories where id = test_story) is distinct from 'true' then
    raise exception 'premise edit clobbered another ledger key';
  end if;
  if not exists (
    select 1 from story_plan_edits
    where story_id = test_story and target = 'premise' and source = 'gm' and editor_id = test_gm
      and before_value = '{"tldr": "Old"}'::jsonb and after_value = '{"tldr": "New"}'::jsonb
  ) then
    raise exception 'premise history row missing or wrong';
  end if;

  -- 2. Stale updated_at: conflict, no row, ledger unchanged.
  select count(*) into n from story_plan_edits where story_id = test_story;
  -- One transaction cannot show the trigger bump (now() is fixed at transaction
  -- start), so this proves only that a mismatched token conflicts.
  outcome := apply_premise_edit(test_story, test_gm, stale - interval '1 millisecond', '{"tldr": "Stale write"}'::jsonb);
  if outcome <> 'conflict' then raise exception 'stale edit did not conflict: %', outcome; end if;
  if (select count(*) from story_plan_edits where story_id = test_story) <> n then
    raise exception 'conflict wrote a history row';
  end if;
  if (select world_ledger -> 'premise' ->> 'tldr' from stories where id = test_story) <> 'New' then
    raise exception 'conflict changed the ledger';
  end if;

  -- 3. A player p_user_id is refused, with no row.
  select updated_at into fresh from stories where id = test_story;
  refused := false;
  begin
    perform apply_premise_edit(test_story, test_player, fresh, '{"tldr": "Player"}'::jsonb);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'player premise edit was not refused'; end if;
  if (select count(*) from story_plan_edits where story_id = test_story) <> n then
    raise exception 'refused edit wrote a history row';
  end if;

  -- 4. An equal premise writes no row.
  outcome := apply_premise_edit(test_story, test_gm, fresh, '{"tldr": "New"}'::jsonb);
  if outcome <> 'unchanged' then raise exception 'equal premise not unchanged: %', outcome; end if;
  if (select count(*) from story_plan_edits where story_id = test_story) <> n then
    raise exception 'equal premise wrote a history row';
  end if;

  -- 5. Arc RPC: other turn_config keys preserved, row written; equal plan writes nothing.
  outcome := apply_arc_plan_edit(test_story, test_gm, 'gm', '[{"name": "A"}]'::jsonb);
  if outcome <> 'applied' then raise exception 'arc plan edit not applied: %', outcome; end if;
  if (select turn_config -> 'dice' ->> 'on' from stories where id = test_story) is distinct from 'true'
     or (select turn_config -> 'arc_plan_draft' from stories where id = test_story) is null then
    raise exception 'arc plan edit clobbered another turn_config key';
  end if;
  if not exists (
    select 1 from story_plan_edits
    where story_id = test_story and target = 'arc_plan' and source = 'gm'
      and after_value = '[{"name": "A"}]'::jsonb
  ) then
    raise exception 'arc plan history row missing';
  end if;
  select count(*) into n from story_plan_edits where story_id = test_story;
  outcome := apply_arc_plan_edit(test_story, test_gm, 'beat_check', '[{"name": "A"}]'::jsonb);
  if outcome <> 'unchanged' then raise exception 'equal plan not unchanged: %', outcome; end if;
  if (select count(*) from story_plan_edits where story_id = test_story) <> n then
    raise exception 'equal plan wrote a history row';
  end if;
  -- A player as a gm-source editor is refused.
  refused := false;
  begin
    perform apply_arc_plan_edit(test_story, test_player, 'gm', '[{"name": "P"}]'::jsonb);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'player arc plan edit was not refused'; end if;

  raise notice 'rows after RPC checks: %', (select count(*) from story_plan_edits where story_id = test_story);

  -- 6. RLS as authenticated: a player sees 0 rows, a GM sees rows.
  perform set_config('request.jwt.claim.sub', test_player::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  select count(*) into n from story_plan_edits where story_id = test_story;
  if n <> 0 then raise exception 'player saw % history rows', n; end if;
  reset role;

  perform set_config('request.jwt.claim.sub', test_gm::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  select count(*) into n from story_plan_edits where story_id = test_story;
  if n < 2 then raise exception 'GM saw only % history rows', n; end if;

  -- Writes refused for authenticated, even as the GM.
  refused := false;
  begin
    insert into story_plan_edits (story_id, target, source, before_value, after_value)
    values (test_story, 'premise', 'gm', '{}'::jsonb, '{}'::jsonb);
  exception when others then refused := true;
  end;
  if not refused then raise exception 'authenticated insert was not refused'; end if;

  refused := false;
  begin
    update story_plan_edits set source = 'gm' where story_id = test_story;
    get diagnostics n = row_count;
    if n = 0 then refused := true; end if;
  exception when others then refused := true;
  end;
  if not refused then raise exception 'authenticated update was not refused'; end if;

  refused := false;
  begin
    delete from story_plan_edits where story_id = test_story;
    get diagnostics n = row_count;
    if n = 0 then refused := true; end if;
  exception when others then refused := true;
  end;
  if not refused then raise exception 'authenticated delete was not refused'; end if;
  reset role;

  -- 7. anon and authenticated cannot execute either RPC.
  if has_function_privilege('anon', 'apply_premise_edit(uuid, uuid, timestamptz, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'apply_premise_edit(uuid, uuid, timestamptz, jsonb)', 'execute')
     or has_function_privilege('anon', 'apply_arc_plan_edit(uuid, uuid, text, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'apply_arc_plan_edit(uuid, uuid, text, jsonb)', 'execute') then
    raise exception 'anon or authenticated can execute a plan edit RPC';
  end if;
  if not has_function_privilege('service_role', 'apply_premise_edit(uuid, uuid, timestamptz, jsonb)', 'execute')
     or not has_function_privilege('service_role', 'apply_arc_plan_edit(uuid, uuid, text, jsonb)', 'execute') then
    raise exception 'service_role cannot execute a plan edit RPC';
  end if;

  raise notice 'story_plan_edits: all checks passed';
end $$;

rollback;

-- Confirms nothing persisted.
select count(*) as story_plan_edits_rows_after_rollback_for_test_titles
from story_plan_edits e join stories s on s.id = e.story_id
where s.title = 'Plan Edits Test';
