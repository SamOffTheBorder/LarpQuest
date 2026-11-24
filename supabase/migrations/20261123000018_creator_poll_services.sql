-- Creator mode part 3: service-only functions for viewer/overlay link tokens,
-- poll lifecycle, votes and the public snapshot. No new table. No begin/commit:
-- the CLI wraps the file.
--
-- Every function is security definer with a fixed search_path, execute revoked
-- from public, anon and authenticated and granted to service_role only. Actor
-- ids are parameters supplied by the server from the verified session; nothing
-- here trusts request data. Raw tokens never reach the database: callers pass
-- the SHA-256 hex digest.
--
-- Locking order everywhere: poll row (for update), then profiles, story_members
-- and entities rows (for share), matching confirm_creator_poll.

-- Is the creator still allowed to run polls: account flag on and currently an
-- owner, GM or player of the story. p_lock holds both rows through the caller's
-- transaction.
create function creator_is_active(p_story_id uuid, p_creator_id uuid, p_lock boolean)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_lock then
    perform 1 from profiles where id = p_creator_id and creator_enabled for share;
  else
    perform 1 from profiles where id = p_creator_id and creator_enabled;
  end if;
  if not found then return false; end if;
  if p_lock then
    perform 1 from story_members where story_id = p_story_id and user_id = p_creator_id
      and role in ('owner','gm','player') for share;
  else
    perform 1 from story_members where story_id = p_story_id and user_id = p_creator_id
      and role in ('owner','gm','player');
  end if;
  return found;
end;
$$;

-- The one tally. Counts only votes cast before the deadline for known options,
-- exactly as confirm_creator_poll does.
create function creator_poll_tally(p_poll creator_polls)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_object_agg(option_id, n), '{}'::jsonb) from (
    select o->>'id' option_id, count(v.poll_id) n from jsonb_array_elements(p_poll.options) o
    left join creator_poll_votes v on v.poll_id = p_poll.id and v.option_id = o->>'id'
      and v.created_at < p_poll.closes_at group by o->>'id'
  ) counts;
$$;

-- A unique positive maximum wins; a tie or zero votes leaves no winner.
create function creator_poll_winner(p_tally jsonb)
returns text language sql immutable set search_path = public, pg_temp as $$
  select case when count(*) = 1 then min(e.key) end
  from jsonb_each_text(p_tally) e
  where e.value::bigint > 0
    and e.value::bigint = (select max(value::bigint) from jsonb_each_text(p_tally));
$$;

-- JSON for one poll. The public form is the minimum a viewer needs; the creator
-- form adds ids and the winner.
create function creator_poll_json(p_poll creator_polls, p_public boolean)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare src jsonb; tallies jsonb; result jsonb;
begin
  if p_poll.status = 'closed' then src := p_poll.counts; else src := creator_poll_tally(p_poll); end if;
  select coalesce(jsonb_agg(jsonb_build_object('optionId', t.o->>'id',
      'count', coalesce((src->>(t.o->>'id'))::bigint, 0)) order by t.ord), '[]'::jsonb)
    into tallies from jsonb_array_elements(p_poll.options) with ordinality as t(o, ord);
  result := jsonb_build_object('id', p_poll.id, 'status', p_poll.status, 'title', p_poll.title,
    'options', p_poll.options, 'tallies', tallies, 'require_sign_in', p_poll.require_sign_in,
    'closes_at', p_poll.closes_at, 'server_time', clock_timestamp());
  if not p_public then
    result := result || jsonb_build_object('creator_id', p_poll.creator_id, 'story_id', p_poll.story_id,
      'turn_id', p_poll.turn_id, 'entity_id', p_poll.entity_id,
      'winning_option', p_poll.winning_option, 'submission_id', p_poll.submission_id);
  end if;
  return result;
end;
$$;

