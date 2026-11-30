-- DEFERRED 2026-11-24. DO NOT APPLY. Slice 4 is not ready (design D5).
-- Known defects in this draft that a revision must fix first:
--  (a) The output column story_id shadows the queue tables' story_id inside
--      plpgsql (ambiguous reference / wrong value). Rename the output to
--      out_story_id or qualify every column reference.
--  (b) One claim increments attempt_count on both queues together, so a
--      memory-side failure burns the extraction attempt budget and the
--      reverse. Each section needs its own attempt budget.
--  (c) Lock order: this function locks extraction then memory; the legacy
--      claim_extraction_job / claim_memory_job (which stay unchanged) lock one
--      row each. The revision must document why no deadlock or double claim
--      can occur, with a concurrency test.
--  (d) Release is described as two client-side updates. It must be one
--      atomic release_bookkeeper_job(p_extraction_job_id, p_memory_job_id,
--      p_extraction_outcome, p_memory_outcome) function.
--  (e) Re-entry after a partial failure (one section applied, the other
--      failed) is undefined: it must not re-apply the applied section, and
--      entity_history must stay one row per applied diff.
-- Timestamp, when revived: placeholder 2026112400XXXX above 20261124000005
-- (the "after 20261123000031" line below is stale). Must also be made
-- idempotent (create or replace, revoke/grant to service_role re-asserted).
--
-- DRAFT ONLY (model-call-reduction, Slice 4). Not a migration.
-- Implementer: copy into supabase/migrations/<timestamp>_claim_bookkeeper_job.sql
-- with a timestamp after 20261123000031 (and after the Slice 2 migration if
-- that ships first), then run locally:
--   supabase db reset
--   supabase/tests/rls_coverage.sql
--   supabase db advisors
--
-- Claims the extraction_queue and memory_queue rows for ONE chapter together,
-- or neither. Same claim semantics as claim_extraction_job and claim_memory_job
-- (queued, or claimed with a stale claim), so a bookkeeper that dies mid-call
-- is recovered by the existing scheduled workers after stale_after.
--
-- No new table, so no new RLS policy. Both queue tables keep their
-- is_story_member select policies and stay service-role write only.

create function claim_bookkeeper_job(
  p_chapter_id uuid,
  stale_after interval default '5 minutes'
)
returns table (
  extraction_job_id uuid,
  memory_job_id uuid,
  story_id uuid
)
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_extraction extraction_queue%rowtype;
  v_memory memory_queue%rowtype;
begin
  select * into v_extraction
  from extraction_queue
  where chapter_id = p_chapter_id
    and (status = 'queued'
         or (status = 'claimed' and claimed_at < now() - stale_after))
  for update skip locked;

  if not found then
    return;
  end if;

  select * into v_memory
  from memory_queue
  where chapter_id = p_chapter_id
    and (status = 'queued'
         or (status = 'claimed' and claimed_at < now() - stale_after))
  for update skip locked;

  if not found then
    -- Row locks taken above are released at transaction end; nothing was
    -- updated, so the extraction row stays claimable by its own worker.
    return;
  end if;

  update extraction_queue
  set status = 'claimed', claimed_at = now(), attempt_count = attempt_count + 1
  where id = v_extraction.id;

  update memory_queue
  set status = 'claimed', claimed_at = now(), attempt_count = attempt_count + 1
  where id = v_memory.id;

  extraction_job_id := v_extraction.id;
  memory_job_id := v_memory.id;
  story_id := v_extraction.story_id;
  return next;
end;
$$;

revoke execute on function claim_bookkeeper_job(uuid, interval)
  from public, anon, authenticated;

-- Release path (code, not SQL): on timeout or network error the bookkeeper
-- sets both rows back to status 'queued' (claimed_at left as-is) through the
-- service-role client, exactly as the workers update their own rows today.
