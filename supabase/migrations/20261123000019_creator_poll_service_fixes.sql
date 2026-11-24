-- Creator mode part 3, round 2: fixes from review 1 (F1 to F11). No new table.
-- No begin/commit: the CLI wraps the file. Migration 20261123000018 is applied and
-- untouched; every changed function is dropped by its old signature here (when the
-- parameters change) or replaced in place (same parameters), so no old overload
-- remains. Every function keeps security definer, search_path = public, pg_temp,
-- execute revoked from public, anon and authenticated, and granted to service_role.
--
-- Result key sets (asserted in supabase/tests/creator_poll_services.sql, parsed
-- by apps/web/src/lib/creator/polls.ts):
--   public poll   : id, status, title, options, tallies, require_sign_in, closes_at, server_time
--   creator poll  : the public keys plus creator_id, story_id, turn_id, entity_id,
--                   winning_option, submission_id
--   vote result   : outcome, plus the public poll for success, repeat, conflict and closed

drop function open_creator_poll(uuid, uuid, integer, boolean);
drop function cast_creator_poll_vote(uuid, uuid, uuid, text, text);
drop function close_creator_poll(uuid, uuid);
drop function cancel_creator_poll(uuid, uuid);
drop function read_creator_poll_for_creator(uuid, uuid);
drop function revoke_creator_link_token(uuid, uuid, text);

-- F2: a poll is found only inside the given story and for the given creator. A
-- null story matches nothing, so no caller can act on a poll id alone.
create or replace function creator_poll_lock(p_poll_id uuid, p_story_id uuid, p_creator_id uuid)
returns creator_polls language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  select * into p from creator_polls where id = p_poll_id and creator_id = p_creator_id
    and story_id = p_story_id;
  if not found then return null; end if;
  return creator_settle_poll(p_poll_id);
end;
$$;

-- F7: would creator_settle_poll change this poll? Reads without any row lock, so
-- a snapshot of a poll that needs no change writes nothing and blocks nobody.
create function creator_poll_needs_change(p_poll creator_polls)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare turn_status text;
begin
  if p_poll.status not in ('draft','open') then return false; end if;
  select status into turn_status from turns where id = p_poll.turn_id and story_id = p_poll.story_id;
  if turn_status is null or turn_status = 'published' then return true; end if;
  if not creator_is_active(p_poll.story_id, p_poll.creator_id, false) then return true; end if;
  if not exists (select 1 from entities where id = p_poll.entity_id and story_id = p_poll.story_id
      and controlled_by = p_poll.creator_id) then return true; end if;
  return p_poll.status = 'open' and p_poll.closes_at <= clock_timestamp();
end;
$$;