-- Lock a draft or open poll and bring it up to date: cancel it when its turn is
-- published or gone, or the creator lost the flag, membership or control of the
-- entity; otherwise close it when the deadline has passed. A locked turn alone
-- never cancels a poll. Returns the (possibly updated) row; null when missing.
create function creator_settle_poll(p_poll_id uuid)
returns creator_polls language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; turn_status text; sound boolean; tally jsonb;
begin
  select * into p from creator_polls where id = p_poll_id for update;
  if not found then return null; end if;
  if p.status not in ('draft','open') then return p; end if;
  select status into turn_status from turns where id = p.turn_id and story_id = p.story_id;
  sound := turn_status is not null and turn_status <> 'published'
    and creator_is_active(p.story_id, p.creator_id, true);
  if sound then
    perform 1 from entities where id = p.entity_id and story_id = p.story_id
      and controlled_by = p.creator_id for share;
    sound := found;
  end if;
  if not sound then
    update creator_polls set status = 'cancelled', cancelled_at = clock_timestamp()
      where id = p.id returning * into p;
    return p;
  end if;
  if p.status = 'open' and p.closes_at <= clock_timestamp() then
    tally := creator_poll_tally(p);
    update creator_polls set status = 'closed', counts = tally,
      winning_option = creator_poll_winner(tally), closed_at = clock_timestamp()
      where id = p.id returning * into p;
  end if;
  return p;
end;
$$;

-- Scope check, then settle. story may be null when the caller only knows the actor.
create function creator_poll_lock(p_poll_id uuid, p_story_id uuid, p_creator_id uuid)
returns creator_polls language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  select * into p from creator_polls where id = p_poll_id and creator_id = p_creator_id
    and (p_story_id is null or story_id = p_story_id);
  if not found then return null; end if;
  return creator_settle_poll(p_poll_id);
end;
$$;

-- Outcome for a poll that is not in the state the caller needs.
create function creator_poll_state_outcome(p_poll creator_polls)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_poll.status = 'cancelled' and not creator_is_active(p_poll.story_id, p_poll.creator_id, false) then
    return 'refused_actor'; end if;
  return 'refused_state';
end;
$$;

-- ---------------------------------------------------------------------------
-- Link tokens. The viewer token and the overlay token rotate and revoke
-- independently. Both hash columns are required, so the first row stores an
-- unusable, already revoked hash for the kind not yet created.
-- ---------------------------------------------------------------------------

create function rotate_creator_link_token(p_story_id uuid, p_creator_id uuid, p_kind text, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare filler text; l creator_viewer_links;
begin
  if p_kind is null or p_kind not in ('viewer','overlay') then return jsonb_build_object('outcome','invalid_kind'); end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('outcome','invalid_hash'); end if;
  if not creator_is_active(p_story_id, p_creator_id, true) then return jsonb_build_object('outcome','refused_actor'); end if;
  filler := encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'utf8')), 'hex');
  select * into l from creator_viewer_links where story_id = p_story_id and creator_id = p_creator_id for update;
  begin
    if not found then
      if p_kind = 'viewer' then
        insert into creator_viewer_links(story_id, creator_id, viewer_token_hash, overlay_token_hash, overlay_revoked_at)
          values (p_story_id, p_creator_id, p_token_hash, filler, clock_timestamp());
      else
        insert into creator_viewer_links(story_id, creator_id, viewer_token_hash, overlay_token_hash, revoked_at)
          values (p_story_id, p_creator_id, filler, p_token_hash, clock_timestamp());
      end if;
    elsif p_kind = 'viewer' then
      update creator_viewer_links set viewer_token_hash = p_token_hash, rotated_at = clock_timestamp(), revoked_at = null
        where story_id = p_story_id and creator_id = p_creator_id;
    else
      update creator_viewer_links set overlay_token_hash = p_token_hash, overlay_rotated_at = clock_timestamp(),
        overlay_revoked_at = null where story_id = p_story_id and creator_id = p_creator_id;
    end if;
  exception when unique_violation or check_violation then
    return jsonb_build_object('outcome','conflict');
  end;
  return jsonb_build_object('outcome','success','kind',p_kind);
end;
$$;

