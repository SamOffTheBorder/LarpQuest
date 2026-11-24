-- DRAFT (database-privacy-hardening, slice 10). Not applied. Needs slice 1
-- (can_read_story) and the existing can_read_private_story (20261122000002).
--
-- Every policy below calls a revoked helper (is_story_member, is_story_owner,
-- is_story_role) or subqueries story_members, whose own select policy calls
-- one. Each therefore fails with 42501 for any session-client or browser read
-- today, and would leak member-wide if the helpers were ever re-granted.
-- Most had no role clause, so they also applied to anon.
--
-- Mapping (design.md finding 4):
--   * can_read_story (any member): data the app already shows every member.
--   * can_read_private_story (owner/GM): queues, advisor requests, canon
--     exceptions (GM override notes), invites, reports, share links, import
--     sources and assets.
--   * false: every insert/update/delete. The app writes all of these with the
--     service role (which bypasses RLS) or through security definer RPCs.
--   * dice: same meaning as before, membership test swapped for the granted
--     helpers instead of a story_members subquery.
--
-- Policy names are kept (drop if exists, then create), so rls_coverage.sql and
-- advisor baselines still match. Nothing is dropped without a replacement.
-- Table grants are not changed here.
--
-- Checked and left alone (no revoked helper, no story_members subquery):
--   research_jobs_select (owner of universe_drafts), universe_drafts_*,
--   story_premise_drafts_*, api_keys_*, user_preferences_*, profiles_*,
--   universes_* and universe_versions_select (granted
--   is_story_member_for_universe), universe_version_private_select,
--   chapter_private_flags_select, gatekeeper_rulings_select (granted
--   can_read_private_story), creator_viewer_links_select, creator_polls_select
--   (granted can_read_creator_data), voice_cast_select (granted
--   can_read_voice_cast), export_jobs_select (000031).
-- Handled by other slices: stories (8), chapters (6), chapter media rows (5),
-- usage_log (4), export_jobs_insert (2), storage.objects (1), and the
-- story_members write policies (11).

-- ---------------------------------------------------------------------------
-- 1. Member-visible reads: can_read_story
-- ---------------------------------------------------------------------------

-- 20260812000001:88 (is_story_member). Members see the roster today in the
-- app (service role); the sibling change reads it to resolve roles.
drop policy if exists story_members_select on story_members;
create policy story_members_select on story_members
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260812000002:44. Entity private values are the sibling change's job
-- (player-privacy-and-profiles section 6); this keeps today's row rule.
drop policy if exists entities_select on entities;
create policy entities_select on entities
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260812000002:56
drop policy if exists entity_history_select on entity_history;
create policy entity_history_select on entity_history
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260812000003:51
drop policy if exists turns_select on turns;
create policy turns_select on turns
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260812000003:63. Member-wide by the sibling's Q4 decision.
drop policy if exists submissions_select on submissions;
create policy submissions_select on submissions
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260819000001:108. Gap: an arc summary may cover a chapter hidden later
-- (owner question Q7).
drop policy if exists arc_summaries_select on arc_summaries;
create policy arc_summaries_select on arc_summaries
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260821000001:27. Gatekeeper verdicts are shown to the proposing table.
drop policy if exists proposals_select on proposals;
create policy proposals_select on proposals
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260822000001:21
drop policy if exists turn_mode_changes_select on turn_mode_changes;
create policy turn_mode_changes_select on turn_mode_changes
  for select to authenticated
  using (public.can_read_story(story_id));

-- 20260908000001:30. Matches entity_reference_images_bucket_select (slice 1).
drop policy if exists entity_reference_images_select on entity_reference_images;
create policy entity_reference_images_select on entity_reference_images
  for select to authenticated
  using (public.can_read_story(story_id));

-- ---------------------------------------------------------------------------
-- 2. Manager-only reads: can_read_private_story
-- ---------------------------------------------------------------------------

