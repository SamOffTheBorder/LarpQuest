-- Phase 8: retain completed narrator-generation time for reading-flow
-- observability. This is nullable because imported and pre-existing chapters
-- were not written by the measured generation path.
alter table chapters
  add column if not exists generation_duration_ms bigint
  check (generation_duration_ms is null or generation_duration_ms >= 0);

comment on column chapters.generation_duration_ms is
  'Elapsed milliseconds for a successful narrator generation. Diagnostic only; never gates publication.';

-- No policy is added: chapters already has RLS enabled and its policies are
-- gated through story_members. This additive column inherits that protection.