create function revoke_creator_link_token(p_story_id uuid, p_creator_id uuid, p_kind text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare l creator_viewer_links; already boolean;
begin
  if p_kind is null or p_kind not in ('viewer','overlay') then return jsonb_build_object('outcome','invalid_kind'); end if;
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

-- Minimum a caller needs from a token hash. A hash that matches no row (never
-- issued, or replaced by a rotation) and a revoked one are both "not current".
create function resolve_creator_link_token(p_token_hash text)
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
  if live then live := creator_is_active(l.story_id, l.creator_id, false); end if;
  return jsonb_build_object('outcome','ok','story_id',l.story_id,'creator_id',l.creator_id,
    'kind',kind,'current',live);
end;
$$;

-- ---------------------------------------------------------------------------
-- Poll lifecycle.
-- ---------------------------------------------------------------------------

create function create_creator_poll_draft(p_story_id uuid, p_creator_id uuid, p_turn_id uuid,
  p_entity_id uuid, p_title text, p_options jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare turn_status text; p creator_polls;
begin
  if not creator_is_active(p_story_id, p_creator_id, true) then return jsonb_build_object('outcome','refused_actor'); end if;
  perform 1 from entities where id = p_entity_id and story_id = p_story_id and controlled_by = p_creator_id for share;
  if not found then return jsonb_build_object('outcome','refused_actor'); end if;
  select status into turn_status from turns where id = p_turn_id and story_id = p_story_id;
  if turn_status is null then return jsonb_build_object('outcome','refused_poll'); end if;
  if turn_status in ('locked','generating','validating','published') then
    return jsonb_build_object('outcome','refused_state'); end if;
  begin
    insert into creator_polls(story_id, creator_id, turn_id, entity_id, title, options)
      values (p_story_id, p_creator_id, p_turn_id, p_entity_id, btrim(coalesce(p_title, '')), p_options)
      returning * into p;
  exception when check_violation or not_null_violation then
    return jsonb_build_object('outcome','invalid_poll');
  end;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false));
end;
$$;

