-- DRAFT test (database-privacy-hardening, slice 10, task 10.3). Copy into
-- supabase/tests/ with slice 10. Needs every SQL draft (000001, 000002 and
-- 000004-000011; slice 3 is app code). Fails before 20261124000010 (dozens of
-- policies call the revoked is_story_member / is_story_owner / is_story_role,
-- and the dice policies subquery story_members) and passes fully only after
-- slice 11 as well (task 11.2), because the story_members write policies are
-- the last revoked-helper callers. Catalog checks only; no fixture rows.
--
-- This is the regression guard for every later migration, including the
-- sibling change player-privacy-and-profiles: a new policy must use the granted
-- helpers (can_read_story, can_read_private_story, can_read_chapter_media*),
-- never the revoked ones and never a raw story_members subquery.
begin;
do $$
declare
  offenders text;
begin
  -- 1. No policy calls a revoked helper.
  select string_agg(format('%I.%I.%I', schemaname, tablename, policyname), ', '
                    order by schemaname, tablename, policyname)
    into offenders
  from pg_policies
  where coalesce(qual, '') ~ 'is_story_(member|owner|role)\('
     or coalesce(with_check, '') ~ 'is_story_(member|owner|role)\(';
  if offenders is not null then
    raise exception 'policies still call a revoked helper: %', offenders;
  end if;

  -- 2. No policy outside story_members reads story_members directly. Such a
  -- subquery runs story_members_select for the caller and inherits any error
  -- in it (the dice case). Use can_read_story / can_read_private_story.
  select string_agg(format('%I.%I.%I', schemaname, tablename, policyname), ', '
                    order by schemaname, tablename, policyname)
    into offenders
  from pg_policies
  where tablename <> 'story_members'
    and (coalesce(qual, '') ~ '\mstory_members\M'
         or coalesce(with_check, '') ~ '\mstory_members\M');
  if offenders is not null then
    raise exception 'policies subquery story_members directly: %', offenders;
  end if;

  -- 3. No policy that applies to public (no "to" clause) calls a story
  -- helper. The helpers are not granted to anon, so such a policy raises
  -- 42501 for anon, and it hides the intended audience. Policies that call the
  -- granted is_story_member_for_universe (universes, universe_versions) do not
  -- match this pattern and are out of scope.
  select string_agg(format('%I.%I.%I', schemaname, tablename, policyname), ', '
                    order by schemaname, tablename, policyname)
    into offenders
  from pg_policies
  where roles @> array['public']::name[]
    and (coalesce(qual, '') ~ '\m(can_read_story|can_read_private_story|can_read_chapter_media(_object)?|is_story_(member|owner|role))\('
         or coalesce(with_check, '') ~ '\m(can_read_story|can_read_private_story|can_read_chapter_media(_object)?|is_story_(member|owner|role))\(');
  if offenders is not null then
    raise exception 'public-role policies call a story helper: %', offenders;
  end if;

  -- 4. Every policy this change creates exists and is scoped to authenticated
  -- only. Listed by exact name so unrelated older policies on the same tables
  -- do not cause false failures. stories_insert is deliberately unchanged (it
  -- checks owner_id only) and is not listed.
  with expected(schemaname, tablename, policyname) as (values
    ('storage', 'objects', 'chapter_images_bucket_select'),
    ('storage', 'objects', 'chapter_videos_bucket_select'),
    ('storage', 'objects', 'story_import_assets_bucket_select'),
    ('storage', 'objects', 'entity_reference_images_bucket_select'),
    ('storage', 'objects', 'entity_reference_images_bucket_insert'),
    ('storage', 'objects', 'entity_reference_images_bucket_delete'),
    ('public', 'export_jobs', 'export_jobs_insert'),
    ('public', 'usage_log', 'usage_log_select_own'),
    ('public', 'usage_log', 'usage_log_select'),
    ('public', 'chapter_images', 'chapter_images_select'),
    ('public', 'chapter_videos', 'chapter_videos_select'),
    ('public', 'chapters', 'chapters_select'),
    ('public', 'chapters', 'chapters_insert'),
    ('public', 'chapters', 'chapters_update'),
    ('public', 'chapters', 'chapters_delete'),
    ('public', 'stories', 'stories_select'),
    ('public', 'stories', 'stories_update'),
    ('public', 'stories', 'stories_delete'),
    ('public', 'chapter_gm_notes', 'chapter_gm_notes_select'),
    ('public', 'story_arc_direction', 'story_arc_direction_select'),
    ('public', 'story_members', 'story_members_select'),
    ('public', 'story_members', 'story_members_insert'),
    ('public', 'story_members', 'story_members_update'),
    ('public', 'story_members', 'story_members_delete'),
    ('public', 'entities', 'entities_select'),
    ('public', 'entities', 'entities_insert'),
    ('public', 'entities', 'entities_update'),
    ('public', 'entities', 'entities_delete'),
    ('public', 'entity_history', 'entity_history_select'),
    ('public', 'entity_history', 'entity_history_insert'),
    ('public', 'turns', 'turns_select'),
    ('public', 'turns', 'turns_insert'),
    ('public', 'turns', 'turns_update'),
    ('public', 'turns', 'turns_delete'),
    ('public', 'submissions', 'submissions_select'),
    ('public', 'submissions', 'submissions_insert'),
    ('public', 'submissions', 'submissions_update'),
    ('public', 'arc_summaries', 'arc_summaries_select'),
    ('public', 'proposals', 'proposals_select'),
    ('public', 'turn_mode_changes', 'turn_mode_changes_select'),
    ('public', 'turn_mode_changes', 'turn_mode_changes_insert'),
    ('public', 'entity_reference_images', 'entity_reference_images_select'),
    ('public', 'entity_reference_images', 'entity_reference_images_insert'),
    ('public', 'entity_reference_images', 'entity_reference_images_delete'),
    ('public', 'extraction_queue', 'extraction_queue_select'),
    ('public', 'memory_queue', 'memory_queue_select'),
    ('public', 'image_prompt_queue', 'image_prompt_queue_select'),
    ('public', 'world_advisor_requests', 'world_advisor_requests_select'),
    ('public', 'canon_exceptions', 'canon_exceptions_select'),
    ('public', 'canon_exceptions', 'canon_exceptions_insert'),
    ('public', 'story_invites', 'story_invites_select'),
    ('public', 'story_invites', 'story_invites_insert'),
    ('public', 'story_invites', 'story_invites_update'),
    ('public', 'story_reports', 'story_reports_select'),
    ('public', 'story_reports', 'story_reports_insert'),
    ('public', 'story_reports', 'story_reports_update'),
    ('public', 'share_links', 'share_links_select'),
    ('public', 'share_links', 'share_links_insert'),
    ('public', 'share_links', 'share_links_update'),
    ('public', 'story_import_sources', 'story_import_sources_select'),
    ('public', 'story_import_assets', 'story_import_assets_select'),
    ('public', 'dice_rolls', 'dice_rolls_select'),
    ('public', 'dice_roll_overrides', 'dice_roll_overrides_select'),
    ('public', 'dice_roll_events', 'dice_roll_events_select'),
    ('public', 'dice_turn_plans', 'dice_turn_plans_select')
  )
  select string_agg(format('%I.%I.%I', e.schemaname, e.tablename, e.policyname)
                    || case when p.policyname is null then ' (missing)'
                            else ' (roles ' || p.roles::text || ')' end,
                    ', ' order by e.schemaname, e.tablename, e.policyname)
    into offenders
  from expected e
  left join pg_policies p
    on p.schemaname = e.schemaname and p.tablename = e.tablename
   and p.policyname = e.policyname
  where p.policyname is null or p.roles <> array['authenticated']::name[];
  if offenders is not null then
    raise exception 'hardened policies missing or not scoped to authenticated only: %', offenders;
  end if;

  -- 5. The revoked helpers stay revoked (guarded: a later change may drop them).
  if to_regprocedure('public.is_story_member(uuid)') is not null
     and (has_function_privilege('authenticated', 'public.is_story_member(uuid)', 'execute')
          or has_function_privilege('anon', 'public.is_story_member(uuid)', 'execute')) then
    raise exception 'is_story_member was re-granted';
  end if;
  if to_regprocedure('public.is_story_owner(uuid)') is not null
     and (has_function_privilege('authenticated', 'public.is_story_owner(uuid)', 'execute')
          or has_function_privilege('anon', 'public.is_story_owner(uuid)', 'execute')) then
    raise exception 'is_story_owner was re-granted';
  end if;
  if to_regprocedure('public.is_story_role(uuid,text[])') is not null
     and (has_function_privilege('authenticated', 'public.is_story_role(uuid,text[])', 'execute')
          or has_function_privilege('anon', 'public.is_story_role(uuid,text[])', 'execute')) then
    raise exception 'is_story_role was re-granted';
  end if;

  -- 6. The granted helpers are granted to authenticated and not to anon.
  if not has_function_privilege('authenticated', 'public.can_read_story(uuid)', 'execute')
     or has_function_privilege('anon', 'public.can_read_story(uuid)', 'execute') then
    raise exception 'can_read_story grants are wrong';
  end if;
  if not has_function_privilege('authenticated', 'public.can_read_private_story(uuid)', 'execute')
     or has_function_privilege('anon', 'public.can_read_private_story(uuid)', 'execute') then
    raise exception 'can_read_private_story grants are wrong';
  end if;

  raise notice 'policy_inventory_no_revoked_helpers: pass';
end
$$;
rollback;
