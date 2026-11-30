-- SUPERSEDED 2026-11-24 by drafts/story_moderation_terms.sql. DO NOT APPLY.
-- Reason: GM-only data must not be a column on stories (RLS does not hide
-- columns; see openspec/changes/database-privacy-hardening/design.md), and
-- the terms must be frozen into the turn's moderation claim. Kept for the
-- review record only (no deletes).
--
-- DRAFT ONLY (model-call-reduction, Slice 3, last task; owner decision 7).
-- Not a migration.
-- Implementer: copy into supabase/migrations/<timestamp>_stories_moderation_terms.sql
-- with a timestamp after the previous migration, then run locally:
--   supabase db reset
--   supabase/tests/rls_coverage.sql
--   supabase db advisors
--
-- Extra per-story pre-filter terms set by the owner or GM. Null means the
-- rating pack alone. A column on an existing table, so the existing stories
-- RLS policies apply unchanged. Writes go only through the owner/GM
-- settings action (requireRole(['owner','gm'])). RLS does not hide columns:
-- any story member can read this list with a direct select. If the owner
-- wants it hidden (owner decision 7), replace this with a
-- story_moderation_terms table whose select policy is owner/GM only, created
-- with RLS in the same migration.

alter table stories
  add column moderation_terms jsonb
  check (
    moderation_terms is null
    or (jsonb_typeof(moderation_terms) = 'array'
        and jsonb_array_length(moderation_terms) <= 200)
  );

comment on column stories.moderation_terms is
  'Optional array of extra moderation pre-filter terms (strings). Owner/GM only.';
