-- DRAFT (gm-only-content-flag, slice 2). Not applied. The implementer copies
-- this into supabase/migrations/ with a timestamp after the last
-- database-privacy-hardening migration (draft series ends at 20261124000011).
--
-- Needs: can_read_private_story(uuid) and the chapters (id, story_id) unique
-- key chapters_id_story_id_private_flags_key, both from 20261122000002.
--
-- Pattern copied from database-privacy-hardening slice 9 (manager store):
-- composite FK to chapters (id, story_id), manager-only select policy, no write
-- policies, authenticated has select only, service role writes through RPCs.
-- Neither table is added to supabase_realtime. Nothing here writes to
-- chapters, validation_report or entity_history (design.md section 4.3).

-- ---------------------------------------------------------------------------
-- chapter_gm_content_checks: one row per checked chapter.
-- ---------------------------------------------------------------------------
create table if not exists public.chapter_gm_content_checks (
  chapter_id uuid primary key,
  story_id uuid not null references public.stories (id) on delete cascade,
  prose_sha256 text not null check (prose_sha256 ~ '^[0-9a-f]{64}$'),
  sources_sha256 text not null check (sources_sha256 ~ '^[0-9a-f]{64}$'),
  matcher_version integer not null check (matcher_version >= 1),
  mode text not null check (mode in ('terms', 'terms_validator')),
  checked_at timestamptz not null default now(),
  constraint chapter_gm_content_checks_chapter_fkey
    foreign key (chapter_id, story_id)
    references public.chapters (id, story_id) on delete cascade
);

create index if not exists chapter_gm_content_checks_story_id_idx
  on public.chapter_gm_content_checks (story_id);

alter table public.chapter_gm_content_checks enable row level security;

drop policy if exists chapter_gm_content_checks_select on public.chapter_gm_content_checks;
create policy chapter_gm_content_checks_select on public.chapter_gm_content_checks
  for select to authenticated
  using (public.can_read_private_story(story_id));

revoke all on public.chapter_gm_content_checks from anon, authenticated;
grant select on public.chapter_gm_content_checks to authenticated;
grant all on public.chapter_gm_content_checks to service_role;

-- ---------------------------------------------------------------------------
-- chapter_gm_content_flags: one row per finding. Never deleted by the app;
-- superseded and dismissed rows stay as the audit trail.
-- ---------------------------------------------------------------------------
create table if not exists public.chapter_gm_content_flags (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null,
  story_id uuid not null references public.stories (id) on delete cascade,
  source_kind text not null check (source_kind ~ '^[a-z][a-z0-9_]{0,63}$'),
  source_ref text not null check (length(source_ref) between 1 and 200),
  span_start integer,
  span_end integer,
  prose_sha256 text not null check (prose_sha256 ~ '^[0-9a-f]{64}$'),
  score numeric(6, 2) not null check (score >= 0),
  tier text not null check (tier in ('verbatim', 'phrase', 'anchor', 'validator')),
  matched_terms text[] not null default '{}'
    check (cardinality(matched_terms) <= 12),
  suppression_key text not null check (suppression_key ~ '^[0-9a-f]{64}$'),
  status text not null default 'open'
    check (status in ('open', 'dismissed', 'superseded')),
  dismiss_scope text check (dismiss_scope in ('chapter', 'story')),
  dismissed_by uuid references auth.users (id) on delete set null,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint chapter_gm_content_flags_chapter_fkey
    foreign key (chapter_id, story_id)
    references public.chapters (id, story_id) on delete cascade,
  constraint chapter_gm_content_flags_span_pair
    check ((span_start is null) = (span_end is null)
           and (span_start is null or (span_start >= 0 and span_start <= span_end))),
  -- dismissed_by may become null later if the account is deleted, so it is
  -- not part of this check; dismiss_scope and dismissed_at are.
  constraint chapter_gm_content_flags_dismiss_fields
    check ((status = 'dismissed') = (dismiss_scope is not null and dismissed_at is not null))
);

create index if not exists chapter_gm_content_flags_chapter_status_idx
  on public.chapter_gm_content_flags (chapter_id, status);
create index if not exists chapter_gm_content_flags_story_suppression_idx
  on public.chapter_gm_content_flags (story_id, suppression_key)
  where status = 'dismissed' and dismiss_scope = 'story';

alter table public.chapter_gm_content_flags enable row level security;

drop policy if exists chapter_gm_content_flags_select on public.chapter_gm_content_flags;
create policy chapter_gm_content_flags_select on public.chapter_gm_content_flags
  for select to authenticated
  using (public.can_read_private_story(story_id));

revoke all on public.chapter_gm_content_flags from anon, authenticated;
grant select on public.chapter_gm_content_flags to authenticated;
grant all on public.chapter_gm_content_flags to service_role;