-- Queues: hold prompts and error text. The app's pending indicators read them
-- with the service role (lib/engine/story-context.ts), so nothing changes in
-- the app. 20260812000005:33, 20260819000001:51, 20260823000006:32.
drop policy if exists extraction_queue_select on extraction_queue;
create policy extraction_queue_select on extraction_queue
  for select to authenticated
  using (public.can_read_private_story(story_id));

drop policy if exists memory_queue_select on memory_queue;
create policy memory_queue_select on memory_queue
  for select to authenticated
  using (public.can_read_private_story(story_id));

drop policy if exists image_prompt_queue_select on image_prompt_queue;
create policy image_prompt_queue_select on image_prompt_queue
  for select to authenticated
  using (public.can_read_private_story(story_id));

-- 20260906000002:26. GM authoring requests and model output.
drop policy if exists world_advisor_requests_select on world_advisor_requests;
create policy world_advisor_requests_select on world_advisor_requests
  for select to authenticated
  using (public.can_read_private_story(story_id));

-- 20260821000001:50. Canon exceptions are GM override notes (the table comment
-- calls them that); was member-wide.
drop policy if exists canon_exceptions_select on canon_exceptions;
create policy canon_exceptions_select on canon_exceptions
  for select to authenticated
  using (public.can_read_private_story(story_id));

-- 20260820000001:44, 20260820000002:21, 20260823000005:27: already intended
-- owner/GM through is_story_role.
drop policy if exists story_invites_select on story_invites;
create policy story_invites_select on story_invites
  for select to authenticated
  using (public.can_read_private_story(story_id));

drop policy if exists story_reports_select on story_reports;
create policy story_reports_select on story_reports
  for select to authenticated
  using (public.can_read_private_story(story_id));

drop policy if exists share_links_select on share_links;
create policy share_links_select on share_links
  for select to authenticated
  using (public.can_read_private_story(story_id));

-- 20260906000003:21, :47. Owner question Q8 (recommendation: manager-only,
-- matching story_import_assets_bucket_select in slice 1).
drop policy if exists story_import_sources_select on story_import_sources;
create policy story_import_sources_select on story_import_sources
  for select to authenticated
  using (public.can_read_private_story(story_id));

drop policy if exists story_import_assets_select on story_import_assets;
create policy story_import_assets_select on story_import_assets
  for select to authenticated
  using (public.can_read_private_story(story_id));

-- ---------------------------------------------------------------------------
-- 3. Browser writes refused. The server writes these with the service role
-- or through security definer RPCs, both of which bypass RLS.
-- ---------------------------------------------------------------------------

-- entities: 20260812000002:47, :53; update replaced at 20260820000003:10.
drop policy if exists entities_insert on entities;
create policy entities_insert on entities
  for insert to authenticated
  with check (false);

drop policy if exists entities_update on entities;
create policy entities_update on entities
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists entities_delete on entities;
create policy entities_delete on entities
  for delete to authenticated
  using (false);

-- entity_history: 20260812000002:59. Rule 3 holds: history rows are written
-- only on the service-role path, which already writes them.
drop policy if exists entity_history_insert on entity_history;
create policy entity_history_insert on entity_history
  for insert to authenticated
  with check (false);

-- turns: 20260812000003:54, :57, :60.
drop policy if exists turns_insert on turns;
create policy turns_insert on turns
  for insert to authenticated
  with check (false);

drop policy if exists turns_update on turns;
create policy turns_update on turns
  for update to authenticated
  using (false)
  with check (false);

drop policy if exists turns_delete on turns;
create policy turns_delete on turns
  for delete to authenticated
  using (false);

-- submissions: 20260812000003:67, :78. Rule 4 is unaffected: submissions are
-- written by the server action with the service role.
drop policy if exists submissions_insert on submissions;
create policy submissions_insert on submissions
  for insert to authenticated
  with check (false);

drop policy if exists submissions_update on submissions;
create policy submissions_update on submissions
  for update to authenticated
  using (false)
  with check (false);

