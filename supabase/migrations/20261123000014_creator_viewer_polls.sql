-- Creator capability, private audience storage and atomic poll acceptance.
-- Ordinary insertion, moderation hashing and continuation keep their boundaries.
begin;

alter table profiles add column creator_enabled boolean not null default false;
alter table story_members add column creator_settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(creator_settings) = 'object');
alter table entities add constraint entities_story_id_id_key unique (story_id, id);

create table creator_viewer_links (
  story_id uuid not null references stories(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  viewer_token_hash text not null unique check (viewer_token_hash ~ '^[0-9a-f]{64}$'),
  overlay_token_hash text not null unique check (overlay_token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  rotated_at timestamptz not null default now(),
  revoked_at timestamptz,
  overlay_rotated_at timestamptz not null default now(),
  overlay_revoked_at timestamptz,
  primary key (story_id, creator_id),
  check (viewer_token_hash <> overlay_token_hash)
);

create table creator_polls (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references stories(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  -- These are non-owning pointers: their removal must preserve durable actions.
  turn_id uuid,
  entity_id uuid,
  title text not null check (length(btrim(title)) between 1 and 200),
  options jsonb not null,
  status text not null default 'draft' check (status in ('draft','open','closed','cancelled')),
  require_sign_in boolean not null default false,
  closes_at timestamptz,
  counts jsonb not null default '{}'::jsonb check (jsonb_typeof(counts) = 'object'),
  winning_option text,
  submission_id uuid unique,
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  closed_at timestamptz,
  cancelled_at timestamptz,
  constraint creator_polls_turn_fkey foreign key (story_id, turn_id)
    references turns(story_id, id) on delete set null (turn_id),
  constraint creator_polls_entity_fkey foreign key (story_id, entity_id)
    references entities(story_id, id) on delete set null (entity_id),
  constraint creator_polls_submission_fkey foreign key (story_id, submission_id)
    references submissions(story_id, id) on delete set null (submission_id)
);
create unique index creator_polls_one_open on creator_polls(creator_id, turn_id, entity_id) where status = 'open';
create index creator_polls_story_idx on creator_polls(story_id);
create index creator_polls_creator_idx on creator_polls(creator_id);
create index creator_polls_turn_idx on creator_polls(turn_id);
create index creator_polls_entity_idx on creator_polls(entity_id);
create index creator_viewer_links_creator_idx on creator_viewer_links(creator_id);

create table creator_poll_votes (
  poll_id uuid not null references creator_polls(id) on delete cascade,
  voter_digest text not null check (voter_digest ~ '^[0-9a-f]{64}$'),
  option_id text not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, voter_digest)
);
alter table submissions add column source_creator_poll_id uuid unique
  references creator_polls(id) on delete set null;

-- Uses its own narrow executable helper, avoiding revoked legacy RLS helpers.
create function can_read_creator_data(p_story_id uuid, p_creator_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from story_members where story_id = p_story_id
    and user_id = (select auth.uid())
    and (role in ('owner','gm') or (user_id = p_creator_id and role = 'player')));
$$;
revoke all on function can_read_creator_data(uuid,uuid) from public, anon, authenticated;
grant execute on function can_read_creator_data(uuid,uuid) to authenticated, service_role;
alter table creator_viewer_links enable row level security;
alter table creator_polls enable row level security;
alter table creator_poll_votes enable row level security;
create policy creator_viewer_links_select on creator_viewer_links for select to authenticated
  using (can_read_creator_data(story_id, creator_id));
create policy creator_polls_select on creator_polls for select to authenticated
  using (can_read_creator_data(story_id, creator_id));
revoke all on creator_viewer_links, creator_polls, creator_poll_votes from public, anon, authenticated;
grant select on creator_viewer_links, creator_polls to authenticated;
grant all on creator_viewer_links, creator_polls, creator_poll_votes to service_role;

create function guard_creator_poll() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare option_count integer; distinct_ids integer; distinct_text integer; valid boolean;
begin
  if tg_op = 'UPDATE' then
    -- FK maintenance is permitted even for terminal polls, and never edits text.
    if (to_jsonb(new) - 'turn_id' - 'entity_id' - 'submission_id') =
       (to_jsonb(old) - 'turn_id' - 'entity_id' - 'submission_id')
       and (new.turn_id is not distinct from old.turn_id or new.turn_id is null)
       and (new.entity_id is not distinct from old.entity_id or new.entity_id is null)
       and (new.submission_id is not distinct from old.submission_id or new.submission_id is null)
       and (new.turn_id, new.entity_id, new.submission_id) is distinct from
           (old.turn_id, old.entity_id, old.submission_id) then return new; end if;
    if (new.id, new.story_id, new.creator_id, new.turn_id, new.entity_id, new.created_at)
       is distinct from (old.id, old.story_id, old.creator_id, old.turn_id, old.entity_id, old.created_at) then
      raise exception 'poll provenance is immutable' using errcode = '23514'; end if;
    if old.status <> 'draft' and (new.title, new.options, new.require_sign_in, new.opened_at, new.closes_at)
       is distinct from (old.title, old.options, old.require_sign_in, old.opened_at, old.closes_at) then
      raise exception 'published poll settings are immutable' using errcode = '23514'; end if;
    if not (new.status = old.status or (old.status = 'draft' and new.status in ('open','cancelled'))
      or (old.status = 'open' and new.status in ('closed','cancelled'))) then
      raise exception 'poll transition refused' using errcode = '23514'; end if;
  else
    if new.turn_id is null or new.entity_id is null then
      raise exception 'poll requires turn and entity' using errcode = '23514'; end if;
  end if;
  if jsonb_typeof(new.options) is distinct from 'array' then
    raise exception 'poll options must be an array' using errcode = '23514'; end if;
  select count(*), count(distinct o->>'id'), count(distinct btrim(o->>'text')),
    bool_and(jsonb_typeof(o) = 'object' and jsonb_typeof(o->'id') = 'string'
      and length(o->>'id') > 0 and jsonb_typeof(o->'text') = 'string'
      and length(o->>'text') between 1 and 200 and o->>'text' = btrim(o->>'text'))
    into option_count, distinct_ids, distinct_text, valid from jsonb_array_elements(new.options) o;
  if option_count not between 2 and 5 or distinct_ids <> option_count or distinct_text <> option_count or valid is not true then
    raise exception 'invalid poll options' using errcode = '23514'; end if;
  if new.status = 'open' and (new.opened_at is null or new.closes_at is null
    or new.closes_at - new.opened_at not between interval '15 seconds' and interval '1800 seconds') then
    raise exception 'invalid poll duration' using errcode = '23514'; end if;
  return new;
end;
$$;
create trigger creator_polls_guard before insert or update on creator_polls for each row execute function guard_creator_poll();
revoke all on function guard_creator_poll() from public, anon, authenticated;

-- Runs before the timestamp touch trigger. Any combination of pure detaches is
-- maintenance; adding/replacing provenance or editing any other field is not.
create function guard_poll_submission() returns trigger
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
     and (new.source_creator_poll_id is not distinct from old.source_creator_poll_id or new.source_creator_poll_id is null)
     and (new.user_id, new.entity_id, new.source_creator_poll_id) is distinct from
         (old.user_id, old.entity_id, old.source_creator_poll_id) then return new; end if;
  if old.source_creator_poll_id is not null or new.source_creator_poll_id is distinct from old.source_creator_poll_id then
    raise exception 'poll-origin submissions are immutable' using errcode = '23514'; end if;
  return new;
end;
$$;
create trigger submissions_poll_immutable before insert or update on submissions for each row execute function guard_poll_submission();
revoke all on function guard_poll_submission() from public, anon, authenticated;
grant execute on function guard_creator_poll(), guard_poll_submission() to service_role;

create or replace function guard_frozen_submission() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare target turns; maintenance boolean := false;
begin
  if tg_op = 'UPDATE' then
    if (new.turn_id, new.story_id) is distinct from (old.turn_id, old.story_id) then
      raise exception 'submission provenance is immutable' using errcode = '23514';
    end if;
    maintenance := (to_jsonb(new) - 'user_id' - 'entity_id' - 'source_creator_poll_id') = (to_jsonb(old) - 'user_id' - 'entity_id' - 'source_creator_poll_id')
      and (new.user_id is not distinct from old.user_id or new.user_id is null)
      and (new.entity_id is not distinct from old.entity_id or new.entity_id is null)
      and (new.source_creator_poll_id is not distinct from old.source_creator_poll_id or new.source_creator_poll_id is null)
      and (new.user_id, new.entity_id, new.source_creator_poll_id) is distinct from
          (old.user_id, old.entity_id, old.source_creator_poll_id);
  end if;
  select * into target from turns where id = new.turn_id for update;
  if not found or target.story_id <> new.story_id then
    raise exception 'submission provenance refused' using errcode = '23514';
  end if;
  -- Attribution is outside the proof. Preserve even a live claim and its lease.
  if maintenance then return new; end if;
  if not (target.status = 'open' or
    (target.status = 'failed' and (target.moderation_claim is null
      or target.moderation_claim_until is null or target.moderation_claim_until <= clock_timestamp()))) then
    raise exception 'submissions are frozen' using errcode = '23514';
  end if;
  if target.status = 'failed' then
    update turns set moderation_status = null, moderation_reason = null, moderation_input_hash = null,
      moderation_source_turn_id = null, moderation_config = null, moderation_claim = null,
      moderation_claim_until = null, failure_reason = 'moderation_pending' where id = target.id;
  end if;
  return new;
end;
$$;

-- A JSON discriminant keeps rejected actor/state/conflict outcomes separate.
create function confirm_creator_poll(p_poll_id uuid, p_actor_id uuid, p_entity_id uuid, p_content text)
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
      left join creator_poll_votes v on v.poll_id = poll.id and v.option_id = o->>'id' group by o->>'id'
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
revoke all on function confirm_creator_poll(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function confirm_creator_poll(uuid,uuid,uuid,text) to service_role;
commit;
