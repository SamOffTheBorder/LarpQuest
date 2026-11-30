-- DRAFT ONLY (model-call-reduction, Slice 2, task 2.7; OWNER DECISION 7).
-- Not a migration. Do not copy into supabase/migrations/ until the owner
-- approves decision 7 and a different-model reviewer has read this file.
--
-- Implementer: copy into
--   supabase/migrations/2026112400XXXX_match_summaries_live_only.sql
-- where 2026112400XXXX is a placeholder: the next free timestamp ABOVE
-- 20261124000005 and above the task 2.1 lexical_retrieval migration if that
-- ships first. Then run locally:
--   supabase/tests/rls_coverage.sql
--   supabase db advisors
--
-- Idempotent: create or replace, plus revoke/grant re-asserted.
--
-- BEHAVIOUR CHANGE FOR EXISTING STORIES: this alters VECTOR retrieval, which
-- every existing story uses today. Today the RPCs return the top k*3 rows
-- over ALL chapters and the app drops non-live rows afterwards
-- (apps/web/src/lib/memory/retrieval.ts, OVERFETCH = 3). When more than 2k of
-- the nearest rows are non-live, the app returns fewer than k summaries.
-- With this migration top-K is computed over live rows only, so an existing
-- story can receive DIFFERENT (and more) summaries for the same query. No
-- hidden content is exposed either way: the app post-filter stays in place.
--
-- Liveness matches apps/web/src/lib/memory/live-chapters.ts: live = hidden_at,
-- archived_at and rolled_back_at all null; a chapter row is also excluded when
-- another chapter with the same turn_number is non-live (the app's
-- turn-number rule); an arc is excluded when its range touches a non-live
-- chapter.
--
-- Signatures and return types are unchanged, so create or replace is legal
-- and callers need no change.

create or replace function match_chapter_summaries(
  p_story_id uuid,
  p_query_embedding extensions.vector(1536),
  p_match_count int default 5
)
returns table (turn_number int, summary text, similarity float)
language sql stable security definer
set search_path = public, extensions, pg_temp
as $$
  select c.turn_number, c.summary, 1 - (c.embedding <=> p_query_embedding) as similarity
  from chapters c
  where c.story_id = p_story_id
    and c.embedding is not null
    and c.summary is not null
    and c.hidden_at is null
    and c.archived_at is null
    and c.rolled_back_at is null
    and not exists (
      select 1 from chapters x
      where x.story_id = c.story_id
        and x.turn_number = c.turn_number
        and (x.hidden_at is not null or x.archived_at is not null or x.rolled_back_at is not null)
    )
  order by c.embedding <=> p_query_embedding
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

-- Re-assert grants. create or replace keeps existing ACLs, but restating them
-- makes the file correct even on a database where they drifted.
revoke all on function match_chapter_summaries(uuid, extensions.vector, int)
  from public, anon, authenticated;
revoke all on function match_arc_summaries(uuid, extensions.vector, int)
  from public, anon, authenticated;
grant execute on function match_chapter_summaries(uuid, extensions.vector, int)
  to service_role;
grant execute on function match_arc_summaries(uuid, extensions.vector, int)
  to service_role;

-- Review notes:
-- * Before applying, the implementer confirms the current grants with
--   \df+ match_chapter_summaries and records them in the done note; if the
--   functions are currently executable by authenticated, stop and report
--   (revoking would be a separate behaviour change).
-- * The app-side filter and 3x over-fetch in retrieval.ts stay unchanged in
--   task 2.7; lowering OVERFETCH is a later, separate decision.
-- * Optional (reviewer suggestion, not required): returning chapter id would
--   change the return type and needs drop + create, so it is out of scope.