create function open_creator_poll(p_poll_id uuid, p_actor_id uuid, p_duration_seconds integer, p_require_sign_in boolean)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; turn_status text; started timestamptz;
begin
  p := creator_poll_lock(p_poll_id, null, p_actor_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  if p.status <> 'draft' then
    return jsonb_build_object('outcome', creator_poll_state_outcome(p), 'poll', creator_poll_json(p, false)); end if;
  select status into turn_status from turns where id = p.turn_id and story_id = p.story_id;
  if turn_status in ('locked','generating','validating','published') then
    return jsonb_build_object('outcome','refused_state','poll',creator_poll_json(p, false)); end if;
  if p_duration_seconds is null or p_duration_seconds < 15 or p_duration_seconds > 1800 then
    return jsonb_build_object('outcome','invalid_duration'); end if;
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

create function cast_creator_poll_vote(p_poll_id uuid, p_story_id uuid, p_creator_id uuid,
  p_voter_digest text, p_option_id text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; existing text;
begin
  if p_voter_digest is null or p_voter_digest !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('outcome','invalid_digest'); end if;
  p := creator_poll_lock(p_poll_id, p_story_id, p_creator_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  if p.status = 'closed' then return jsonb_build_object('outcome','closed','poll',creator_poll_json(p, true)); end if;
  if p.status <> 'open' then return jsonb_build_object('outcome', creator_poll_state_outcome(p)); end if;
  if p_option_id is null or not exists (select 1 from jsonb_array_elements(p.options) o where o->>'id' = p_option_id) then
    return jsonb_build_object('outcome','invalid_option'); end if;
  select option_id into existing from creator_poll_votes where poll_id = p.id and voter_digest = p_voter_digest;
  if found then
    if existing = p_option_id then
      return jsonb_build_object('outcome','repeat','poll',creator_poll_json(p, true)); end if;
    return jsonb_build_object('outcome','conflict','poll',creator_poll_json(p, true));
  end if;
  begin
    insert into creator_poll_votes(poll_id, voter_digest, option_id) values (p.id, p_voter_digest, p_option_id);
  exception when check_violation then
    -- The deadline passed between the settle and the insert.
    p := creator_settle_poll(p.id);
    return jsonb_build_object('outcome','closed','poll',creator_poll_json(p, true));
  end;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, true));
end;
$$;

create function close_creator_poll(p_poll_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; tally jsonb;
begin
  p := creator_poll_lock(p_poll_id, null, p_actor_id);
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

-- Cancel needs only that the actor owns the poll: a creator who lost the flag
-- may still withdraw their own poll (the next read would cancel it anyway).
create function cancel_creator_poll(p_poll_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  select * into p from creator_polls where id = p_poll_id and creator_id = p_actor_id for update;
  if not found then return jsonb_build_object('outcome','refused_poll'); end if;
  p := creator_settle_poll(p_poll_id);
  if p.status = 'cancelled' then
    -- Either cancelled by this call's settle or earlier; both are the requested end state.
    return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false)); end if;
  if p.status = 'closed' then
    return jsonb_build_object('outcome','refused_state','poll',creator_poll_json(p, false)); end if;
  update creator_polls set status = 'cancelled', cancelled_at = clock_timestamp()
    where id = p.id returning * into p;
  return jsonb_build_object('outcome','success','poll',creator_poll_json(p, false));
end;
$$;

-- The creator's own view of one poll (settled first), with ids and the winner.
create function read_creator_poll_for_creator(p_poll_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls;
begin
  p := creator_poll_lock(p_poll_id, null, p_actor_id);
  if p.id is null then return jsonb_build_object('outcome','refused_poll'); end if;
  return jsonb_build_object('outcome','ok','poll',creator_poll_json(p, false));
end;
$$;

-- The public snapshot: an open or closed poll in its public form, else null. With
-- no poll id it is the creator's latest open poll, else the latest closed one.
-- Draft and cancelled polls are never returned. Locks and settles lazily.
create function read_creator_poll_snapshot(p_story_id uuid, p_creator_id uuid, p_poll_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare p creator_polls; r record;
begin
  if p_poll_id is not null then
    p := creator_poll_lock(p_poll_id, p_story_id, p_creator_id);
    if p.id is null or p.status not in ('open','closed') then
      return jsonb_build_object('outcome','ok','poll',null); end if;
    return jsonb_build_object('outcome','ok','poll',creator_poll_json(p, true));
  end if;
  for r in select id from creator_polls where story_id = p_story_id and creator_id = p_creator_id
      and status in ('draft','open') order by id loop
    perform creator_settle_poll(r.id);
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
-- Privileges: service_role only, for helpers and services alike.
-- ---------------------------------------------------------------------------
revoke all on function creator_is_active(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function creator_poll_tally(creator_polls) from public, anon, authenticated;
revoke all on function creator_poll_winner(jsonb) from public, anon, authenticated;
revoke all on function creator_poll_json(creator_polls, boolean) from public, anon, authenticated;
revoke all on function creator_settle_poll(uuid) from public, anon, authenticated;
revoke all on function creator_poll_lock(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function creator_poll_state_outcome(creator_polls) from public, anon, authenticated;
revoke all on function rotate_creator_link_token(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function revoke_creator_link_token(uuid, uuid, text) from public, anon, authenticated;
revoke all on function resolve_creator_link_token(text) from public, anon, authenticated;
revoke all on function create_creator_poll_draft(uuid, uuid, uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function open_creator_poll(uuid, uuid, integer, boolean) from public, anon, authenticated;
revoke all on function cast_creator_poll_vote(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function close_creator_poll(uuid, uuid) from public, anon, authenticated;
revoke all on function cancel_creator_poll(uuid, uuid) from public, anon, authenticated;
revoke all on function read_creator_poll_for_creator(uuid, uuid) from public, anon, authenticated;
revoke all on function read_creator_poll_snapshot(uuid, uuid, uuid) from public, anon, authenticated;

grant execute on function creator_is_active(uuid, uuid, boolean) to service_role;
grant execute on function creator_poll_tally(creator_polls) to service_role;
grant execute on function creator_poll_winner(jsonb) to service_role;
grant execute on function creator_poll_json(creator_polls, boolean) to service_role;
grant execute on function creator_settle_poll(uuid) to service_role;
grant execute on function creator_poll_lock(uuid, uuid, uuid) to service_role;
grant execute on function creator_poll_state_outcome(creator_polls) to service_role;
grant execute on function rotate_creator_link_token(uuid, uuid, text, text) to service_role;
grant execute on function revoke_creator_link_token(uuid, uuid, text) to service_role;
grant execute on function resolve_creator_link_token(text) to service_role;
grant execute on function create_creator_poll_draft(uuid, uuid, uuid, uuid, text, jsonb) to service_role;
grant execute on function open_creator_poll(uuid, uuid, integer, boolean) to service_role;
grant execute on function cast_creator_poll_vote(uuid, uuid, uuid, text, text) to service_role;
grant execute on function close_creator_poll(uuid, uuid) to service_role;
grant execute on function cancel_creator_poll(uuid, uuid) to service_role;
grant execute on function read_creator_poll_for_creator(uuid, uuid) to service_role;
grant execute on function read_creator_poll_snapshot(uuid, uuid, uuid) to service_role;
