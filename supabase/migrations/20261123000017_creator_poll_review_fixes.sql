-- Review round 3 fixes: poll-origin source detach, vote validation and tally,
-- token hash column privileges. No begin/commit: the CLI wraps the file.

-- Finding 1: detaching the source is allowed only after the poll row is gone.
create or replace function guard_poll_submission() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.source_creator_poll_id is not null and not exists (
      select 1 from creator_polls p where p.id = new.source_creator_poll_id
        and (p.story_id, p.turn_id, p.entity_id, p.creator_id) =
            (new.story_id, new.turn_id, new.entity_id, new.user_id)
        and p.status = 'closed' and p.submission_id is null
        and new.proposals = jsonb_build_object('text', new.content) and not new.take_as_fact
    ) then raise exception 'poll submission provenance refused' using errcode = '23514'; end if;
    return new;
  end if;
  if (to_jsonb(new) - 'user_id' - 'entity_id' - 'source_creator_poll_id') =
     (to_jsonb(old) - 'user_id' - 'entity_id' - 'source_creator_poll_id')
     and (new.user_id is not distinct from old.user_id or new.user_id is null)
     and (new.entity_id is not distinct from old.entity_id or new.entity_id is null)
     -- The source may only be cleared once its poll is gone (the set-null action
     -- runs after the poll row is deleted); while the poll exists it is immutable.
     and (new.source_creator_poll_id is not distinct from old.source_creator_poll_id
       or (new.source_creator_poll_id is null
         and not exists (select 1 from creator_polls p where p.id = old.source_creator_poll_id)))
     and (new.user_id, new.entity_id, new.source_creator_poll_id) is distinct from
         (old.user_id, old.entity_id, old.source_creator_poll_id) then return new; end if;
  if old.source_creator_poll_id is not null or new.source_creator_poll_id is distinct from old.source_creator_poll_id then
    raise exception 'poll-origin submissions are immutable' using errcode = '23514'; end if;
  return new;
end;
$$;

-- Finding 2a: votes are accepted only on an open poll before its deadline, for a
-- known option, and never changed afterwards (first vote wins).
create function guard_creator_vote() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  if tg_op = 'UPDATE' then
    raise exception 'votes cannot be changed' using errcode = '23514'; end if;
  select * into p from creator_polls where id = new.poll_id for share;
  if not found or p.status <> 'open' or p.closes_at is null or clock_timestamp() >= p.closes_at then
    raise exception 'poll is not accepting votes' using errcode = '23514'; end if;
  if not exists (select 1 from jsonb_array_elements(p.options) o where o->>'id' = new.option_id) then
    raise exception 'unknown poll option' using errcode = '23514'; end if;
  return new;
end;
$$;
create trigger creator_poll_votes_guard before insert or update on creator_poll_votes
  for each row execute function guard_creator_vote();
revoke all on function guard_creator_vote() from public, anon, authenticated;
grant execute on function guard_creator_vote() to service_role;

-- Finding 2b: the lazy-close tally counts only votes cast before the deadline.
create or replace function confirm_creator_poll(p_poll_id uuid, p_actor_id uuid, p_entity_id uuid, p_content text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare poll creator_polls; saved submissions; tally jsonb; winner text;
begin
  select * into poll from creator_polls where id = p_poll_id for update;
  if not found then return jsonb_build_object('outcome','refused_actor'); end if;
  -- Hold capability, membership and control stable through acceptance.
  if p_actor_id is distinct from poll.creator_id then return jsonb_build_object('outcome','refused_actor'); end if;
  perform 1 from profiles where id = p_actor_id and creator_enabled for share;
  if not found then return jsonb_build_object('outcome','refused_actor'); end if;
  perform 1 from story_members where story_id = poll.story_id and user_id = p_actor_id
    and role in ('owner','gm','player') for share;
  if not found then return jsonb_build_object('outcome','refused_actor'); end if;
  perform 1 from entities where id = poll.entity_id and story_id = poll.story_id and controlled_by = p_actor_id for share;
  if not found then return jsonb_build_object('outcome','refused_actor'); end if;
  if p_entity_id is distinct from poll.entity_id then return jsonb_build_object('outcome','conflict'); end if;
  perform 1 from turns where id = poll.turn_id and story_id = poll.story_id;
  if not found then return jsonb_build_object('outcome','refused_poll'); end if;
  if p_content is null or length(btrim(p_content)) = 0 then return jsonb_build_object('outcome','invalid_content'); end if;

  select * into saved from submissions where source_creator_poll_id = poll.id;
  if found then
    if saved.content is distinct from p_content or saved.entity_id is distinct from p_entity_id then
      return jsonb_build_object('outcome','conflict'); end if;
    return jsonb_build_object('outcome','repeat','submission',to_jsonb(saved));
  end if;
  if poll.submission_id is not null then return jsonb_build_object('outcome','conflict'); end if;

  if poll.status = 'open' and poll.closes_at <= clock_timestamp() then
    select jsonb_object_agg(option_id, n) into tally from (
      select o->>'id' option_id, count(v.poll_id) n from jsonb_array_elements(poll.options) o
      left join creator_poll_votes v on v.poll_id = poll.id and v.option_id = o->>'id'
        and v.created_at < poll.closes_at group by o->>'id'
    ) counts;
    select key into winner from jsonb_each_text(tally)
      where value::bigint > 0 and value::bigint = (select max(value::bigint) from jsonb_each_text(tally));
    if (select count(*) from jsonb_each_text(tally) where value::bigint = (tally->>winner)::bigint) <> 1 then winner := null; end if;
    update creator_polls set status = 'closed', counts = tally, winning_option = winner, closed_at = clock_timestamp()
      where id = poll.id returning * into poll;
  end if;
  if poll.status <> 'closed' then return jsonb_build_object('outcome','refused_poll'); end if;

  begin
    -- The existing submissions_freeze trigger owns turn locking/state checks
    -- and failed-turn moderation invalidation. Do not duplicate that logic.
    insert into submissions (story_id, turn_id, user_id, entity_id, content, proposals, take_as_fact, source_creator_poll_id)
      values (poll.story_id, poll.turn_id, p_actor_id, p_entity_id, p_content, jsonb_build_object('text',p_content), false, poll.id)
      returning * into saved;
  exception when check_violation then
    if sqlerrm = 'submissions are frozen' then return jsonb_build_object('outcome','refused_state'); end if;
    raise;
  end;
  update creator_polls set submission_id = saved.id where id = poll.id;
  return jsonb_build_object('outcome','success','submission',to_jsonb(saved));
end;
$$;

-- Finding 3: signed-in users cannot read token hashes. A table-level grant
-- overrides column revokes, so revoke it and grant the other columns.
revoke select on creator_viewer_links from authenticated;
grant select (story_id, creator_id, created_at, rotated_at, revoked_at,
  overlay_rotated_at, overlay_revoked_at) on creator_viewer_links to authenticated;
