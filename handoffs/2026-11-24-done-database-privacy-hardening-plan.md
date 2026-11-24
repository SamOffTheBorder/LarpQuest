# Done note: database privacy hardening plan (owner items 8 and 32)

**By:** Claude Opus 5.5 (planner subagent of the Manager)  **Date:** 2026-11-24  **Handoff:** brief passed in the subagent prompt (no handoff file); change at `openspec/changes/database-privacy-hardening/`

## Result
Done: proposal, design, specs and tasks are complete, along with ten draft migrations and seven draft SQL tests. `openspec validate --strict` passes. Nothing was applied or executed.

## What was done

- **Root cause (design §1).** The database row rules are looser than the server filtering, and most of them call `is_story_member`, `is_story_owner` and `is_story_role`, which were revoked from `authenticated` (`20260813000001:28-29`, `20260820000004:7`).
  - Postgres checks function EXECUTE when it builds the permissive policy set. So every policy on a table that calls a revoked helper raises 42501 for the whole query, even where another policy would allow the row.
  - On `storage.objects` all buckets share one policy set, so one revoked call breaks reads of every bucket.
  - A policy that subqueries `story_members` inherits `story_members_select`'s 42501. This is the dice case.
- **Approach.** Replace each policy with a call to a granted `security definer` helper, keeping the policy names, scoping every policy `to authenticated`, and setting browser writes to `false`.
  - The old helpers are never re-granted.
  - Owner direction is kept: access stays server-only, and GM notes and arc direction move to a manager-only store, not a restricted player view.
- **Specs** cover story-access-policies, the manager store, chapter media visibility, chapters manager-only and full-text-search. They are written as ADDED requirements.

**Draft migrations** (`openspec/changes/database-privacy-hardening/draft-migrations/`). All are additive and re-runnable. Slice 3 is Builder app code, so it has no SQL.

| Slice | Draft | What it does |
|---|---|---|
| 1 | `20261124000001_policy_helpers_and_storage.sql` | Adds `can_read_story`, `storage_object_story_id` and `can_read_chapter_media_object`. Replaces the four bucket select policies. Sets reference-image insert and delete to `false`. Unblocks `supabase/tests/export_jobs_requester_only.sql`. |
| 2 | `20261124000002_export_jobs_insert.sql` | Sets `export_jobs_insert` to `false` (Q5). |
| 4 | `20261124000004_usage_log_select.sql` | Adds `usage_log_select_own` (own rows) and `usage_log_select` (managers of the story). |
| 5 | `20261124000005_chapter_media_rows.sql` | Adds `can_read_chapter_media`. Players see only complete media of visible chapters. The column grants exclude `chapter_images.prompt` and `error` and `chapter_videos.error` (Q4). |
| 6 | `20261124000006_chapters_manager_only.sql` | `chapters_select` becomes `can_read_private_story`. Writes become `false`, and the write grants are revoked. |
| 7 | `20261124000007_search_without_gm_notes.sql` | Adds `strip_gm_note_paragraphs` (immutable). `chapters.search_vector` is regenerated from stripped prose with `SET EXPRESSION`. `search_story` is redefined so its snippets carry no GM notes. |
| 8 | `20261124000008_stories_select_and_turn_config.sql` | `stories_select` becomes `can_read_story`. `stories_update` becomes owner via the granted helper. `stories_delete` becomes `false`. `turn_config` is removed from the column grant, using a `do` block over `information_schema.columns`. |
| 9 | `20261124000009_manager_store.sql` | Adds `chapter_gm_notes` and `story_arc_direction`, manager-read and service-write. Adds `backfill_manager_store()`, which is service_role only, returns `(arc_rows, note_rows, skipped_long_notes)`, and is not run by the migration. |
| 10 | `20261124000010_remaining_policy_replacements.sql` | Replaces 42 policies, including all four dice policies. |
| 11 | `20261124000011_story_members_dead_policies.sql` | Sets the dead `story_members` insert, update and delete policies to `false` (Q6). |

**Draft tests** (`draft-migrations/tests/`). All use the house style of `export_jobs_requester_only.sql`: synthetic actors and prose, real role switches, rolled back. Each fails before its slice and passes after it.

