-- DRAFT ONLY (model-call-reduction, Slice 2). Not a migration.
-- Implementer: copy into supabase/migrations/<timestamp>_lexical_retrieval.sql
-- with a timestamp after 20261123000031, then run locally:
--   supabase db reset
--   supabase/tests/rls_coverage.sql
--   supabase db advisors
--
-- Adds full-text search to arc_summaries (chapters.search_vector already
-- exists from 20260823000003_search_indexes.sql) and one service-role RPC
-- that ranks chapter and arc summaries by text match, entity overlap and
-- recency. No new table, so no new RLS policy: arc_summaries keeps
-- arc_summaries_select (is_story_member) and stays service-role write only.
--
-- Owner decision 2 (recommended yes): hidden and rolled-back chapters are
-- excluded, matching search_story.

alter table arc_summaries
  add column search_vector tsvector
  generated always as (to_tsvector('english', summary)) stored;

create index arc_summaries_search_idx on arc_summaries using gin (search_vector);

create function match_summaries_fts(
  p_story_id uuid,
  p_query text,
  p_entity_ids uuid[] default '{}',
  p_match_count int default 5
)
returns table (
  source text,            -- 'chapter' | 'arc'
  chapter_id uuid,        -- null for arcs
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
    select greatest(max(turn_number), 1) as n
    from chapters
    where story_id = p_story_id
  ),
  chapter_hits as (
    select
      'chapter'::text as source,
      c.id as chapter_id,
      c.turn_number as from_chapter,
      c.turn_number as to_chapter,
      c.summary,
      (
        ts_rank_cd(c.search_vector, q.query)
        + case when c.entity_ids && coalesce(p_entity_ids, '{}') then 0.3 else 0 end
        + 0.1 * (c.turn_number::real / latest.n)
      )::real as score
    from chapters c, q, latest
    where c.story_id = p_story_id
      and c.summary is not null
      and c.rolled_back_at is null
      and c.hidden_at is null
      and (c.search_vector @@ q.query or c.entity_ids && coalesce(p_entity_ids, '{}'))
  ),
  arc_hits as (
    select
      'arc'::text as source,
      null::uuid as chapter_id,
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
  )
  select * from (
    select * from chapter_hits
    union all
    select * from arc_hits
  ) hits
  order by score desc
  limit greatest(coalesce(p_match_count, 5), 0);
$$;

revoke execute on function match_summaries_fts(uuid, text, uuid[], int)
  from public, anon, authenticated;

-- Review notes for the implementer:
-- * Arc rows span chapters that may since have been hidden or rolled back.
--   Arc compaction already reads only visible chapters; if that changes,
--   add a filter here.
-- * The 0.3 entity-overlap and 0.1 recency weights are starting values. The
--   free fixture measurement (design D3) may tune them; record any change.
