-- DRAFT ONLY (model-call-reduction, Slice 3, task 3.4). Not a migration.
-- Replaces drafts/stories_moderation_terms.sql (column on stories), which is
-- SUPERSEDED: GM-only data never goes in a column on stories, because RLS does
-- not hide columns (openspec/changes/database-privacy-hardening/design.md).
--
-- Implementer: copy into
--   supabase/migrations/2026112400XXXX_story_moderation_terms.sql
-- where 2026112400XXXX is a placeholder: the next free timestamp ABOVE
-- 20261124000005 and above any earlier migration of this change. Then run
-- locally:
--   supabase/tests/rls_coverage.sql
--   supabase db advisors
--
-- Idempotent: create table if not exists, drop policy if exists before each
-- create policy, create or replace function, grants re-asserted.
--
-- What it does
-- 1. story_moderation_terms: one row per story holding extra pre-filter terms.
--    Manager-only table: select only for owner/GM via can_read_private_story;
--    no browser insert/update/delete (policies are false); writes go through
--    the server-side owner/GM settings action with the service-role client.
--    RLS is enabled in this same migration (CLAUDE.md rule 5).
-- 2. begin_turn_moderation: same signature and body as
--    20261123000010_moderation_completion.sql, except the frozen claim
--    (turns.moderation_config) gains a 'moderation_terms' key copied from
--    story_moderation_terms at the moment the claim is captured. The
--    prefilter reads terms from the claim, never from the live table, so a
--    retry of the same frozen input sees the same terms (the existing
--    re-capture rule is unchanged: re-capture on lock, on a null claim, or
--    when the submission hash changed). continue_fight_turn copies the
--    parent's moderation_config, so terms carry over to fight continuations.
--    A claim captured before this migration has no 'moderation_terms' key;
--    the prefilter treats a missing key as the rating pack alone.
--
-- The signature (uuid,uuid,boolean) must not change: guard_moderation_completion
-- resolves it by regprocedure and trusts its owner. Run this migration as the
-- same role that owns the original function (the migration role), so
-- create or replace keeps the owner.

create table if not exists story_moderation_terms (
  story_id uuid primary key references stories(id) on delete cascade,
  terms jsonb not null default '[]'::jsonb
    check (jsonb_typeof(terms) = 'array' and jsonb_array_length(terms) <= 200),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table story_moderation_terms enable row level security;

drop policy if exists story_moderation_terms_select on story_moderation_terms;
create policy story_moderation_terms_select on story_moderation_terms
  for select to authenticated
  using (can_read_private_story(story_id));

drop policy if exists story_moderation_terms_insert on story_moderation_terms;
create policy story_moderation_terms_insert on story_moderation_terms
  for insert to authenticated
  with check (false);

drop policy if exists story_moderation_terms_update on story_moderation_terms;
create policy story_moderation_terms_update on story_moderation_terms
  for update to authenticated
  using (false) with check (false);

drop policy if exists story_moderation_terms_delete on story_moderation_terms;
create policy story_moderation_terms_delete on story_moderation_terms
  for delete to authenticated
  using (false);

revoke all on story_moderation_terms from public, anon, authenticated;
grant select on story_moderation_terms to authenticated;
grant all on story_moderation_terms to service_role;

create or replace function begin_turn_moderation(p_turn_id uuid, p_actor_id uuid, p_lock boolean default false)
returns turns language plpgsql security definer set search_path = public, pg_temp as $$
declare target turns; frozen text; captured jsonb;
begin
  select * into target from turns where id = p_turn_id for update;
  if not found or not exists (select 1 from story_members where story_id = target.story_id and user_id = p_actor_id) then
    raise exception 'moderation actor refused' using errcode = '42501';
  end if;
  if (p_lock and target.status <> 'open') or (not p_lock and target.status <> 'failed') then return null; end if;
  if target.moderation_claim is not null and target.moderation_claim_until > clock_timestamp() then return null; end if;
  frozen := moderation_submission_hash(target.id);
  if p_lock and not exists (select 1 from submissions where turn_id = target.id) then
    raise exception 'cannot lock with no submissions' using errcode = '23514';
  end if;
  captured := target.moderation_config;
  if p_lock or captured is null or target.moderation_input_hash is distinct from frozen then
    select jsonb_build_object(
        'content_rating', s.content_rating,
        'model_config', s.model_config,
        -- changed line: terms frozen into the claim with the rest of the config
        'moderation_terms', coalesce(
          (select t.terms from story_moderation_terms t where t.story_id = s.id),
          '[]'::jsonb))
      into captured from stories s where s.id = target.story_id;
  end if;
  update turns set status = case when p_lock then 'locked' else 'failed' end,
    moderation_input_hash = frozen, moderation_config = captured, moderation_source_turn_id = null,
    moderation_status = null, moderation_reason = null, failure_reason = 'moderation_pending',
    moderation_claim = gen_random_uuid(), moderation_claim_until = clock_timestamp() + interval '5 minutes'
    where id = target.id returning * into target;
  return target;
end;
$$;

revoke all on function begin_turn_moderation(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function begin_turn_moderation(uuid,uuid,boolean) to service_role;

-- Tests the implementer adds (task 3.4):
-- * rls_coverage passes with the new table; a player member selecting
--   story_moderation_terms gets zero rows; owner/GM get the row; any
--   authenticated insert/update/delete is refused.
-- * begin_turn_moderation with a terms row: returned moderation_config has
--   moderation_terms equal to the row; without a row: '[]'.
-- * Editing terms after the claim is captured does not change the frozen
--   claim of a retried turn with the same submission hash.
-- * Running this file twice is a no-op.
-- * Diff this function body against 20261123000010 lines 78-104: the only
--   difference is the jsonb_build_object (table alias s and the new key).
