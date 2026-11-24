-- Manager only, after applying 20261123000010, 20261123000011 and 20261123000012. No fixture rows survive rollback.
\set ON_ERROR_STOP on
begin;
do $$
declare
  actor uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  story uuid := gen_random_uuid(); other_story uuid := gen_random_uuid();
  target turns; first_claim turns; second_claim turns; result turns; child turns;
  original_rows jsonb; parent_rows jsonb; frozen text; chapter chapters; denied boolean;
  function_oid regprocedure; role_name text; client_actor uuid; affected integer;
begin
  insert into auth.users (id, email, encrypted_password, email_confirmed_at, aud, role)
    values (actor, actor::text || '@moderation.invalid', '', now(), 'authenticated', 'authenticated'),
           (outsider, outsider::text || '@moderation.invalid', '', now(), 'authenticated', 'authenticated');
  insert into stories (id, owner_id, title, content_rating)
    values (story, actor, 'Moderation proof fixture', 'teen'), (other_story, outsider, 'Other fixture', 'teen');
  insert into story_members (story_id, user_id, role) values (story, actor, 'owner'), (other_story, outsider, 'owner');
  insert into turns (story_id, turn_number, mode) values (story, 1, 'action') returning * into target;
  insert into submissions (turn_id, story_id, user_id, content, proposals, take_as_fact)
    values (target.id, story, actor, 'I search the door.', '{"text":"Find the passage"}', true),
           (target.id, story, actor, 'I wait.', null, false);
  select jsonb_agg(to_jsonb(s) order by id) into original_rows from submissions s where turn_id = target.id;

  -- Real execution grants: client roles cannot call any trusted RPC/helper.
  foreach function_oid in array array[
    'moderation_submission_hash(uuid)'::regprocedure,
    'begin_turn_moderation(uuid,uuid,boolean)'::regprocedure,
    'complete_turn_moderation(uuid,uuid,uuid,text,text)'::regprocedure,
    'fail_turn_moderation(uuid,uuid,uuid)'::regprocedure,
    'claim_moderated_generation(uuid,uuid)'::regprocedure,
    'recover_turn_moderation(uuid,uuid)'::regprocedure,
    'continue_fight_turn(uuid,uuid)'::regprocedure
  ] loop
    foreach role_name in array array['anon', 'authenticated'] loop
      if has_function_privilege(role_name, function_oid, 'EXECUTE') then raise exception 'client execute grant on %', function_oid; end if;
    end loop;
    if not has_function_privilege('service_role', function_oid, 'EXECUTE') then raise exception 'service grant missing on %', function_oid; end if;
    if not exists (select 1 from pg_proc where oid = function_oid and prosecdef and proconfig @> array['search_path=public, pg_temp']) then
      raise exception 'RPC must be security definer with fixed search_path: %', function_oid;
    end if;
  end loop;
  -- The existing helper EXECUTE revokes deny direct authenticated access even
  -- for members. Accept only insufficient_privilege or an RLS-filtered zero rows;
  -- neither branch establishes that the metadata trigger itself was reached.
  foreach client_actor in array array[outsider, actor] loop
    perform set_config('request.jwt.claim.sub', client_actor::text, true);
    set local role authenticated;
    begin
      if exists (select 1 from turns where story_id = story) then
        raise exception 'client % read turn moderation metadata', client_actor;
      end if;
    exception when insufficient_privilege then null; end;
    begin
      update turns set moderation_status = 'pass', moderation_reason = 'forged',
        moderation_input_hash = 'forged' where id = target.id;
      get diagnostics affected = row_count;
      if affected <> 0 then raise exception 'client % forged turn completion', client_actor; end if;
    exception when insufficient_privilege then null; end;
    begin
      update turns set status = 'generating' where id = target.id;
      get diagnostics affected = row_count;
      if affected <> 0 then raise exception 'client % bypassed generation prerequisite', client_actor; end if;
    exception when insufficient_privilege then null; end;
    begin
      insert into turns (story_id, turn_number, status, moderation_status)
        values (story, 2, 'failed', 'pass');
      get diagnostics affected = row_count;
      if affected <> 0 then raise exception 'client % inserted forged turn', client_actor; end if;
    exception when insufficient_privilege then null; end;
    -- Submission policies and the new invoker freeze trigger also read turns.
    -- No direct client submission access is assumed to work in this schema.
    begin
      if exists (select 1 from submissions where turn_id = target.id) then
        raise exception 'client % read submissions directly', client_actor;
      end if;
    exception when insufficient_privilege then null; end;
    begin
      update submissions set content = 'forged client content' where turn_id = target.id;
      get diagnostics affected = row_count;
      if affected <> 0 then raise exception 'client % changed submissions directly', client_actor; end if;
    exception when insufficient_privilege then null; end;
    begin
      insert into submissions (turn_id, story_id, user_id, content)
        values (target.id, story, client_actor, 'forged client submission');
      get diagnostics affected = row_count;
      if affected <> 0 then raise exception 'client % inserted submission directly', client_actor; end if;
    exception when insufficient_privilege then null; end;
    reset role;
  end loop;
  if (select jsonb_agg(to_jsonb(s) order by id) from submissions s where turn_id = target.id) is distinct from original_rows then
    raise exception 'client-role checks changed submission rows'; end if;

  denied := false;
  begin perform begin_turn_moderation(target.id, outsider, true);
    exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'nonmember actor allowed'; end if;
  select * into first_claim from begin_turn_moderation(target.id, actor, true);
  if first_claim.status <> 'locked' or first_claim.moderation_claim is null or first_claim.moderation_config is null then
    raise exception 'lock did not capture moderation inputs'; end if;
  frozen := first_claim.moderation_input_hash;
  select * into result from claim_moderated_generation(target.id, actor);
  if result.id is not null then raise exception 'active moderation authorized narration'; end if;
  denied := false;
  begin update submissions set content = 'changed' where turn_id = target.id;
    exception when check_violation then denied := true; end;
  if not denied then raise exception 'frozen content could be edited'; end if;
  denied := false;
  begin insert into submissions (turn_id, story_id, user_id, content) values (target.id, story, actor, 'late arrival');
    exception when check_violation then denied := true; end;
  if not denied then raise exception 'frozen content could be appended'; end if;

  -- Transport/persistence failure stays retryable; old completion cannot overwrite a new attempt.
  select * into result from fail_turn_moderation(target.id, actor, first_claim.moderation_claim);
  if result.status <> 'failed' or result.failure_reason <> 'moderation_pending' or result.moderation_status is not null then
    raise exception 'transport failure was not pending'; end if;
  select * into second_claim from begin_turn_moderation(target.id, actor, false);
  if second_claim.moderation_claim is null or second_claim.moderation_claim = first_claim.moderation_claim then raise exception 'retry claim not exclusive'; end if;
  select * into result from begin_turn_moderation(target.id, actor, false);
  if result.id is not null then raise exception 'second moderator claim allowed'; end if;
  select * into result from complete_turn_moderation(target.id, actor, first_claim.moderation_claim, 'pass', 'stale');
  if result.id is not null then raise exception 'stale commit authorized narration'; end if;
  select * into result from fail_turn_moderation(target.id, actor, first_claim.moderation_claim);
  if result.id is not null then raise exception 'stale error cleared newer claim'; end if;
  select * into result from complete_turn_moderation(target.id, actor, second_claim.moderation_claim, 'flag', 'Safe degraded diagnostic.');
  if result.moderation_status <> 'flag' or result.moderation_input_hash <> frozen then raise exception 'flag completion not recorded'; end if;
  select * into result from claim_moderated_generation(target.id, actor);
  if result.status <> 'generating' then raise exception 'completed flag could not generate'; end if;
  select * into result from claim_moderated_generation(target.id, actor);
  if result.id is not null then raise exception 'duplicate generation claim allowed'; end if;
  update turns set status = 'failed' where id = target.id;
  select * into result from claim_moderated_generation(target.id, actor);
  if result.status <> 'generating' or result.attempt_count <> 2 then raise exception 'completed failed retry refused'; end if;
  if (select jsonb_agg(to_jsonb(s) order by id) from submissions s where turn_id = target.id) is distinct from original_rows then
    raise exception 'failure/retry changed submission rows'; end if;

  -- Existing stuck lock, including null claim and null hash, must recover without a synthetic pass.
  update turns set status = 'locked', moderation_status = null, moderation_input_hash = null where id = target.id;
  select * into result from claim_moderated_generation(target.id, actor);
  if result.id is not null then raise exception 'legacy lock generated without proof'; end if;
  select * into target from turns where id = target.id;
  if target.status <> 'failed' or target.failure_reason <> 'moderation_pending' then raise exception 'legacy lock not recoverable'; end if;
  select * into first_claim from begin_turn_moderation(target.id, actor, false);
  -- An expired moderator cannot commit; a recovery invalidates its token.
  update turns set moderation_claim_until = clock_timestamp() - interval '1 second' where id = target.id;
  select * into result from complete_turn_moderation(target.id, actor, first_claim.moderation_claim, 'pass', 'expired');
  if result.id is not null then raise exception 'expired moderation committed'; end if;
  select * into result from claim_moderated_generation(target.id, actor);
  select * into second_claim from begin_turn_moderation(target.id, actor, false);
  select * into result from complete_turn_moderation(target.id, actor, second_claim.moderation_claim, 'block', 'Outside room rating.');
  if result.status <> 'open' or result.moderation_status <> 'block' then raise exception 'committed block did not reopen'; end if;
  if (select jsonb_agg(to_jsonb(s) order by id) from submissions s where turn_id = target.id) is distinct from original_rows then
    raise exception 'moderation recovery changed submissions'; end if;

  -- Reopened content gets a new hash; stale block proof never permits generation.
  update submissions set content = content || ' revised' where turn_id = target.id;
  select * into first_claim from begin_turn_moderation(target.id, actor, true);
  if first_claim.moderation_input_hash = frozen then raise exception 'content hash did not change'; end if;
  select * into result from complete_turn_moderation(target.id, actor, first_claim.moderation_claim, 'pass', 'Safe.');
  -- A mismatched stored hash must fail even with pass, including failed retries.
  update turns set moderation_input_hash = 'mismatch' where id = target.id;
  select * into result from claim_moderated_generation(target.id, actor);
  if result.id is not null then raise exception 'mismatched hash allowed generation'; end if;
  select * into first_claim from begin_turn_moderation(target.id, actor, false);
  select * into result from complete_turn_moderation(target.id, actor, first_claim.moderation_claim, 'pass', 'Safe.');
  select * into result from claim_moderated_generation(target.id, actor);
  update turns set status = 'validating' where id = target.id;
  select * into chapter from publish_chapter(target.id, 'Parent chapter.');
  select jsonb_agg(to_jsonb(s) order by id) into parent_rows from submissions s where turn_id = target.id;
  select * into child from continue_fight_turn(chapter.id, story);
  if child.status <> 'locked' or child.moderation_status <> 'pass' or child.moderation_source_turn_id <> target.id
    or child.moderation_input_hash <> moderation_submission_hash(child.id) then raise exception 'continuation proof missing'; end if;
  if child.moderation_input_hash <> moderation_submission_hash(target.id) then raise exception 'canonical hash depends on copied row ids'; end if;
  if not exists (select 1 from submissions where turn_id = child.id and take_as_fact) then raise exception 'copy lost take_as_fact'; end if;
  denied := false;
  begin update turns set moderation_source_turn_id = target.id, story_id = other_story where id = child.id;
    exception when foreign_key_violation then denied := true; end;
  if not denied then raise exception 'cross-story source provenance allowed'; end if;
  select * into result from claim_moderated_generation(child.id, actor);
  if result.status <> 'generating' then raise exception 'inherited completion could not generate'; end if;
  update turns set status = 'validating' where id = child.id;
  perform publish_chapter(child.id, 'Resolved child.');
  -- Simulate legacy parent lacking proof; publication and parent rows stay intact.
  update turns set moderation_status = null, moderation_input_hash = null, moderation_config = null where id = target.id;
  select * into child from continue_fight_turn(chapter.id, story);
  if child.status <> 'failed' or child.failure_reason <> 'moderation_pending' then raise exception 'missing parent proof was bypassed'; end if;
  select * into result from claim_moderated_generation(child.id, actor);
  if result.id is not null then raise exception 'unverified child generated'; end if;
  if not exists (select 1 from turns where id = target.id and status = 'published')
    or not exists (select 1 from chapters where id = chapter.id and prose = 'Parent chapter.') then raise exception 'parent publication changed'; end if;
  if (select jsonb_agg(to_jsonb(s) order by id) from submissions s where turn_id = target.id) is distinct from parent_rows then
    raise exception 'continuation changed parent submissions'; end if;
  raise notice 'Moderation completion: grants, RLS, fencing, recovery, hashes, retained rows and continuation provenance OK.';
