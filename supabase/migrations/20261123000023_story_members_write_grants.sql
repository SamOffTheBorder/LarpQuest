-- Direct membership writes must not depend on policy helper execute grants for safety.
-- This repeats safely and leaves existing write policies unreachable until the owner approves their removal (handoffs/2026-11-22-builder-membership-write-grants.md).
revoke insert, update, delete, truncate, references, trigger on public.story_members from anon, authenticated;
