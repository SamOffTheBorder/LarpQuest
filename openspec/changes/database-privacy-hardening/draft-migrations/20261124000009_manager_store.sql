-- DRAFT (database-privacy-hardening, slice 9). Not applied. Needs
-- can_read_private_story (20261122000002) and the chapters (id, story_id)
-- unique key chapters_id_story_id_private_flags_key (same migration).
--
-- Owner direction 2026-11-24: GM notes and arc direction move to a store that
-- only managers (owner/GM) can read. Today GM-note paragraphs live inside
-- chapters.prose and the arc plan and arc plan draft live inside
-- stories.turn_config, so any read of those columns carries GM material.
--
-- This slice is additive only:
--   * creates chapter_gm_notes and story_arc_direction (design.md section 4);
--   * creates backfill_manager_store(), service role only, which copies the
--     existing material in. The migration does NOT call it; the Builder runs it
--     once per environment after review (tasks.md section 9).
--   * does NOT modify chapters.prose or stories.turn_config. Switching the app
--     to read and write the new tables, and later clearing the old copies, are
--     separate tasks behind owner question Q2.
--
-- Pattern copied from chapter_private_flags (20261122000002): composite FK to
-- chapters (id, story_id), manager-only select policy, no write policies,
-- authenticated has select only, service role writes. Neither table is added
-- to supabase_realtime.
--
-- SIBLING: player-privacy-and-profiles adds player-to-GM notes. Those are a
-- different thing (written by players, addressed to the GM) and get their own
-- table there; this table holds only GM-authored chapter notes. See the done
-- note for the agreed boundary.

-- ---------------------------------------------------------------------------
-- chapter_gm_notes
-- ---------------------------------------------------------------------------
create table if not exists public.chapter_gm_notes (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null,
  story_id uuid not null references public.stories (id) on delete cascade,
  ordinal integer not null check (ordinal >= 0),
  anchor jsonb not null default '{}'::jsonb,
  body text not null check (length(body) between 1 and 20000),
  source text not null check (source in ('backfill', 'engine', 'gm')),
  created_at timestamptz not null default now(),
  constraint chapter_gm_notes_chapter_fkey
    foreign key (chapter_id, story_id)
    references public.chapters (id, story_id) on delete cascade,
  constraint chapter_gm_notes_chapter_ordinal_key unique (chapter_id, ordinal)
);

create index if not exists chapter_gm_notes_story_id_idx
  on public.chapter_gm_notes (story_id);

alter table public.chapter_gm_notes enable row level security;

drop policy if exists chapter_gm_notes_select on public.chapter_gm_notes;
create policy chapter_gm_notes_select on public.chapter_gm_notes
  for select to authenticated
  using (public.can_read_private_story(story_id));

revoke all on public.chapter_gm_notes from anon, authenticated;
grant select on public.chapter_gm_notes to authenticated;
grant all on public.chapter_gm_notes to service_role;

