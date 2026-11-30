## Why

The owner delegated two items on 2026-11-24: item 8 ("you figure it out") and item 32 ("go ahead" with the recommendations). Both come from the same root cause. **The database row rules are looser than the server filtering the app applies, and the old helper functions those rules call (`is_story_member`, `is_story_owner`, `is_story_role`) are not executable by `authenticated`** (revoked in `20260813000001_harden_helper_functions.sql:28-29` and `20260820000004_harden_invite_functions.sql:7`).

That combination has two effects at once:

- **Latent over-exposure.** If anyone re-granted the old helpers, about 49 member-wide policies on 24 tables would switch on. Every member could then read raw chapter prose with GM-note paragraphs, hidden, archived and rolled-back chapters, the whole `stories.turn_config` (arc plan and draft), `stories.world_ledger` (GM-private premise triggers and hook gates), queued and failed media rows with prompts and error text, and media files for hidden chapters. They could also update chapters.
- **Live breakage.** Postgres checks function EXECUTE when it initialises a policy expression. So a query on any table, or any `storage.objects` read in any bucket, whose permissive policy set contains a call to a revoked helper fails with 42501. A `bucket_id` filter does not short-circuit this. This already breaks `supabase/tests/export_jobs_requester_only.sql`, story search, the spending page and the per-story spend cap. It broke the first version of the character-sheet export, which has since moved to the service role.

Today nothing leaks only because every working read goes through the service role and app-level filtering. The owner's direction is that this stays the access model: the browser does not read story content directly. The database must still refuse anything the app would refuse, so that one mistaken session-client read or one re-grant cannot expose GM material.

## What Changes

There are eleven independent slices, smallest first (details, file:line evidence and deploy order are in `design.md`):

1. **Policy helpers and storage policies.** New granted helpers `can_read_story`, `storage_object_story_id` and `can_read_chapter_media_object`. Replace every storage policy that calls a revoked helper. This unblocks the export-jobs SQL test.
2. **`export_jobs_insert`.** Replace the revoked-helper call. Browser inserts are refused, because the app inserts with the service role.
3. **App prerequisites (Builder, `apps/web`).** Move three session-client calls that error today to the service role with an explicit membership or ownership assertion: search, spending page, story spend cap. (The sheet export already made this move.)
4. **`usage_log`.** Add an own-rows policy and replace the member policy.
5. **Chapter media rows.** Members see only complete media of visible chapters. `prompt` and `error` are hidden from `authenticated` by column grants.
6. **`chapters`.** Reads are limited to managers (owner and GM). Browser insert, update and delete are refused.
7. **Search without GM notes.** An immutable `strip_gm_note_paragraphs(text)` function, mirroring `lib/markdown/gm-notes.ts`, feeds `chapters.search_vector` and the `search_story` headline for non-managers.
8. **`stories`, `turn_config` and `world_ledger`.** `stories_select` uses a granted helper. `turn_config` and `world_ledger` (GM-private premise triggers and hook gates) are no longer selectable by `authenticated`.
9. **Manager-only store.** New tables `chapter_gm_notes` and `story_arc_direction`, readable by managers only and written only by the service role. Existing data is copied in first, then writers dual-write, then readers switch. Old columns and keys are never dropped in this change.
10. **Remaining policies.** Every other policy that calls a revoked helper is rewritten onto granted helpers, keeping its name. This includes the dice policies that subquery `story_members`. An inventory test asserts that no policy references a revoked helper.
11. **`story_members` dead write policies** become `false`. Dropping them needs owner approval.

The build-plan phase is Phase 8 (Polish) hardening. It extends Phase 5 (Multiplayer: membership) and the GM-only visibility work after Phase 6, and pulls nothing forward.

## Capabilities

### New Capabilities

- `database-privacy`: database-level refusal that matches the app's visibility rules. It covers granted policy helpers, the deny-by-default rule for revoked helpers, manager-only chapter and arc data, media visibility, and the policy inventory.

### Modified Capabilities

- `full-text-search`: GM-note paragraphs are never indexed or returned to non-managers. This is added as `## ADDED Requirements`, and no existing requirement text is replaced.

## Impact

- **Migrations:** ten drafts (slice 3 is app code and has no SQL) in `openspec/changes/database-privacy-hardening/draft-migrations/`. They are additive and re-runnable (`create or replace`, `drop policy if exists` then `create policy`, `if not exists`). The Manager copies each into `supabase/migrations/` under the next free timestamp when its slice is approved. Nothing is applied by this change's planning step.
- **Tests:** seven drafts in `draft-migrations/tests/`, in the house style of `supabase/tests/export_jobs_requester_only.sql`.
- **Code areas (Builder handoffs, not this plan):** `lib/engine/search.ts`, `app/settings/spending/page.tsx`, `lib/ai/spend-actions.ts`, `lib/engine/world-authoring.ts`, `lib/engine/turns.ts`, and the chapter publish, revision and import paths that write GM notes. These are slices 3 and 9.
- **Model roles touched:** none. No model call is added, removed or changed.
- **Dependencies:** none.
- **Sibling change:** `player-privacy-and-profiles` should adopt `can_read_story` in place of the revoked `is_story_member`. Conflicts are listed in `design.md` section 11.

## Non-goals

- Browser realtime or any direct browser read of story content. Section 8 of the design says what that would need. It is an owner question.
- Dropping `stories.turn_config.arc_plan`, `arc_plan_draft`, GM-note text in `chapters.prose`, or any policy. Each needs owner approval.
- Re-granting `is_story_member`, `is_story_owner` or `is_story_role` to `authenticated`.
- Sealed (player-hidden) submissions. This is the sibling's Q4 follow-up.
- Protection from the database operator or the service-role key holder.
- Any genre, universe or media-type conditional.