-- F9: a revoked hash is "unknown", exactly like a never-issued or rotated one.
create or replace function resolve_creator_link_token(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare l creator_viewer_links; kind text; live boolean;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('outcome','unknown','current',false); end if;
  select * into l from creator_viewer_links
    where viewer_token_hash = p_token_hash or overlay_token_hash = p_token_hash;
  if not found then return jsonb_build_object('outcome','unknown','current',false); end if;
  if l.viewer_token_hash = p_token_hash then kind := 'viewer'; live := l.revoked_at is null;
  else kind := 'overlay'; live := l.overlay_revoked_at is null; end if;
  if not live then return jsonb_build_object('outcome','unknown','current',false); end if;
  return jsonb_build_object('outcome','ok','story_id',l.story_id,'creator_id',l.creator_id,
    'kind',kind,'current',creator_is_active(l.story_id, l.creator_id, false));
end;
$$;

-- F11: the actor must be the creator the link belongs to. The creator need not
-- still be active, so someone who lost the flag can still revoke their links.
create function revoke_creator_link_token(p_story_id uuid, p_creator_id uuid, p_kind text, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare l creator_viewer_links; already boolean;
begin
  if p_kind is null or p_kind not in ('viewer','overlay') then return jsonb_build_object('outcome','invalid_kind'); end if;
  if p_actor_id is null or p_actor_id is distinct from p_creator_id then
    return jsonb_build_object('outcome','refused_actor'); end if;
  select * into l from creator_viewer_links where story_id = p_story_id and creator_id = p_creator_id for update;
  if not found then return jsonb_build_object('outcome','not_found'); end if;
  if p_kind = 'viewer' then
    already := l.revoked_at is not null;
    if not already then update creator_viewer_links set revoked_at = clock_timestamp()
      where story_id = p_story_id and creator_id = p_creator_id; end if;
  else
    already := l.overlay_revoked_at is not null;
    if not already then update creator_viewer_links set overlay_revoked_at = clock_timestamp()
      where story_id = p_story_id and creator_id = p_creator_id; end if;
  end if;
  if already then return jsonb_build_object('outcome','repeat','kind',p_kind); end if;
  return jsonb_build_object('outcome','success','kind',p_kind);
end;
$$;

-- F2 and F5. Story scoped. Before the conflict check, every expired open poll of
-- this creator for the same turn and entity is settled (closed), so an expired
-- poll never blocks a new one.
create function open_creator_poll(p_poll_id uuid, p_story_id uuid, p_actor_id uuid,
  p_duration_seconds integer, p_require_sign_in boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; turn_status text; started timestamptz; sibling record;
begin
  p := creator_poll_lock(p_poll_id, p_story_id, p_actor_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  if p.status <> 'draft' then
    return jsonb_build_object('outcome', creator_poll_state_outcome(p), 'poll', creator_poll_json(p, false)); end if;
  select status into turn_status from turns where id = p.turn_id and story_id = p.story_id;
  if turn_status in ('locked','generating','validating','published') then
    return jsonb_build_object('outcome','refused_state','poll',creator_poll_json(p, false)); end if;
  if p_duration_seconds is null or p_duration_seconds < 15 or p_duration_seconds > 1800 then
    return jsonb_build_object('outcome','invalid_duration'); end if;
  for sibling in select id from creator_polls
      where creator_id = p.creator_id and turn_id = p.turn_id and entity_id = p.entity_id
        and status = 'open' and closes_at <= clock_timestamp() and id <> p.id order by id loop
    perform creator_settle_poll(sibling.id);
  end loop;
  started := clock_timestamp();
  begin
    update creator_polls set status = 'open', opened_at = started,
      closes_at = started + make_interval(secs => p_duration_seconds),
      require_sign_in = coalesce(p_require_sign_in, false)
      where id = p.id returning * into p;
  exception
    when unique_violation then return jsonb_build_object('outcome','conflict');
    when check_violation then return jsonb_build_object('outcome','invalid_poll');
  end;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false));
end;
$$;

-- F3 and F8. p_signed_in says the caller validated a signed-in user. A poll that
-- requires sign-in refuses an unsigned voter. A unique-key collision on the insert
-- (a concurrent vote with the same digest) is answered from the stored row.
create function cast_creator_poll_vote(p_poll_id uuid, p_story_id uuid, p_creator_id uuid,
  p_voter_digest text, p_option_id text, p_signed_in boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; existing text;
begin
  if p_voter_digest is null or p_voter_digest !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('outcome','invalid_digest'); end if;
  p := creator_poll_lock(p_poll_id, p_story_id, p_creator_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  if p.status = 'closed' then return jsonb_build_object('outcome','closed','poll',creator_poll_json(p, true)); end if;
  if p.status <> 'open' then return jsonb_build_object('outcome', creator_poll_state_outcome(p)); end if;
  if p.require_sign_in and not coalesce(p_signed_in, false) then
    return jsonb_build_object('outcome','sign_in_required'); end if;
  if p_option_id is null or not exists (select 1 from jsonb_array_elements(p.options) o where o->>'id' = p_option_id) then
    return jsonb_build_object('outcome','invalid_option'); end if;
  begin
    insert into creator_poll_votes(poll_id, voter_digest, option_id) values (p.id, p_voter_digest, p_option_id);
  exception
    when unique_violation then
      select option_id into existing from creator_poll_votes where poll_id = p.id and voter_digest = p_voter_digest;
      if existing = p_option_id then
        return jsonb_build_object('outcome','repeat','poll',creator_poll_json(p, true)); end if;
      return jsonb_build_object('outcome','conflict','poll',creator_poll_json(p, true));
    when check_violation then
      -- The deadline passed between the settle and the insert.
      p := creator_settle_poll(p.id);
      return jsonb_build_object('outcome','closed','poll',creator_poll_json(p, true));
  end;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, true));
end;
$$;

create function close_creator_poll(p_poll_id uuid, p_story_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; tally jsonb;
begin
  p := creator_poll_lock(p_poll_id, p_story_id, p_actor_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  if p.status = 'closed' then return jsonb_build_object('outcome','repeat','poll',creator_poll_json(p, false)); end if;
  if p.status <> 'open' then
    return jsonb_build_object('outcome', creator_poll_state_outcome(p), 'poll', creator_poll_json(p, false)); end if;
  tally := creator_poll_tally(p);
  update creator_polls set status = 'closed', counts = tally, winning_option = creator_poll_winner(tally),
    closed_at = clock_timestamp() where id = p.id returning * into p;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false));
end;
$$;

-- Cancel needs only that the actor owns the poll in this story: a creator who
-- lost the flag may still withdraw their own poll. A poll whose turn or entity
-- was deleted (F6: those columns are null) can still be cancelled.
create function cancel_creator_poll(p_poll_id uuid, p_story_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  select * into p from creator_polls where id = p_poll_id and creator_id = p_actor_id
    and story_id = p_story_id for update;
  if not found then return jsonb_build_object('outcome','refused_poll'); end if;
  p := creator_settle_poll(p_poll_id);
  if p.status = 'cancelled' then
    return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false)); end if;
  if p.status = 'closed' then
    return jsonb_build_object('outcome','refused_state','poll',creator_poll_json(p, false)); end if;
  update creator_polls set status = 'cancelled', cancelled_at = clock_timestamp()
    where id = p.id returning * into p;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false));
