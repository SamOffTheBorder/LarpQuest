-- Frozen proof and fenced recovery. Existing published turns are not rewritten.
begin;

alter table turns
  add column moderation_input_hash text,
  add column moderation_source_turn_id uuid,
  add column moderation_config jsonb,
  add column moderation_claim uuid,
  add column moderation_claim_until timestamptz,
  add constraint turns_story_id_id_key unique (story_id, id),
  add constraint turns_moderation_source_fkey foreign key (story_id, moderation_source_turn_id)
    references turns(story_id, id) on delete cascade;
-- turns already has story_members-gated RLS; no new table or client policy.

create function moderation_submission_hash(p_turn_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(coalesce(jsonb_agg(payload order by payload::text), '[]'::jsonb)::text, 'UTF8')), 'hex')
  from (select jsonb_build_array(entity_id, user_id, content, proposals, take_as_fact) as payload
        from submissions where turn_id = p_turn_id) frozen;
$$;

-- Serialize submission writes with lock/recovery, including service-role writes.
create function guard_frozen_submission() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare target turns;
begin
  if tg_op = 'UPDATE' and (new.turn_id, new.story_id) is distinct from (old.turn_id, old.story_id) then
    raise exception 'submission provenance is immutable' using errcode = '23514';
  end if;
  select * into target from turns where id = new.turn_id for update;
  if not found or target.status <> 'open' or target.story_id <> new.story_id then
    raise exception 'submissions are frozen' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger submissions_freeze before insert or update on submissions
for each row execute function guard_frozen_submission();

create function guard_moderation_completion() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare trusted boolean;
begin
  trusted := current_user in ('service_role', pg_get_userbyid((select proowner from pg_proc
    where oid = 'public.begin_turn_moderation(uuid,uuid,boolean)'::regprocedure)));
  if not trusted then
    if tg_op = 'INSERT' then
      if new.status <> 'open' or new.moderation_status is not null or new.moderation_reason is not null
        or new.moderation_input_hash is not null or new.moderation_source_turn_id is not null
        or new.moderation_config is not null or new.moderation_claim is not null or new.moderation_claim_until is not null then
        raise exception 'moderation metadata is server controlled' using errcode = '42501';
      end if;
    elsif (new.status, new.moderation_status, new.moderation_reason, new.moderation_input_hash,
      new.moderation_source_turn_id, new.moderation_config, new.moderation_claim, new.moderation_claim_until,
      new.story_id, new.id) is distinct from
      (old.status, old.moderation_status, old.moderation_reason, old.moderation_input_hash,
      old.moderation_source_turn_id, old.moderation_config, old.moderation_claim, old.moderation_claim_until,
      old.story_id, old.id) then
      raise exception 'moderation metadata is server controlled' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if old.status in ('locked', 'failed') and new.status = 'generating' and
      (new.moderation_status is null or new.moderation_status not in ('pass', 'flag') or
       new.moderation_input_hash is distinct from moderation_submission_hash(new.id) or new.moderation_claim is not null) then
      raise exception 'moderation_pending' using errcode = '23514';
    end if;
    if old.status in ('locked', 'failed') and new.status = 'open' and
      (new.moderation_status is distinct from 'block' or
       new.moderation_input_hash is distinct from moderation_submission_hash(new.id)) then
      raise exception 'only a committed block can reopen a frozen turn' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create function begin_turn_moderation(p_turn_id uuid, p_actor_id uuid, p_lock boolean default false)
returns turns language plpgsql security definer set search_path = public, pg_temp as $$
declare target turns; frozen text; captured jsonb;
begin
  select * into target from turns where id = p_turn_id for update;
  if not found or not exists (select 1 from story_members where story_id = target.story_id and user_id = p_actor_id) then
    raise exception 'moderation actor refused' using errcode = '42501';
  end if;
  if (p_lock and target.status <> 'open') or (not p_lock and target.status <> 'failed') then return null; end if;
  if target.moderation_claim is not null and target.moderation_claim_until > clock_timestamp() then return null; end if;
  frozen := moderation_submission_hash(target.id);
  if p_lock and not exists (select 1 from submissions where turn_id = target.id) then
    raise exception 'cannot lock with no submissions' using errcode = '23514';
  end if;
  captured := target.moderation_config;
  if p_lock or captured is null or target.moderation_input_hash is distinct from frozen then
    select jsonb_build_object('content_rating', content_rating, 'model_config', model_config)
      into captured from stories where id = target.story_id;
  end if;
  update turns set status = case when p_lock then 'locked' else 'failed' end,
    moderation_input_hash = frozen, moderation_config = captured, moderation_source_turn_id = null,
    moderation_status = null, moderation_reason = null, failure_reason = 'moderation_pending',
    moderation_claim = gen_random_uuid(), moderation_claim_until = clock_timestamp() + interval '5 minutes'
    where id = target.id returning * into target;
  return target;
end;
$$;

