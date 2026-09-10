-- character-action-labels-and-gatekeeping:
--   1. a per-account label style for the turn panel's character-action sections
--   2. a per-submission owner/GM "take as fact" flag that bypasses the Gatekeeper
--   3. a submission_id link on canon_exceptions so a bypass is audited exactly
--      once even across turn retries
--
-- No RLS policy changes are needed:
--   - user_preferences policies already scope every operation to
--     user_id = (select auth.uid()); character_action_label is per-user, never
--     story data, so story_members gating does not apply.
--   - submissions insert/update policies already require
--     user_id = (select auth.uid()) and an open turn; take_as_fact rides those.
--     The owner/GM-only rule on *setting it true* is enforced in the engine
--     write path (createSubmission / updateSubmission), the same place the
--     "owner/GM may submit for any entity" rule already lives.
--   - canon_exceptions is member-readable and owner/GM-writable through
--     story_members; submission_id is a plain nullable FK that rides those.

alter table user_preferences
  add column character_action_label text not null default 'player-prefixed'
    check (character_action_label in ('player-prefixed', 'plain', 'name-only'));

alter table submissions
  add column take_as_fact boolean not null default false;

alter table canon_exceptions
  add column submission_id uuid references submissions(id) on delete set null;

-- One audit row per bypassed submission: a turn retry re-runs the ruling pass
-- and must not stack a second canon_exceptions row for the same action.
create unique index canon_exceptions_submission_uniq
  on canon_exceptions (submission_id)
  where submission_id is not null;