| Test | Slice |
|---|---|
| `storage_policies_granted_helpers.sql` | 1 |
| `usage_log_own_rows.sql` | 4 |
| `chapter_media_visibility.sql` | 5 |
| `chapters_manager_only.sql` | 6 |
| `search_without_gm_notes.sql` | 7 |
| `manager_store.sql` | 9 |
| `policy_inventory_no_revoked_helpers.sql` | 10 and 11 |

More on the inventory test:
- It is a catalog guard that later migrations must also pass, including the sibling change's.
- It checks that no policy calls a revoked helper and that no policy outside `story_members` reads `story_members`.
- It checks that no public-role policy calls a story helper, and that all 65 policies this change creates exist and are `to authenticated` only.
- It checks that the old helpers stay revoked.

**Doc fixes made this session:**
- proposal.md: "eleven drafts" became ten.
- design.md §3: the dynamic column grant is now described.
- design.md §4: the over-long note skip and count is now described.
- design.md §12: the test-structure wording now matches the tests.
- tasks.md 9.2 and 9.3: the whole-database backfill scan and the `skipped_long_notes` review are now described.

## Checks

| Check | Result | Output or evidence |
|---|---|---|
| `openspec validate database-privacy-hardening` | pass | `Change 'database-privacy-hardening' is valid` (exit 0) |
| `openspec validate database-privacy-hardening --strict` | pass | `Change 'database-privacy-hardening' is valid` (exit 0) |
| `openspec status --change database-privacy-hardening` | pass | `Progress: 4/4 artifacts complete` (proposal, design, specs and tasks) |
| Drafts in `draft-migrations/` only; nothing in `supabase/migrations/` or `apps/web` | pass | No file was written outside `openspec/changes/database-privacy-hardening/` and this note |
| Every created policy is `to authenticated` | pass | A grep over the drafts finds 65 `create policy` statements and 65 `to authenticated` clauses, and none to public or anon. The inventory test's expected list has the same 65 names. |
| Draft SQL tests run | skipped | No database commands, per the brief |

## Failed or skipped

- **Nothing was applied, and no SQL was executed.** The seven tests have not been run. Their pass and fail claims are reasoned, not observed. Expect small fixture fixes when the Manager first runs them locally, for example a NOT NULL column on `chapters`, `chapter_images` or `stories` that the fixtures do not set.
- **Caveats to verify at apply time:**
  - **Slice 7 needs PostgreSQL 17** for `alter table ... alter column ... set expression`. On an older server the column must be dropped and re-added, which is an owner-approved change because it is a drop.
  - **Unicode trim parity.** `strip_gm_note_paragraphs` trims whitespace with Postgres rules, while `lib/markdown/gm-notes.ts` uses JS `trim()`, which also strips Unicode spaces such as NBSP. A paragraph that begins with an exotic space could be classified differently. The parity test in task 9.5 should include one such fixture.
  - The `manager_store.sql` test calls `backfill_manager_store()`, which scans the whole database. Run it locally only. It is rolled back.

## Questions for the owner

| Question | Recommendation |
|---|---|
| Q1. Strip GM notes out of `chapters.prose` once the manager store is live? | Not yet. Revisit after a month of dual-write parity. This is a gate, because it can only be undone from backups. |
| Q2. Browser realtime for submissions or chapters? | No. Use server-driven updates or polling. Slice 10 plus publication membership is the path if it is ever wanted. |
| Q3. Remove `arc_plan` and `arc_plan_draft` from `turn_config` after the readers switch? | Yes, after one clean full arc, in a separate owner-approved migration. |
| Q4. Should managers keep browser access to `chapter_images.prompt` and `error`? | No. The server reads them with the service role. |
| Q5. `export_jobs_insert`: `false`, or member-and-requester? | `false`. Exports start from a server action. |
| Q6. Drop the dead `story_members` write policies? | Keep them as `false`. Dropping them needs owner approval and is cosmetic. |
| Q7. Arc summaries of chapters that are later hidden? | Leave them member-readable now. A follow-up should mark the arc summary for regeneration when a chapter is hidden. |
| Q8. Make the `story-import-assets` bucket and rows manager-only? | Yes. |

## Live bugs found (root causes; reported, not fixed; slice 3 Builder work)

