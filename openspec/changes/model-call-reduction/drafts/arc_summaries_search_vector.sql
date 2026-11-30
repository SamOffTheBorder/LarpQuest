-- DRAFT ONLY (model-call-reduction, Slice 2, task 2.1). Not a migration.
-- Implementer: copy into
--   supabase/migrations/2026112400XXXX_lexical_retrieval.sql
-- where 2026112400XXXX is a placeholder: use the next free timestamp ABOVE
-- 20261124000005 (the latest applied local migration on 2026-11-24) and above
-- any migration added since. Then run locally (no reset of shared data):
--   supabase/tests/rls_coverage.sql
--   supabase db advisors
--
-- Idempotent: every statement can run twice without error.
--
-- What it adds
-- * chapters.summary_search_vector: summary-only tsvector. The existing
--   chapters.search_vector (20260823000003) also indexes prose, and prose can
--   hold GM notes, so retrieval must NOT match on it. Search UI keeps using
--   search_vector; retrieval uses summary_search_vector only.
-- * arc_summaries.search_vector: summary-only tsvector.
-- * match_summaries_fts: one service-role RPC ranking live chapter summaries
--   and arc summaries by text match, entity overlap and recency.
--
-- Liveness (decided requirement, matches apps/web/src/lib/memory/live-chapters.ts):
-- * A chapter is live when hidden_at, archived_at and rolled_back_at are all
--   null. A chapter row is excluded when it is non-live OR when any chapter of
--   the same story with the same turn_number is non-live (the app excludes by
--   turn number, which is the conservative rule; kept identical here).
-- * An arc is excluded whole when its [from_chapter, to_chapter] range
--   contains any non-live chapter.
-- The app keeps its own post-filter as defence in depth (design D3).
--
-- Authorization: the function is security definer and executable by
-- service_role only. The caller MUST pass a story_id it has already
-- authorized for the acting user (requireUser + membership, as the turn
-- pipeline does today). The function does not check membership itself.
--
-- No new table, so no new RLS policy: arc_summaries keeps its member select
-- policy and stays service-role write only.

alter table chapters
  add column if not exists summary_search_vector tsvector
  generated always as (to_tsvector('english', coalesce(summary, ''))) stored;

create index if not exists chapters_summary_search_idx
  on chapters using gin (summary_search_vector);

alter table arc_summaries
  add column if not exists search_vector tsvector
  generated always as (to_tsvector('english', coalesce(summary, ''))) stored;

create index if not exists arc_summaries_search_idx
  on arc_summaries using gin (search_vector);

create or replace function match_summaries_fts(
  p_story_id uuid,
  p_query text,
  p_entity_ids uuid[] default '{}',
  p_match_count int default 5
)
returns table (
  source text,            -- 'chapter' | 'arc'
  turn_number int,        -- chapter turn number; null for arcs
  from_chapter int,
  to_chapter int,
  summary text,
  score real
)
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  with q as (
    select websearch_to_tsquery('english', coalesce(p_query, '')) as query
  ),
  latest as (
    select greatest(coalesce(max(c.turn_number), 1), 1) as n
    from chapters c
    where c.story_id = p_story_id
  ),
  non_live as (
    select distinct c.turn_number
    from chapters c
    where c.story_id = p_story_id
      and (c.hidden_at is not null or c.archived_at is not null or c.rolled_back_at is not null)
  ),
  chapter_hits as (
    select
      'chapter'::text as source,
      c.turn_number as turn_number,
      c.turn_number as from_chapter,
      c.turn_number as to_chapter,
      c.summary,
      (
        ts_rank_cd(c.summary_search_vector, q.query)
        + case when c.entity_ids && coalesce(p_entity_ids, '{}') then 0.3 else 0 end
        + 0.1 * (c.turn_number::real / latest.n)
      )::real as score
    from chapters c, q, latest
    where c.story_id = p_story_id
      and c.summary is not null
      and c.hidden_at is null
      and c.archived_at is null
      and c.rolled_back_at is null
      and not exists (select 1 from non_live nl where nl.turn_number = c.turn_number)
      and (c.summary_search_vector @@ q.query or c.entity_ids && coalesce(p_entity_ids, '{}'))
  ),
  arc_hits as (
    select
      'arc'::text as source,
      null::int as turn_number,
      a.from_chapter,
      a.to_chapter,
      a.summary,
      (
        ts_rank_cd(a.search_vector, q.query)
        + 0.1 * (a.to_chapter::real / latest.n)
      )::real as score
    from arc_summaries a, q, latest
    where a.story_id = p_story_id
      and a.search_vector @@ q.query
      and not exists (
        select 1 from non_live nl
        where nl.turn_number between a.from_chapter and a.to_chapter
      )
  )
  select h.source, h.turn_number, h.from_chapter, h.to_chapter, h.summary, h.score
  from (
    select * from chapter_hits
    union all
    select * from arc_hits
  ) h
  -- ties: newer material first, then chapter before arc
  order by h.score desc, h.to_chapter desc, (h.source = 'chapter') desc
  limit greatest(coalesce(p_match_count, 5), 0);
$$;

revoke all on function match_summaries_fts(uuid, text, uuid[], int)
  from public, anon, authenticated;
grant execute on function match_summaries_fts(uuid, text, uuid[], int)
  to service_role;

-- Review notes for the implementer:
-- * Adding a stored generated column rewrites chapters once. Local data is
--   small; note the lock in the done note if the hosted table is large.
-- * The 0.3 entity-overlap and 0.1 recency weights are starting values. The
--   free fixture measurement (task 2.6) may tune them; record any change.
-- * Tests (task 2.1): hidden, archived and rolled-back chapters absent; an
--   arc spanning a non-live chapter absent; a chapter whose summary matches
--   only through prose/GM notes is NOT returned; second run of this file is
--   a no-op; anon/authenticated cannot execute the function.
