-- Manager only, after migration 20261123000013. All fixtures roll back.
\set ON_ERROR_STOP on
begin;

do $$
declare
  actor uuid := gen_random_uuid(); gm uuid := gen_random_uuid();
  player uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid(); other_story uuid := gen_random_uuid();
  target turns; other_turn turns; claim turns; chapter chapters;
  submission uuid; foreign_submission uuid; entity uuid := gen_random_uuid();
  first_ruling gatekeeper_rulings; saved gatekeeper_rulings;
  fn regprocedure := 'record_gatekeeper_ruling(uuid,uuid,uuid,text,text,text,jsonb,text,uuid,text,boolean)'::regprocedure;
  client uuid; role_name text; affected integer; denied boolean; before_count integer;
  ruling_json jsonb := '{"verdict":"allow_with_limits","reasoning":"Secret ruling","imposed_limits":["Secret limit"],"suggested_alternative":"Secret alternative","narrative_cost":"Secret cost"}';
begin
  insert into auth.users (id, email) values
    (actor, actor::text || '@rulings.invalid'), (gm, gm::text || '@rulings.invalid'),
    (player, player::text || '@rulings.invalid'), (outsider, outsider::text || '@rulings.invalid');
  insert into stories (id, owner_id, title, content_rating) values (story, actor, 'Saved rulings', 'teen'), (other_story, outsider, 'Other', 'teen');
  insert into story_members (story_id, user_id, role) values
    (story, actor, 'owner'), (story, gm, 'gm'), (story, player, 'player'), (other_story, outsider, 'owner');
  insert into entities (id, story_id, type, name, data) values (entity, story, 'character', 'Actor', '{}');
  insert into turns (story_id, turn_number, mode) values (story, 1, 'action') returning * into target;
  insert into turns (story_id, turn_number, mode) values (other_story, 1, 'action') returning * into other_turn;
  insert into submissions (story_id, turn_id, user_id, entity_id, content)
    values (story, target.id, player, entity, 'Try a technique.') returning id into submission;
  insert into submissions (story_id, turn_id, user_id, content)
    values (other_story, other_turn.id, outsider, 'Other action.') returning id into foreign_submission;

  if not exists (select 1 from pg_proc where oid = fn and prosecdef
    and proconfig @> array['search_path=public, pg_temp']) then raise exception 'function security/search_path'; end if;
  foreach role_name in array array['anon', 'authenticated'] loop
    if has_function_privilege(role_name, fn, 'EXECUTE') then raise exception 'client execute: %', role_name; end if;
    if has_table_privilege(role_name, 'gatekeeper_rulings', 'INSERT')
      or has_table_privilege(role_name, 'gatekeeper_rulings', 'UPDATE')
      or has_table_privilege(role_name, 'gatekeeper_rulings', 'DELETE') then raise exception 'client write grant: %', role_name; end if;
  end loop;
  if not has_function_privilege('service_role', fn, 'EXECUTE') then raise exception 'missing service execute'; end if;
  if not (select relrowsecurity from pg_class where oid = 'gatekeeper_rulings'::regclass) then raise exception 'missing RLS'; end if;
  if exists (select 1 from pg_policy where polrelid = 'gatekeeper_rulings'::regclass and polcmd <> 'r') then raise exception 'client write policy'; end if;
  if exists (select 1 from pg_publication_tables where tablename = 'gatekeeper_rulings') then raise exception 'internal rulings in Realtime'; end if;

  select * into first_ruling from record_gatekeeper_ruling(story, target.id, submission, repeat('a',64),
    'per_action', 'model', ruling_json, 'actual/model', entity, 'Try a technique.', true);
  select * into saved from record_gatekeeper_ruling(story, target.id, submission, repeat('a',64),
    'per_action', 'model', '{"verdict":"reject","reasoning":"Loser"}', 'loser/model', null, 'Loser', false);
  if saved.id <> first_ruling.id or saved.verdict <> ruling_json or saved.adjudication_revision <> 1 then raise exception 'idempotence/winner adoption'; end if;
  if (select count(*) from proposals where submission_id = submission) <> 1 then raise exception 'duplicate projection'; end if;
  if not exists (select 1 from proposals where submission_id = submission and verdict = 'allow_with_limits'
    and reasoning = 'A GM-only rule was considered in this ruling.' and imposed_limits is null
    and suggested_alternative is null and narrative_cost is null) then raise exception 'private projection leaked'; end if;

  -- Simulate lost projection, then repair from the immutable stored snapshot.
  delete from proposals where submission_id = submission;
  perform record_gatekeeper_ruling(story, target.id, submission, repeat('a',64),
    'per_action', 'suppressed', '{"verdict":"allow","reasoning":"Changed"}', null, null, 'Changed', false);
  if not exists (select 1 from proposals where submission_id = submission and proposal = 'Try a technique.'
    and reasoning = 'A GM-only rule was considered in this ruling.' and entity_id = entity) then raise exception 'projection repair drift'; end if;
  select * into saved from record_gatekeeper_ruling(story, target.id, submission, repeat('b',64),
    'per_action', 'fallback', '{"verdict":"allow_with_limits","reasoning":"FALLBACK bounded"}', 'actual/model', entity, 'Edited', false);
  if saved.adjudication_revision <> 2 or (select count(*) from gatekeeper_rulings where submission_id = submission) <> 2
    or (select count(*) from proposals where submission_id = submission) <> 2 then raise exception 'revision history lost'; end if;
  insert into proposals (story_id, proposal) values (story, 'Legacy'), (story, 'Legacy');
  if (select count(*) from proposals where story_id = story and turn_id is null and submission_id is null) <> 2 then raise exception 'legacy rows'; end if;

  -- The helper used by this new policy is executable by authenticated users,
  -- unlike older membership helpers. Owners/GMs really can read this table.
  foreach client in array array[actor, gm, player, outsider] loop
    perform set_config('request.jwt.claim.sub', client::text, true);
    set local role authenticated;
    select count(*) into affected from gatekeeper_rulings where story_id = story;
    if affected <> (case when client in (actor, gm) then 2 else 0 end) then raise exception 'private read boundary for %', client; end if;
    denied := false;
    begin
      insert into gatekeeper_rulings (story_id, turn_id, submission_id, adjudication_revision, input_hash, mode, source, verdict, proposal, private_context)
        values (story, target.id, submission, 3, repeat('c',64), 'per_action', 'model', ruling_json, 'Forged', false);
    exception when insufficient_privilege then denied := true; end;
    if not denied then raise exception 'client inserted ruling'; end if;
    denied := false;
    begin update gatekeeper_rulings set verdict = ruling_json where id = saved.id;
    exception when insufficient_privilege then denied := true; end;
    if not denied then raise exception 'client updated ruling'; end if;
    denied := false;
    begin delete from gatekeeper_rulings where id = saved.id;
    exception when insufficient_privilege then denied := true; end;
    if not denied then raise exception 'client deleted ruling'; end if;
    reset role;
  end loop;

  denied := false;
  begin perform record_gatekeeper_ruling(story, target.id, foreign_submission, repeat('c',64), 'per_action', 'model', ruling_json, 'm', null, 'Foreign', false);
  exception when check_violation then denied := true; end;
  if not denied then raise exception 'foreign story submission accepted'; end if;
  denied := false;
  begin perform record_gatekeeper_ruling(other_story, target.id, submission, repeat('c',64), 'per_action', 'model', ruling_json, 'm', null, 'Foreign', false);
  exception when check_violation then denied := true; end;
  if not denied then raise exception 'foreign story turn accepted'; end if;

  -- Real moderation/generation/publication, followed by real orphan cleanup.
  select * into claim from begin_turn_moderation(target.id, actor, true);
  perform complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe');
  perform claim_moderated_generation(target.id, actor);
  update turns set status = 'validating' where id = target.id;
  select * into chapter from publish_chapter(target.id, 'Published.');
  perform rollback_chapter(chapter.id, actor);
  if (select count(*) from gatekeeper_rulings where turn_id = target.id) <> 2 then raise exception 'rollback lost rulings'; end if;
  delete from chapters where id = chapter.id;
  perform delete_orphan_turn(target.id, actor);
  if exists (select 1 from gatekeeper_rulings where turn_id = target.id) then raise exception 'orphan rulings survived'; end if;
  if (select count(*) from proposals where story_id = story and proposal <> 'Legacy' and turn_id is null and submission_id is null) <> 2 then raise exception 'orphan audit lost or links retained'; end if;

  -- Another turn in the SAME story refuses a submission from a prior turn.
  insert into turns (story_id, turn_number, mode) values (story, 2, 'action') returning * into target;
  insert into submissions (story_id, turn_id, user_id, entity_id, content)
    values (story, target.id, player, entity, 'Second action') returning id into submission;
  -- Published status frees the one-live-turn slot; provenance is independent of status.
  update turns set status = 'published' where id = target.id;
  insert into turns (story_id, turn_number, mode) values (story, 3, 'action') returning * into other_turn;
  denied := false;
  begin perform record_gatekeeper_ruling(story, other_turn.id, submission, repeat('c',64), 'per_action', 'model', ruling_json, 'm', null, 'Wrong turn', false);
  exception when check_violation then denied := true; end;
  if not denied then raise exception 'foreign turn submission accepted'; end if;
  -- Clean the temporary open turn without changing any application function.
  delete from turns where id = other_turn.id;
  perform record_gatekeeper_ruling(story, target.id, submission, repeat('d',64), 'per_action', 'model', ruling_json, 'm', entity, 'Second action', false);
  select count(*) into before_count from proposals where story_id = story;
  delete from entities where id = entity;
  if not exists (select 1 from gatekeeper_rulings where submission_id = submission and entity_id is null) then raise exception 'entity delete removed/blocked ruling'; end if;
  if (select count(*) from proposals where story_id = story) <> before_count then raise exception 'entity delete lost audit'; end if;
  delete from auth.users where id = player;
  if not exists (select 1 from submissions where id = submission and user_id is null) then raise exception 'user delete lost intent'; end if;
  if not exists (select 1 from gatekeeper_rulings where submission_id = submission) then raise exception 'user delete lost ruling'; end if;
  if (select count(*) from proposals where story_id = story) <> before_count then raise exception 'user delete lost audit'; end if;
  -- A direct submission removal cascades its ruling, keeping the turn link.
  delete from submissions where id = submission;
  if exists (select 1 from gatekeeper_rulings where submission_id = submission) then raise exception 'submission ruling survived'; end if;
  if not exists (select 1 from proposals where turn_id = target.id and submission_id is null) then raise exception 'submission audit lost'; end if;
  perform delete_orphan_turn(target.id, actor);

  -- Archive then purge through the actual chapter lifecycle functions.
  insert into turns (story_id, turn_number, mode) values (story, 4, 'action') returning * into target;
  insert into submissions (story_id, turn_id, user_id, content) values (story, target.id, actor, 'Final action') returning id into submission;
  perform record_gatekeeper_ruling(story, target.id, submission, repeat('e',64), 'per_action', 'suppressed', '{"verdict":"allow","reasoning":"Excepted"}', null, null, 'Final action', false);
  select * into claim from begin_turn_moderation(target.id, actor, true);
  perform complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe');
  perform claim_moderated_generation(target.id, actor);
  update turns set status = 'validating' where id = target.id;
  select * into chapter from publish_chapter(target.id, 'Final.');
  perform archive_chapter(chapter.id, actor);
  if not exists (select 1 from gatekeeper_rulings where turn_id = target.id) then raise exception 'archive lost ruling'; end if;
  select count(*) into before_count from proposals where story_id = story;
  perform delete_chapter(chapter.id, actor);
  if exists (select 1 from turns where id = target.id) or exists (select 1 from gatekeeper_rulings where turn_id = target.id) then raise exception 'purge retained turn/ruling'; end if;
  if (select count(*) from proposals where story_id = story) <> before_count
    or exists (select 1 from proposals where story_id = story and (turn_id is not null or submission_id is not null)) then raise exception 'purge audit lost or links retained'; end if;
  raise notice 'Gatekeeper rulings: grants, RLS, idempotence, repair, revisions, provenance, privacy and lifecycle assertions OK.';
end;
$$;
rollback;