end;
$$;

-- R1/R2: recovery and both serializations of an edit racing a moderation claim.
do $$
declare
  actor uuid := gen_random_uuid(); outsider uuid := gen_random_uuid(); story uuid := gen_random_uuid();
  target turns; claim turns; result turns; saved_claim uuid; original_hash text; refused boolean;
begin
  insert into auth.users (id, email) values (actor, actor::text || '@recovery.invalid'), (outsider, outsider::text || '@recovery.invalid');
  insert into stories (id, owner_id, title, content_rating) values (story, actor, 'Failed edits', 'teen');
  insert into story_members (story_id, user_id, role) values (story, actor, 'owner');
  insert into turns (story_id, turn_number) values (story, 1) returning * into target;
  insert into submissions (turn_id, story_id, user_id, content) values (target.id, story, actor, 'Original action.');
  select * into claim from begin_turn_moderation(target.id, actor, true);
  select * into result from complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe.');
  original_hash := result.moderation_input_hash;
  update turns set status = 'failed' where id = target.id;
  -- Edit wins the row lock: old proof is cleared in the same statement.
  update submissions set content = 'Edited failed action.' where turn_id = target.id;
  select * into result from turns where id = target.id;
  if result.moderation_status is not null or result.moderation_input_hash is not null
    or result.failure_reason <> 'moderation_pending' then raise exception 'failed edit retained old proof'; end if;
  select * into claim from begin_turn_moderation(target.id, actor, false);
  perform complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Edited action checked.');
  insert into submissions (turn_id, story_id, user_id, content) values (target.id, story, actor, 'Added failed action.');
  select * into result from turns where id = target.id;
  if result.moderation_status is not null or result.moderation_input_hash is not null then
    raise exception 'failed insert retained old proof'; end if;
  select * into claim from begin_turn_moderation(target.id, actor, false);
  if claim.moderation_input_hash is not distinct from original_hash then raise exception 'claim reused pre-edit hash'; end if;
  -- Claim wins the row lock: ordinary UPDATE and INSERT must both fail.
  saved_claim := claim.moderation_claim;
  refused := false;
  begin update submissions set content = 'Racing edit.' where turn_id = target.id;
    exception when check_violation then refused := true; end;
  if not refused then raise exception 'edit raced past live moderation claim'; end if;
  refused := false;
  begin insert into submissions (turn_id, story_id, user_id, content) values (target.id, story, actor, 'Racing insert.');
    exception when check_violation then refused := true; end;
  if not refused then raise exception 'insert raced past live moderation claim'; end if;
  if (select moderation_claim from turns where id = target.id) is distinct from saved_claim then raise exception 'edit cancelled live claim'; end if;
  select * into result from complete_turn_moderation(target.id, actor, saved_claim, 'pass', 'Edited inputs checked.');
  select * into result from claim_moderated_generation(target.id, actor);
  if result.status is distinct from 'generating' then raise exception 'edited failed turn could not retry'; end if;
  refused := false;
  begin update submissions set content = 'Edit during generation.' where turn_id = target.id;
    exception when check_violation then refused := true; end;
  if not refused then raise exception 'generation claim allowed editing'; end if;

  -- Expired claims do not prevent edits; their late completions are fenced out.
  update turns set status = 'failed' where id = target.id;
  select * into claim from begin_turn_moderation(target.id, actor, false);
  update turns set moderation_claim_until = clock_timestamp() - interval '1 second' where id = target.id;
  update submissions set content = content || ' after lease' where turn_id = target.id;
  select * into result from complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Late.');
  if result.id is not null then raise exception 'pre-edit expired moderator committed'; end if;

  -- Actual recovery entry RPC: no live claim => pending; live claim => no mutation.
  update turns set status = 'locked' where id = target.id;
  refused := false;
  begin perform recover_turn_moderation(target.id, outsider);
    exception when insufficient_privilege then refused := true; end;
  if not refused then raise exception 'nonmember recovered moderation'; end if;
  select * into result from recover_turn_moderation(target.id, actor);
  if result.status is distinct from 'failed' or result.failure_reason is distinct from 'moderation_pending' then
    raise exception 'legacy lock recovery failed'; end if;
  select * into claim from begin_turn_moderation(target.id, actor, false);
  update turns set status = 'locked' where id = target.id;
  select * into result from recover_turn_moderation(target.id, actor);
  if result.id is not null or (select moderation_claim from turns where id = target.id) is distinct from claim.moderation_claim then
    raise exception 'recovery cancelled live moderator'; end if;
  update turns set moderation_claim_until = clock_timestamp() - interval '1 second' where id = target.id;
  select * into result from recover_turn_moderation(target.id, actor);
  if result.status is distinct from 'failed' or result.moderation_claim is not null then raise exception 'expired lock not recovered'; end if;
  select * into result from complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Late after recovery.');
  if result.id is not null then raise exception 'recovered stale moderator committed'; end if;
  raise notice 'Moderation follow-ups: failed edits, claim serialization and locked recovery OK.';