-- story_invites: 20260820000001:47, :50. Join goes through the security
-- definer join_story_via_invite.
drop policy if exists story_invites_insert on story_invites;
create policy story_invites_insert on story_invites
  for insert to authenticated
  with check (false);

drop policy if exists story_invites_update on story_invites;
create policy story_invites_update on story_invites
  for update to authenticated
  using (false)
  with check (false);

-- story_reports: 20260820000002:24; update at 20260825000001:37.
drop policy if exists story_reports_insert on story_reports;
create policy story_reports_insert on story_reports
  for insert to authenticated
  with check (false);

drop policy if exists story_reports_update on story_reports;
create policy story_reports_update on story_reports
  for update to authenticated
  using (false)
  with check (false);

-- canon_exceptions: 20260821000001:53. Append-only; no update/delete policy
-- existed and none is added.
drop policy if exists canon_exceptions_insert on canon_exceptions;
create policy canon_exceptions_insert on canon_exceptions
  for insert to authenticated
  with check (false);

-- turn_mode_changes: 20260822000001:24.
drop policy if exists turn_mode_changes_insert on turn_mode_changes;
create policy turn_mode_changes_insert on turn_mode_changes
  for insert to authenticated
  with check (false);

-- share_links: 20260823000005:30, :33.
drop policy if exists share_links_insert on share_links;
create policy share_links_insert on share_links
  for insert to authenticated
  with check (false);

drop policy if exists share_links_update on share_links;
create policy share_links_update on share_links
  for update to authenticated
  using (false)
  with check (false);

-- entity_reference_images: 20260908000001:33, :36 (lib/engine/entity-images.ts
-- writes with the service role). Bucket insert/delete were refused in slice 1.
drop policy if exists entity_reference_images_insert on entity_reference_images;
create policy entity_reference_images_insert on entity_reference_images
  for insert to authenticated
  with check (false);

drop policy if exists entity_reference_images_delete on entity_reference_images;
create policy entity_reference_images_delete on entity_reference_images
  for delete to authenticated
  using (false);

-- ---------------------------------------------------------------------------
-- 4. Dice (20261123000020:175-186, 20261123000024:29). These were already
-- "to authenticated" but subqueried story_members, so they inherited
-- story_members_select's 42501. Meaning is unchanged:
--   * a roll is visible to members unless hidden from them; hidden rolls with
--     hidden_audience = 'all_members' stay member-visible; owner/GM see all;
--   * an override follows its roll's visibility;
--   * roll events are member-visible;
--   * turn plans are owner/GM only.
-- Writes stay on the security definer dice functions; grants are unchanged.
-- ---------------------------------------------------------------------------
drop policy if exists dice_rolls_select on dice_rolls;
create policy dice_rolls_select on dice_rolls
  for select to authenticated
  using (
    public.can_read_story(story_id)
    and (
      not hidden
      or hidden_audience = 'all_members'
      or public.can_read_private_story(story_id)
    )
  );

-- The subquery on dice_rolls is itself filtered by dice_rolls_select above,
-- which now uses only granted helpers. The explicit visibility test is kept
-- so the meaning does not depend on that.
drop policy if exists dice_roll_overrides_select on dice_roll_overrides;
create policy dice_roll_overrides_select on dice_roll_overrides
  for select to authenticated
  using (
    public.can_read_story(story_id)
    and exists (
      select 1
      from dice_rolls r
      where r.id = dice_roll_overrides.roll_id
        and r.story_id = dice_roll_overrides.story_id
        and (
          not r.hidden
          or r.hidden_audience = 'all_members'
          or public.can_read_private_story(r.story_id)
        )
    )
  );

drop policy if exists dice_roll_events_select on dice_roll_events;
create policy dice_roll_events_select on dice_roll_events
  for select to authenticated
  using (public.can_read_story(story_id));

drop policy if exists dice_turn_plans_select on dice_turn_plans;
create policy dice_turn_plans_select on dice_turn_plans
  for select to authenticated
  using (public.can_read_private_story(story_id));