-- ---------------------------------------------------------------------------
-- story_arc_direction
-- ---------------------------------------------------------------------------
create table if not exists public.story_arc_direction (
  story_id uuid primary key references public.stories (id) on delete cascade,
  arc_plan jsonb,
  arc_plan_draft jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

alter table public.story_arc_direction enable row level security;

drop policy if exists story_arc_direction_select on public.story_arc_direction;
create policy story_arc_direction_select on public.story_arc_direction
  for select to authenticated
  using (public.can_read_private_story(story_id));

revoke all on public.story_arc_direction from anon, authenticated;
grant select on public.story_arc_direction to authenticated;
grant all on public.story_arc_direction to service_role;

-- ---------------------------------------------------------------------------
-- backfill_manager_store(): one-off copy of existing GM material.
--
-- Arc direction: one row per story whose turn_config has a non-null arc_plan
-- or arc_plan_draft. JSON null is stored as SQL null.
--
-- GM notes: mirrors extractGmNotes (apps/web/src/lib/markdown/gm-notes.ts:40-79):
--   * \r\n becomes \n; split on two or more newlines; each paragraph trimmed;
--     blank paragraphs ignored;
--   * a note is a trimmed paragraph matching ^\*\*\s*GM note[^\n*]*:\s*\*\*
--     (case-insensitive); body = the trimmed paragraph verbatim, lead-in kept;
--   * ordinal = the note's 0-based position among the chapter's notes;
--   * anchor {"kind":"top"} while no non-note paragraph precedes it; otherwise
--     {"kind":"before-heading","heading":h} for the first later paragraph that
--     is a single-line markdown heading (h = heading text, right-trimmed);
--     otherwise {"kind":"end"}.
-- The heading test uses [^\n]+ because a Postgres ARE "." matches newline,
-- unlike JS without the s flag. Same Unicode-trim caveat as slice 7.
-- A note longer than 20000 characters is NOT truncated: it is skipped and
-- counted in skipped_long_notes, so the Builder can report it to the owner.
--
-- Re-runnable: on conflict do nothing on both inserts, so a second run adds
-- only stories and chapters that had no rows yet. It never updates or deletes.
-- Returns the number of rows inserted into each table.
-- ---------------------------------------------------------------------------
create or replace function public.backfill_manager_store()
returns table (arc_rows integer, note_rows integer, skipped_long_notes integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_arc integer := 0;
  v_notes integer := 0;
  v_skipped integer := 0;
begin
  insert into story_arc_direction (story_id, arc_plan, arc_plan_draft)
  select
    s.id,
    nullif(s.turn_config -> 'arc_plan', 'null'::jsonb),
    nullif(s.turn_config -> 'arc_plan_draft', 'null'::jsonb)
  from stories s
  where coalesce(
          nullif(s.turn_config -> 'arc_plan', 'null'::jsonb),
          nullif(s.turn_config -> 'arc_plan_draft', 'null'::jsonb)
        ) is not null
  on conflict (story_id) do nothing;
  get diagnostics v_arc = row_count;

  create temporary table backfill_gm_paras on commit drop as
  select
    p.chapter_id,
    p.story_id,
    p.ord,
    p.para,
    p.para <> '' and p.para ~* '^\*\*\s*GM note[^\n*]*:\s*\*\*' as is_note,
    rtrim(substring(p.para from '^#{1,6}\s+([^\n]+)$')) as heading
  from (
    select
      c.id as chapter_id,
      c.story_id,
      sp.ord,
      regexp_replace(sp.part, '^\s+|\s+$', '', 'g') as para
    from chapters c
    cross join lateral regexp_split_to_table(
      replace(coalesce(c.prose, ''), E'\r\n', E'\n'),
      E'\n{2,}'
    ) with ordinality as sp (part, ord)
  ) p;

  with notes as (
    select
      f.chapter_id,
      f.story_id,
      f.ord,
      f.para,
      (row_number() over (partition by f.chapter_id order by f.ord) - 1)::integer as ordinal
    from backfill_gm_paras f
    where f.is_note
  )
  insert into chapter_gm_notes (chapter_id, story_id, ordinal, anchor, body, source)
  select
    n.chapter_id,
    n.story_id,
    n.ordinal,
    case
      when not exists (
        select 1 from backfill_gm_paras b
        where b.chapter_id = n.chapter_id
          and b.ord < n.ord
          and b.para <> ''
          and not b.is_note
      ) then jsonb_build_object('kind', 'top')
      when h.heading is not null then
        jsonb_build_object('kind', 'before-heading', 'heading', h.heading)
      else jsonb_build_object('kind', 'end')
    end,
    n.para,
    'backfill'
  from notes n
  left join lateral (
    select a.heading
    from backfill_gm_paras a
    where a.chapter_id = n.chapter_id
      and a.ord > n.ord
      and a.heading is not null
    order by a.ord
    limit 1
  ) h on true
  where length(n.para) <= 20000
  on conflict (chapter_id, ordinal) do nothing;
  get diagnostics v_notes = row_count;

  select count(*)::integer into v_skipped
  from backfill_gm_paras
  where is_note and length(para) > 20000;

  drop table backfill_gm_paras;

  return query select v_arc, v_notes, v_skipped;
end;
$$;

revoke all on function public.backfill_manager_store() from public, anon, authenticated;
grant execute on function public.backfill_manager_store() to service_role;
