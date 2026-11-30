-- Per-line speaker tags for a chapter (voice-lab-speaker-reliability, task 5.1).
--
-- A jsonb array of { line_index, speaker } written after publication by the
-- extraction worker. Nullable on purpose: chapters published before this
-- column, and chapters whose tagging failed, simply have none, and readers
-- fall back to their own attribution.
--
-- No RLS change: `chapters` already has row-level security gated through
-- story membership (chapters_select / chapters_update), policies are
-- row-scoped, and there are no column grants on this table, so a new column
-- inherits the existing protection. Writes come from the service role.

alter table chapters add column speaker_tags jsonb;

comment on column chapters.speaker_tags is
  'Array of {line_index, speaker}; line_index is a 0-based index into prose split on newlines. Null when absent.';
