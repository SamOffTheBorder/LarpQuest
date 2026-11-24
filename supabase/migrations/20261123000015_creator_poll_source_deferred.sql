-- Overlapping FK detaches can temporarily reference a deleted parent while
-- another referential action from the same statement is still queued. Account
-- deletion, for example, nulls submissions.user_id and deletes creator_polls,
-- which then nulls source_creator_poll_id. PostgreSQL can recheck the unchanged
-- source on the first update of a row written by this transaction before the
-- second SET NULL executes. Check the completed cascade at commit instead.
begin;

alter table submissions
  alter constraint submissions_source_creator_poll_id_fkey deferrable initially deferred;

-- A turn deletion similarly detaches both the poll's turn and its submission;
-- story cleanup can also remove its entity. Each update can recheck the other
-- non-owning pointers before their own queued SET NULL actions have finished.
-- Ownership CASCADE FKs and all SET NULL actions themselves stay unchanged.
alter table creator_polls
  alter constraint creator_polls_turn_fkey deferrable initially deferred,
  alter constraint creator_polls_entity_fkey deferrable initially deferred,
  alter constraint creator_polls_submission_fkey deferrable initially deferred;

commit;
