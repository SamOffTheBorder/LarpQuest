-- DRAFT, not applied. Do not copy into supabase/migrations/ without owner approval.
-- Excludes hidden, archived and rolled-back chapters inside the vector match
-- functions, so top-K is computed over live rows only (the app currently
-- post-filters and over-fetches 3x, see apps/web/src/lib/memory/retrieval.ts).
-- CREATE OR REPLACE keeps the signatures and the revoked grants.

create or replace function match_chapter_summaries(
  p_story_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count int default 5
)
returns table (turn_number int, summary text, similarity float)
language sql stable security definer
set search_path = public, extensions, pg_temp
as $$
  select turn_number, summary, 1 - (embedding <=> p_query_embedding) as similarity
  from chapters
  where story_id = p_story_id
    and embedding is not null
    and summary is not null
    and hidden_at is null
    and archived_at is null
    and rolled_back_at is null
  order by embedding <=> p_query_embedding
  limit p_match_count;
$$;

create or replace function match_arc_summaries(
  p_story_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count int default 5
)
returns table (from_chapter int, to_chapter int, summary text, similarity float)
language sql stable security definer
set search_path = public, extensions, pg_temp
as $$
  select a.from_chapter, a.to_chapter, a.summary, 1 - (a.embedding <=> p_query_embedding) as similarity
  from arc_summaries a
  where a.story_id = p_story_id
    and a.embedding is not null
    -- an arc that spans any non-live chapter is excluded whole
    and not exists (
      select 1 from chapters c
      where c.story_id = a.story_id
        and c.turn_number between a.from_chapter and a.to_chapter
        and (c.hidden_at is not null or c.archived_at is not null or c.rolled_back_at is not null)
    )
  order by a.embedding <=> p_query_embedding
  limit p_match_count;
$$;