end;
$$;

-- R6 translation replay: seed old-definition proofs after the migration, then
-- exercise its same UPDATE projection/predicate with protection still enabled.
do $$
declare
  actor uuid := gen_random_uuid(); story uuid := gen_random_uuid(); matched turns; unmatched turns;
  original_match jsonb; original_unmatched jsonb; expected text; old_hash text;
begin
  insert into auth.users (id, email) values (actor, actor::text || '@translation.invalid');
  insert into stories (id, owner_id, title, content_rating) values (story, actor, 'Hash translation', 'teen');
  insert into story_members (story_id, user_id, role) values (story, actor, 'owner');
  insert into turns (story_id, turn_number) values (story, 1) returning * into matched;
  insert into submissions (turn_id, story_id, user_id, content) values (matched.id, story, actor, 'Matching proof.');
  select encode(sha256(convert_to(coalesce(jsonb_agg(payload order by payload::text), '[]'::jsonb)::text, 'UTF8')), 'hex')
    into old_hash from (select jsonb_build_array(entity_id, user_id, content, proposals, take_as_fact) as payload
    from submissions where turn_id = matched.id) frozen;
  update turns set status = 'published', moderation_status = 'pass', moderation_input_hash = old_hash,
    moderation_config = '{"content_rating":"teen","model_config":null}' where id = matched.id;
  insert into turns (story_id, turn_number) values (story, 2) returning * into unmatched;
  insert into submissions (turn_id, story_id, user_id, content) values (unmatched.id, story, actor, 'Unmatched proof.');
  update turns set status = 'published', moderation_status = 'pass', moderation_input_hash = 'unmatched-old-proof'
    where id = unmatched.id;
  select to_jsonb(t) into original_match from turns t where id = matched.id;
  select to_jsonb(t) into original_unmatched from turns t where id = unmatched.id;
  expected := moderation_submission_hash(matched.id);
  if expected = old_hash then raise exception 'translation fixture did not change hash definition'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'turns'::regclass
    and tgname = 'turns_moderation_protection' and tgenabled = 'O') then raise exception 'translation protection disabled'; end if;
  alter table turns disable trigger turns_touch_updated_at;
  update turns t set moderation_input_hash = (
    select encode(sha256(convert_to(coalesce(jsonb_agg(payload order by payload::text), '[]'::jsonb)::text, 'UTF8')), 'hex')
    from (select jsonb_build_array(content, proposals, take_as_fact) as payload from submissions where turn_id = t.id) intent
  ) where t.id in (matched.id, unmatched.id) and t.moderation_input_hash = (
    select encode(sha256(convert_to(coalesce(jsonb_agg(payload order by payload::text), '[]'::jsonb)::text, 'UTF8')), 'hex')
    from (select jsonb_build_array(entity_id, user_id, content, proposals, take_as_fact) as payload
      from submissions where turn_id = t.id) frozen
  );
  alter table turns enable trigger turns_touch_updated_at;
  if not exists (select 1 from turns t where id = matched.id and moderation_input_hash = expected
    and to_jsonb(t) - 'moderation_input_hash' = original_match - 'moderation_input_hash') then
    raise exception 'matching proof translation changed extra fields or failed'; end if;
  if (select to_jsonb(t) from turns t where id = unmatched.id) is distinct from original_unmatched then
    raise exception 'translation changed unmatched proof'; end if;
  raise notice 'Moderation hash translation: matching proof changes only its hash; unmatched proof untouched; protection active OK.';