1. **Story search fails whenever a chapter matches** (`lib/engine/search.ts:55, 70-72`). After `search_story` returns, the session-client read of `chapters` hits `chapters_select`, which calls the revoked `is_story_member`, and fails with 42501. Root cause: the defence-in-depth read assumed member RLS works. Fix: read the chapters with the service role once `search_story` has proved membership.
2. **Sheet export.** This was the same class of bug: a session-client read of `story_members`. It is already fixed in the working tree, which uses the service role after `isMember`. Only the sibling's wording remains to change.
3. **The spending page always shows 0** (`app/settings/spending/page.tsx:14-18`). Root cause: `usage_log_select` is keyed on story membership, not row ownership, and calls a revoked helper. The page also swallows the read error. Fixed by slice 4 plus the page surfacing errors.
4. **Setting a per-story spend cap always fails** (`lib/ai/spend-actions.ts:78-82`). Root cause: `stories_update` calls the revoked `is_story_owner`. Fix: check ownership server-side and write with the service role (slice 3), or rely on slice 8.
5. **Live submission presence never updates** (`lib/realtime/presence.ts:119-124`). Root cause: `submissions` is not in the `supabase_realtime` publication, and its select policy would error anyway. Realtime was assumed and never wired. The fix is Q2.
6. **Dice policies (latent).** They subquery `story_members` and inherit its 42501. This is not user-visible today, because `lib/engine/dice.ts` uses the service role only. Slice 10 replaces all four policies.

## Other notes for the Manager

- **Verified fine, no change needed:**
  - research_jobs, universe_drafts and story_premise_drafts;
  - api_keys, user_preferences and profiles;
  - universes and universe_versions;
  - universe_version_private, chapter_private_flags and gatekeeper_rulings;
  - the creator_* tables and voice_cast;
  - export_jobs_select;
  - stories_insert, which applies to public but checks `owner_id = auth.uid()` and calls no helper.
- **Narrowed:** `canon_exceptions_select` becomes manager-only. The queues (extraction, memory, image prompt and world advisor) are manager-only.
- **Session-client RPCs that must keep working:** `transfer_story_ownership`, `leave_story`, `join_story_via_invite` and `search_story`. They are `security definer`, and the drafts do not touch their grants except the `search_story` redefinition in slice 7.
- **Service-role writers are unaffected,** because the service role bypasses RLS. They are listed per finding in design §3.

## Consistency with `player-privacy-and-profiles` (design §11)

The two changes share one helper pattern and no tables. `chapter_gm_notes` (GM notes split out of chapter prose) is distinct from the sibling's `player_gm_notes` (player-to-GM notes).

Conflicts the sibling must resolve:

1. **Revoked helpers in the sibling's design.**
   - `story_gm_privacy` select (sibling design line 221) and `character_voice_choices` select (line 377) are written with `is_story_member`. Use `can_read_story`.
   - Line 340 uses `is_story_role`. Use `can_read_private_story`, or a new narrow granted helper.
   - `has_site_role` must be created in the 000031 granted style.
2. **The sibling's section 7 and task 4.9 rely on session-client reads with RLS deciding.** That fails today, and it conflicts with the owner's server-only direction. Recommendation: assert membership server-side, read with the service role, and keep RLS on the private tables as the backstop. If the sibling keeps session-client reads, slice 10 must land first.
3. **Both changes redefine `search_story` and a `search_vector`** (the sibling changes entities; this change changes chapters). One definition must carry both. Whichever lands second rebases on the first.
4. **The sibling's avatar bucket policies (its slice 9)** must use granted helpers only. One revoked call in any bucket breaks every bucket.
5. **Sibling helpers must not subquery `story_members`** in a policy. Read it inside `security definer` functions.
6. **The sibling's no-peek helpers** should build on `can_read_private_story`.

The new inventory test enforces points 1, 4 and 5 for any later migration.

## Review
**Reviewer:** not yet reviewed. Needs a different model, preferably Codex B on Sol, to review the drafts and tests against design §1-§13 before slice 1 is applied.

## Next

1. Send the plan for review (Codex B) with the drafts and tests as the artifact and design.md as the standard.
2. After review, apply slice 1 locally and run its test plus `export_jobs_requester_only.sql`, `rls_coverage.sql` and the advisors.
3. Dispatch slice 3 (search.ts, the spending page and the spend-cap action) to the Builder, in parallel with slices 2 and 4.
4. Put Q1-Q8 in Needs My Input.