-- ---------------------------------------------------------------------------
-- record_gm_content_check: one transaction per check run.
--   1. every open flag on the chapter becomes superseded (a run replaces the
--      previous run's open findings);
--   2. findings whose suppression_key matches a story-scoped dismissal in the
--      same story, or a chapter-scoped dismissal on this chapter for the same
--      prose, are skipped (so a re-check after a source or matcher change
--      does not reopen what the GM already dismissed);
--   3. the rest are inserted as open;
--   4. the check row is upserted.
-- p_findings is a JSON array of objects with keys source_kind, source_ref,
-- span_start, span_end, score, tier, matched_terms, suppression_key. The app
-- validates it with Zod before calling (rule 7 spirit); the table checks are
-- the second line of defence. Returns the number of open findings inserted.
-- ---------------------------------------------------------------------------
create or replace function public.record_gm_content_check(
  p_chapter_id uuid,
  p_story_id uuid,
  p_prose_sha256 text,
  p_sources_sha256 text,
  p_matcher_version integer,
  p_mode text,
  p_findings jsonb
) returns integer
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_inserted integer := 0;
begin
  if jsonb_typeof(p_findings) is distinct from 'array' then
    raise exception 'p_findings must be a JSON array';
  end if;

  update chapter_gm_content_flags
     set status = 'superseded'
   where chapter_id = p_chapter_id
     and story_id = p_story_id
     and status = 'open';

  insert into chapter_gm_content_flags (
    chapter_id, story_id, source_kind, source_ref, span_start, span_end,
    prose_sha256, score, tier, matched_terms, suppression_key
  )
  select
    p_chapter_id,
    p_story_id,
    f ->> 'source_kind',
    f ->> 'source_ref',
    (f ->> 'span_start')::integer,
    (f ->> 'span_end')::integer,
    p_prose_sha256,
    (f ->> 'score')::numeric,
    f ->> 'tier',
    coalesce(array(select jsonb_array_elements_text(f -> 'matched_terms')), '{}'),
    f ->> 'suppression_key'
  from jsonb_array_elements(p_findings) as f
  where not exists (
    select 1 from chapter_gm_content_flags d
     where d.story_id = p_story_id
       and d.status = 'dismissed'
       and d.suppression_key = f ->> 'suppression_key'
       and (
         d.dismiss_scope = 'story'
         or (d.dismiss_scope = 'chapter'
             and d.chapter_id = p_chapter_id
             and d.prose_sha256 = p_prose_sha256)
       )
  );
  get diagnostics v_inserted = row_count;

  insert into chapter_gm_content_checks (
    chapter_id, story_id, prose_sha256, sources_sha256, matcher_version, mode, checked_at
  ) values (
    p_chapter_id, p_story_id, p_prose_sha256, p_sources_sha256, p_matcher_version, p_mode, now()
  )
  on conflict (chapter_id) do update
    set prose_sha256 = excluded.prose_sha256,
        sources_sha256 = excluded.sources_sha256,
        matcher_version = excluded.matcher_version,
        mode = excluded.mode,
        checked_at = excluded.checked_at;

  return v_inserted;
end;
$$;

revoke all on function public.record_gm_content_check(uuid, uuid, text, text, integer, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_gm_content_check(uuid, uuid, text, text, integer, text, jsonb)
  to service_role;

-- ---------------------------------------------------------------------------
-- set_gm_content_flag_status: dismiss (scope chapter|story) or restore.
-- Called by the service role after the app's own manager check; re-checks the
-- role here because service-role calls bypass RLS. Restore is allowed only
-- from 'dismissed' and only while the flag's prose hash is still current for
-- the chapter's last check; otherwise the row is left alone.
-- Returns true when a row changed.
-- ---------------------------------------------------------------------------
create or replace function public.set_gm_content_flag_status(
  p_flag_id uuid,
  p_user_id uuid,
  p_action text,
  p_scope text default null
) returns boolean
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_story uuid;
  v_changed integer := 0;
begin
  select story_id into v_story from chapter_gm_content_flags where id = p_flag_id;
  if v_story is null then
    return false;
  end if;

  if not exists (
    select 1 from story_members
     where story_id = v_story and user_id = p_user_id and role in ('owner', 'gm')
  ) then
    raise exception 'not a story manager' using errcode = '42501';
  end if;

  if p_action = 'dismiss' then
    if p_scope not in ('chapter', 'story') then
      raise exception 'dismiss scope must be chapter or story';
    end if;
    update chapter_gm_content_flags
       set status = 'dismissed', dismiss_scope = p_scope,
           dismissed_by = p_user_id, dismissed_at = now()
     where id = p_flag_id and status = 'open';
  elsif p_action = 'restore' then
    update chapter_gm_content_flags f
       set status = 'open', dismiss_scope = null,
           dismissed_by = null, dismissed_at = null
     where f.id = p_flag_id
       and f.status = 'dismissed'
       and exists (
         select 1 from chapter_gm_content_checks c
          where c.chapter_id = f.chapter_id and c.prose_sha256 = f.prose_sha256
       );
  else
    raise exception 'unknown action';
  end if;
  get diagnostics v_changed = row_count;
  return v_changed > 0;
end;
$$;

revoke all on function public.set_gm_content_flag_status(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.set_gm_content_flag_status(uuid, uuid, text, text)
  to service_role;

-- Deliberately absent:
--   * no "alter publication supabase_realtime add table" for either table;
--   * no trigger or column on chapters;
--   * no insert/update/delete policy for authenticated.