end;
$$;

-- R3/R6: real FK deletes preserve intent AND the entire turn in every status.
do $$
declare
  actor uuid := gen_random_uuid(); author uuid; story uuid; entity uuid; desired text;
  target turns; claim turns; result turns; snapshot jsonb; intent jsonb; chapter chapters;
  refused boolean;
begin
  insert into auth.users (id, email) values (actor, actor::text || '@maintenance.invalid');
  foreach desired in array array['published', 'failed', 'locked', 'locked_live', 'generating', 'validating', 'open'] loop
    author := gen_random_uuid(); story := gen_random_uuid(); entity := gen_random_uuid();
    insert into auth.users (id, email) values (author, author::text || '@maintenance.invalid');
    insert into stories (id, owner_id, title, content_rating) values (story, actor, 'FK maintenance ' || desired, 'teen');
    insert into story_members (story_id, user_id, role) values (story, actor, 'owner');
    insert into entities (id, story_id, type, name, data) values (entity, story, 'character', 'Detached actor', '{}'::jsonb);
    insert into turns (story_id, turn_number) values (story, 1) returning * into target;
    insert into submissions (turn_id, story_id, user_id, entity_id, content, proposals)
      values (target.id, story, author, entity, 'Keep this intent.', '{"text":"Keep the proposal."}');
    if desired <> 'open' then
      select * into claim from begin_turn_moderation(target.id, actor, true);
      if desired <> 'locked_live' then
        perform complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe.');
      end if;
    end if;
    if desired in ('published', 'generating', 'validating') then perform claim_moderated_generation(target.id, actor); end if;
    if desired in ('published', 'validating') then update turns set status = 'validating' where id = target.id; end if;
    if desired = 'published' then select * into chapter from publish_chapter(target.id, 'Published intent.'); end if;
    if desired = 'failed' then update turns set status = 'failed' where id = target.id; end if;
    select to_jsonb(t) into snapshot from turns t where id = target.id;
    select to_jsonb(s) - 'user_id' - 'entity_id' - 'updated_at' into intent from submissions s where turn_id = target.id;
    if desired not in ('failed', 'open') then
      refused := false;
      begin update submissions set user_id = null, content = 'Changed intent.' where turn_id = target.id;
        exception when check_violation then refused := true; end;
      if not refused then raise exception 'maintenance bypassed content freeze for %', desired; end if;
    end if;
    delete from auth.users where id = author;
    if not exists (select 1 from submissions where turn_id = target.id and user_id is null and entity_id = entity) then
      raise exception 'account FK anonymization failed for %', desired; end if;
    if (select to_jsonb(t) from turns t where id = target.id) is distinct from snapshot then
      raise exception 'account maintenance changed turn row for %', desired; end if;
    delete from entities where id = entity;
    if not exists (select 1 from submissions s where turn_id = target.id and user_id is null and entity_id is null
      and (to_jsonb(s) - 'user_id' - 'entity_id' - 'updated_at') = intent) then
      raise exception 'entity FK deletion changed intent or removed submission for %', desired; end if;
    if (select to_jsonb(t) from turns t where id = target.id) is distinct from snapshot then
      raise exception 'entity maintenance changed turn row for %', desired; end if;

    if desired = 'published' then
      if not exists (select 1 from chapters where id = chapter.id and turn_id = target.id) then
        raise exception 'maintenance altered published chapter'; end if;
    else
      if desired = 'locked_live' then
        -- Same live token completes on the same intent, without a new claim.
        select * into result from complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe after detach.');
        if result.moderation_status is distinct from 'pass' then raise exception 'maintenance broke in-flight moderation'; end if;
      elsif desired = 'open' then
        select * into claim from begin_turn_moderation(target.id, actor, true);
        perform complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe.');
      end if;
      if desired in ('locked', 'failed', 'locked_live', 'open') then
        -- Existing completed proof is sufficient; no recovery/re-moderation.
        select * into result from claim_moderated_generation(target.id, actor);
        if result.status is distinct from 'generating' then raise exception 'detached proof could not generate for %', desired; end if;
      end if;
      -- Resume the normal application forward step, never force failed or
      -- replace the recorded proof. Already-validating workers publish directly.
      if desired <> 'validating' then
        update turns set status = 'validating' where id = target.id and status = 'generating';
      end if;
      select * into chapter from publish_chapter(target.id, 'Published intent.');
    end if;
    select * into result from turns where id = target.id;
    if result.status is distinct from 'published' or result.moderation_status is distinct from 'pass'
      or result.moderation_input_hash is distinct from moderation_submission_hash(target.id) then
      raise exception 'detached worker published without matching proof for %', desired; end if;
  end loop;
  raise notice 'Moderation follow-ups: attribution maintenance preserves every turn field, live completion and publication proof OK.';
