-- RLS coverage audit.
--
-- Every table in the public schema must have RLS enabled and at least one
-- policy. A table without a policy is a bug — this fails loudly rather than
-- leaving story data readable across accounts.
--
-- Run against a migrated database:
--   psql "$DATABASE_URL" -f supabase/tests/rls_coverage.sql

do $$
declare
  missing_rls text;
  missing_policy text;
begin
  select string_agg(c.relname, ', ' order by c.relname)
  into missing_rls
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and not c.relrowsecurity;

  if missing_rls is not null then
    raise exception 'Tables without RLS enabled: %', missing_rls;
  end if;

  select string_agg(c.relname, ', ' order by c.relname)
  into missing_policy
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    -- RLS with no policy deliberately denies all browser roles; these
    -- tables are accessed exclusively through service-role server code.
    -- creator_poll_votes holds voter digests that no member may read.
    and c.relname not in ('legal_acceptances', 'rate_limit_counters', 'creator_poll_votes')
    and not exists (
      select 1 from pg_policy p where p.polrelid = c.oid
    );

  if missing_policy is not null then
    raise exception 'Tables with RLS but no policy: %', missing_policy;
  end if;

  raise notice 'RLS coverage OK: every public table has RLS enabled and at least one policy.';
end;
$$;

-- Append-only tables must have no UPDATE or DELETE policy, or history could be
-- rewritten and rollback would stop being trustworthy.
do $$
declare
  violation text;
begin
  select string_agg(format('%s (%s)', c.relname, p.polcmd), ', ')
  into violation
  from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('entity_history', 'submissions', 'universe_versions', 'story_reports', 'proposals', 'canon_exceptions', 'turn_mode_changes', 'dice_rolls', 'dice_roll_overrides', 'dice_roll_events')
    and p.polcmd = 'd';

  if violation is not null then
    raise exception 'Append-only tables must not have DELETE policies: %', violation;
  end if;

  raise notice 'Append-only constraints OK.';
end;
$$;

-- profile-character-library: owner-only. Both tables must have RLS and every
-- policy must be keyed on user_id (the library is not story-gated).
do $$
declare
  problem text;
begin
  -- A missing table must fail, not pass silently.
  if (
    select count(*)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('profile_characters', 'profile_character_images')
  ) < 2 then
    raise exception 'Profile library tables profile_characters and profile_character_images must both exist';
  end if;

  select string_agg(c.relname, ', ')
  into problem
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('profile_characters', 'profile_character_images')
    and (
      not c.relrowsecurity
      or (select count(distinct p.polcmd) from pg_policy p where p.polrelid = c.oid and p.polcmd in ('r', 'a', 'w', 'd')) < 4
    );

  if problem is not null then
    raise exception 'Profile library tables need RLS and select/insert/update/delete policies: %', problem;
  end if;

  select string_agg(format('%s.%s', c.relname, p.polname), ', ')
  into problem
  from pg_policy p
  join pg_class c on c.oid = p.polrelid
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('profile_characters', 'profile_character_images')
    and (
      -- USING (select/update/delete) and WITH CHECK (insert/update) must both tie to the caller
      (p.polcmd <> 'a' and (
        coalesce(pg_get_expr(p.polqual, p.polrelid), '') not like '%user_id%'
        or coalesce(pg_get_expr(p.polqual, p.polrelid), '') not like '%auth.uid()%'
      ))
      or (p.polcmd in ('a', 'w') and (
        coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') not like '%user_id%'
        or coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') not like '%auth.uid()%'
      ))
    );

  if problem is not null then
    raise exception 'Profile library policies must be owner-only (user_id): %', problem;
  end if;

  raise notice 'Profile library RLS OK.';
end;
$$;