end;
$$;

create function read_creator_poll_for_creator(p_poll_id uuid, p_story_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  p := creator_poll_lock(p_poll_id, p_story_id, p_actor_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  return jsonb_build_object('outcome','ok','poll',creator_poll_json(p, false));
end;
$$;

-- F7. Reads without a lock first; settles (which locks and re-checks) only the
-- polls that must change. Same signature as before, so replaced in place.
create or replace function read_creator_poll_snapshot(p_story_id uuid, p_creator_id uuid, p_poll_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; r creator_polls;
begin
  if p_poll_id is not null then
    select * into p from creator_polls where id = p_poll_id and story_id = p_story_id and creator_id = p_creator_id;
    if not found then return jsonb_build_object('outcome','ok','poll',null); end if;
    if creator_poll_needs_change(p) then p := creator_settle_poll(p.id); end if;
    if p.status not in ('open','closed') then return jsonb_build_object('outcome','ok','poll',null); end if;
    return jsonb_build_object('outcome','ok','poll',creator_poll_json(p, true));
  end if;
  for r in select * from creator_polls where story_id = p_story_id and creator_id = p_creator_id
      and status in ('draft','open') order by id loop
    if creator_poll_needs_change(r) then perform creator_settle_poll(r.id); end if;
  end loop;
  select * into p from creator_polls where story_id = p_story_id and creator_id = p_creator_id
    and status = 'open' order by opened_at desc, id limit 1;
  if not found then
    select * into p from creator_polls where story_id = p_story_id and creator_id = p_creator_id
      and status = 'closed' order by closed_at desc, id limit 1;
  end if;
  if not found then return jsonb_build_object('outcome','ok','poll',null); end if;
  return jsonb_build_object('outcome','ok','poll',creator_poll_json(p, true));
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: service_role only.
-- ---------------------------------------------------------------------------
revoke all on function creator_poll_lock(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function creator_poll_needs_change(creator_polls) from public, anon, authenticated;
revoke all on function resolve_creator_link_token(text) from public, anon, authenticated;
revoke all on function revoke_creator_link_token(uuid, uuid, text, uuid) from public, anon, authenticated;
revoke all on function open_creator_poll(uuid, uuid, uuid, integer, boolean) from public, anon, authenticated;
revoke all on function cast_creator_poll_vote(uuid, uuid, uuid, text, text, boolean) from public, anon, authenticated;
revoke all on function close_creator_poll(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function cancel_creator_poll(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function read_creator_poll_for_creator(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function read_creator_poll_snapshot(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function creator_poll_lock(uuid, uuid, uuid) to service_role;
grant execute on function creator_poll_needs_change(creator_polls) to service_role;
grant execute on function resolve_creator_link_token(text) to service_role;
grant execute on function revoke_creator_link_token(uuid, uuid, text, uuid) to service_role;
grant execute on function open_creator_poll(uuid, uuid, uuid, integer, boolean) to service_role;
grant execute on function cast_creator_poll_vote(uuid, uuid, uuid, text, text, boolean) to service_role;
grant execute on function close_creator_poll(uuid, uuid, uuid) to service_role;
grant execute on function cancel_creator_poll(uuid, uuid, uuid) to service_role;
grant execute on function read_creator_poll_for_creator(uuid, uuid, uuid) to service_role;
grant execute on function read_creator_poll_snapshot(uuid, uuid, uuid) to service_role;