end;
$$;

-- R4: deleting lineage never owns or cascades to the independently published child.
do $$
declare
  actor uuid := gen_random_uuid(); story uuid; target turns; claim turns; child turns;
  parent_chapter chapters; child_chapter chapters; expected_child jsonb; expected_submissions jsonb; purge boolean;
begin
  insert into auth.users (id, email) values (actor, actor::text || '@lineage.invalid');
  foreach purge in array array[true, false] loop
    story := gen_random_uuid();
    insert into stories (id, owner_id, title, content_rating) values (story, actor, 'Non-owning lineage', 'teen');
    insert into story_members (story_id, user_id, role) values (story, actor, 'owner');
    insert into turns (story_id, turn_number, mode) values (story, 1, 'action') returning * into target;
    insert into submissions (turn_id, story_id, user_id, content) values (target.id, story, actor, 'Shared action.');
    select * into claim from begin_turn_moderation(target.id, actor, true);
    perform complete_turn_moderation(target.id, actor, claim.moderation_claim, 'pass', 'Safe.');
    perform claim_moderated_generation(target.id, actor);
    update turns set status = 'validating' where id = target.id;
    select * into parent_chapter from publish_chapter(target.id, 'Parent.');
    select * into child from continue_fight_turn(parent_chapter.id, story);
    perform claim_moderated_generation(child.id, actor);
    update turns set status = 'validating' where id = child.id;
    select * into child_chapter from publish_chapter(child.id, 'Child.');
    select to_jsonb(t) - 'updated_at' - 'moderation_source_turn_id' - 'continues_chapter_id' into expected_child from turns t where id = child.id;
    select jsonb_agg(to_jsonb(s) order by id) into expected_submissions from submissions s where turn_id = child.id;
    if purge then
      perform archive_chapter(parent_chapter.id, actor);
      perform delete_chapter(parent_chapter.id, actor);
    else
      -- Create an orphan by removing its chapter, then exercise direct turn deletion.
      delete from chapters where id = parent_chapter.id;
      delete from turns where id = target.id;
    end if;
    if exists (select 1 from turns where id = target.id) then raise exception 'parent turn cleanup failed'; end if;
    if not exists (select 1 from turns t where id = child.id and story_id = story and status = 'published'
      and moderation_source_turn_id is null and continues_chapter_id is null
      and (to_jsonb(t) - 'updated_at' - 'moderation_source_turn_id' - 'continues_chapter_id') = expected_child) then
      raise exception 'parent deletion changed child outcome/hash/story or deleted it'; end if;
    if (select jsonb_agg(to_jsonb(s) order by id) from submissions s where turn_id = child.id) is distinct from expected_submissions then
      raise exception 'parent deletion changed child submissions'; end if;
    if not exists (select 1 from chapters where id = child_chapter.id and turn_id = child.id and prose = 'Child.') then
      raise exception 'parent deletion broke child chapter link'; end if;
  end loop;
  raise notice 'Moderation follow-ups: parent chapter purge and orphan turn deletion preserve child lineage OK.';
end;
$$;
rollback;