create function complete_turn_moderation(p_turn_id uuid, p_actor_id uuid, p_claim uuid, p_verdict text, p_reason text)
returns turns language plpgsql security definer set search_path = public, pg_temp as $$
declare target turns;
begin
  select * into target from turns where id = p_turn_id for update;
  if not found or not exists (select 1 from story_members where story_id = target.story_id and user_id = p_actor_id) then
    raise exception 'moderation actor refused' using errcode = '42501';
  end if;
  if p_verdict is null or p_verdict not in ('pass', 'flag', 'block') then raise exception 'invalid moderation verdict'; end if;
  if target.status not in ('locked', 'failed') or p_claim is null or target.moderation_claim is distinct from p_claim
    or target.moderation_claim_until <= clock_timestamp()
    or target.moderation_input_hash is distinct from moderation_submission_hash(target.id) then return null; end if;
  update turns set moderation_status = p_verdict, moderation_reason = left(p_reason, 600),
    status = case when p_verdict = 'block' then 'open' else status end,
    failure_reason = null, moderation_claim = null, moderation_claim_until = null
    where id = target.id returning * into target;
  return target;
end;
$$;

create function fail_turn_moderation(p_turn_id uuid, p_actor_id uuid, p_claim uuid)
returns turns language plpgsql security definer set search_path = public, pg_temp as $$
declare target turns;
begin
  select * into target from turns where id = p_turn_id for update;
  if not found or not exists (select 1 from story_members where story_id = target.story_id and user_id = p_actor_id) then
    raise exception 'moderation actor refused' using errcode = '42501';
  end if;
  if target.status not in ('locked', 'failed') or p_claim is null or target.moderation_claim is distinct from p_claim then return null; end if;
  update turns set status = 'failed', failure_reason = 'moderation_pending', moderation_status = null,
    moderation_reason = null, moderation_claim = null, moderation_claim_until = null
    where id = target.id returning * into target;
  return target;
end;
$$;

create function claim_moderated_generation(p_turn_id uuid, p_actor_id uuid)
returns turns language plpgsql security definer set search_path = public, pg_temp as $$
declare target turns;
begin
  select * into target from turns where id = p_turn_id for update;
  if not found or not exists (select 1 from story_members where story_id = target.story_id and user_id = p_actor_id) then
    raise exception 'generation actor refused' using errcode = '42501';
  end if;
  if target.status not in ('locked', 'failed') then return null; end if;
  if target.moderation_claim is not null and target.moderation_claim_until > clock_timestamp() then return null; end if;
  if target.moderation_status is null or target.moderation_status not in ('pass', 'flag')
    or target.moderation_input_hash is distinct from moderation_submission_hash(target.id) then
    update turns set status = 'failed', failure_reason = 'moderation_pending',
      moderation_status = null, moderation_reason = null, moderation_claim = null, moderation_claim_until = null
      where id = target.id;
    return null;
  end if;
  update turns set status = 'generating', attempt_count = attempt_count + 1,
    moderation_claim = null, moderation_claim_until = null, failure_reason = null
    where id = target.id returning * into target;
  return target;
end;
$$;

create trigger turns_moderation_protection before insert or update on turns
for each row execute function guard_moderation_completion();

create or replace function continue_fight_turn(p_chapter_id uuid, p_story_id uuid)
returns turns language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare origin chapters; parent turns; created turns; copied_hash text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_story_id::text, 0));
  select * into origin from chapters where id = p_chapter_id and story_id = p_story_id;
  if not found then raise exception 'chapter not found' using errcode = 'no_data_found'; end if;
  select * into parent from turns where id = origin.turn_id and story_id = p_story_id for update;
  if not found or parent.status <> 'published' or not exists (
    select 1 from stories s join story_members m on m.story_id = s.id and m.user_id = s.owner_id
    where s.id = p_story_id) then raise exception 'continuation provenance refused' using errcode = '42501'; end if;
  if exists (select 1 from turns where story_id = p_story_id and status <> 'published') then
    raise exception 'story already has a live turn' using errcode = 'unique_violation';
  end if;
  insert into turns (story_id, turn_number, mode, status, continues_chapter_id)
    select p_story_id, coalesce(max(turn_number), 0) + 1, origin.turn_mode, 'open', p_chapter_id
    from turns where story_id = p_story_id returning * into created;
  insert into submissions (turn_id, story_id, entity_id, user_id, content, proposals, take_as_fact)
    select created.id, story_id, entity_id, user_id, content, proposals, take_as_fact from submissions where turn_id = parent.id;
  copied_hash := moderation_submission_hash(created.id);
  if parent.moderation_status in ('pass', 'flag') and parent.moderation_input_hash = copied_hash
    and parent.moderation_input_hash = moderation_submission_hash(parent.id) and parent.moderation_config is not null then
    update turns set status = 'locked', moderation_status = parent.moderation_status,
      moderation_reason = parent.moderation_reason, moderation_input_hash = copied_hash,
      moderation_config = parent.moderation_config, moderation_source_turn_id = parent.id
      where id = created.id returning * into created;
  else
    update turns set status = 'failed', failure_reason = 'moderation_pending'
      where id = created.id returning * into created;
  end if;
  return created;
end;
$$;

revoke all on function moderation_submission_hash(uuid), guard_frozen_submission(), guard_moderation_completion(),
  begin_turn_moderation(uuid,uuid,boolean), complete_turn_moderation(uuid,uuid,uuid,text,text),
  fail_turn_moderation(uuid,uuid,uuid), claim_moderated_generation(uuid,uuid), continue_fight_turn(uuid,uuid)
  from public, anon, authenticated;
grant execute on function moderation_submission_hash(uuid), begin_turn_moderation(uuid,uuid,boolean),
  complete_turn_moderation(uuid,uuid,uuid,text,text), fail_turn_moderation(uuid,uuid,uuid),
  claim_moderated_generation(uuid,uuid), continue_fight_turn(uuid,uuid) to service_role;
commit;
