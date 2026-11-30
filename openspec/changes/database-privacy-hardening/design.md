# Database privacy hardening: design

Planner: Claude subagent, 2026-11-24. Owner-delegated items 8 and 32. Nothing in this document has been applied. Draft SQL is in `draft-migrations/`; it is not in `supabase/migrations/`.

## 1. Root cause and evidence

**Root cause.** The policies were written when `is_story_member`, `is_story_owner` and `is_story_role` were callable by `authenticated`. They were later revoked:

- `20260813000001_harden_helper_functions.sql:28-29` revoked `is_story_member` and `is_story_owner`;
- `20260820000004_harden_invite_functions.sql:7` revoked `is_story_role`.

The policies were never rewritten. Story access moved to the service role with app-level filtering.

That left two problems:

1. The policies still describe a member-wide model that is looser than the app's.
2. Each one is now a trap. Postgres checks EXECUTE on every function in a policy expression when it initialises the plan, so one permissive policy that calls a revoked helper errors the whole query (SQLSTATE 42501).

Three details make the trap wider than it looks:

- **Storage.** `storage.objects` policies are OR'd across all buckets. One bucket's bad policy breaks reads in every bucket, and a `bucket_id = '...'` guard does not short-circuit it.
- **Subqueries.** A policy that subqueries another table triggers that table's RLS. For example, the dice policies in `20261123000020:175,179,184` and `20261123000024:29` subquery `story_members`, whose `story_members_select` calls `is_story_member`, so they error too.
- **Default role.** Policies without a `to` clause apply to `public`, so `anon` evaluates them as well.

**Approved pattern.** `20261123000031_export_jobs_requester_only.sql` and `20261123000030_voice_cast.sql` show it:

- a narrow `language sql stable security definer set search_path = public, pg_temp` helper that reads `story_members` itself;
- `revoke all ... from public, anon, authenticated; grant execute ... to authenticated, service_role`;
- policies `to authenticated`, recreated with `drop policy if exists` then `create policy`.

`20261122000002_gm_only_rule_visibility.sql:27-42` (`can_read_private_story`) is the owner/GM equivalent.

**Verified access paths.** Every read and write of `chapters`, `stories`, `chapter_images`, `chapter_videos` and the arc plan goes through `createServiceRoleClient()`, except the session-client calls in section 10.

- Browser Supabase clients exist only in `universes/[draftId]/review/jobs-status-bar.tsx:5` (research_jobs, which works) and `lib/realtime/presence.ts:5` (broken, section 10).
- Server session-client calls (`await createClient()`) are listed at the end of section 10. The remainder are auth, own-row preference tables and RPCs.

## 2. Principles

1. **Deny by default.** Never re-grant the revoked helpers. Re-granting would switch on every member-wide policy at once, including member update on `chapters`, before the replacements are in place.
2. **One helper set, shared with the sibling change.** All are `security definer`, read tables internally (so no RLS recursion), and are granted to `authenticated` and `service_role`.

   | Helper | True when | Status |
   |---|---|---|
   | `can_read_story(p_story_id)` | caller is any member of the story | new (slice 1); same body as the existing `can_read_voice_cast` |
   | `can_read_private_story(p_story_id)` | caller is owner or GM | exists (`20261122000002:27`) |
   | `storage_object_story_id(p_name)` | n/a: immutable; returns the first folder as uuid, or null when malformed | new (slice 1) |
   | `can_read_chapter_media_object(p_bucket, p_name)` | manager, or member and the object belongs to a complete media row of a visible chapter | new (slice 1) |
   | `can_read_chapter_media(p_story_id, p_chapter_id, p_status)` | same rule, for table rows | new (slice 5) |
   | `strip_gm_note_paragraphs(p_prose)` | n/a: immutable; prose without GM-note paragraphs | new (slice 7) |

   `can_read_voice_cast` stays. It is functionally identical to `can_read_story`. A later tidy-up may point `voice_cast_select` at `can_read_story`, but that is not needed.
3. **Keep policy names.** Each replacement uses `drop policy if exists X` then `create policy X`, so `rls_coverage.sql` and any advisor baselines keep matching.
4. **Browser writes are refused where the app writes with the service role.** The policy becomes `with check (false)` / `using (false)` rather than being dropped (hard rule 1: no deletes without owner approval).
5. **Every new table enables RLS in the same migration** (rule 5), revokes `anon` and grants `authenticated` only what a policy allows.
6. **Column grants hide columns; RLS cannot.** Where a member may see a row but not a column (`prompt`, `error`, `turn_config`, `world_ledger`), the column is left out of the `authenticated` column grant.
7. **No genre, universe or media-type conditionals.** "Media" in the helper names means the chapter-media tables, not a media type. The visibility rule is the same for images and videos.

## 3. Findings: fix, alternatives, readers and writers

### Finding 1: `chapters` RLS lets members read raw prose, GM notes and hidden chapters, and update chapters

- **Policies:**
  - `chapters_select` (`20260812000004:34`), `chapters_insert` (:37) and `chapters_update` (:40) call `is_story_member`;
  - `chapters_delete` (:44) calls `is_story_owner`.
- **Lifecycle columns:**
  - `hidden_at` and `hidden_by` (`20260825000001:50-52`; its comment says hiding is app-level only);
  - `rolled_back_at` (`20260813000004:13`);
  - `archived_at` (`20260905000003:18`).
- **Readers:**
  - Session client: only `lib/engine/search.ts:70-72` (errors today; slice 3 moves it to the service role).
  - Service role:
    - `lib/engine/chapters.ts:150, 366, 377, 469, 497, 517`
    - `lib/engine/turns.ts:892, 1333`
    - `lib/engine/export.ts:68`
    - `lib/engine/share-links.ts:171`
    - `lib/engine/baseline.ts:57`
    - `lib/engine/beat-check.ts:147`
    - `lib/engine/canon-exceptions.ts:157`
    - `lib/engine/chapter-revision.ts:80, 109`
    - `lib/engine/chapter-video.ts:95`
    - `lib/engine/consistency-report.ts:46`
    - `lib/engine/extraction-worker.ts:60, 98`
    - `lib/engine/image-prompts.ts:165`
    - `lib/engine/memory-worker.ts:84, 136`
    - `lib/engine/reports.ts:104`
    - `lib/memory/generate.ts:113`
    - `lib/engine/chapter-illustration.ts:158, 204`
    - `app/stories/[storyId]/illustration-actions.ts:39`
    - `inngest/functions/generate-chapter-video.ts:59`
  - Rendering: `components/chapter-prose.tsx:94` splits GM notes out for display.
- **Writers (all service role):**
  - the publish RPCs called from `lib/engine/turns.ts`;
  - `lib/engine/chapter-illustration.ts:164`, `lib/engine/image-prompts.ts:118`;
  - `lib/engine/extraction-worker.ts:82`, `lib/engine/memory-worker.ts:69`, `lib/memory/generate.ts:123`;
  - `lib/import/campaign-importer.ts:357, 420`, `lib/import/campaign-importer-configured.ts:125, 131`;
  - `lib/engine/chapter-revision.ts`.
- **Fix (slice 6, `draft-migrations/20261124000006_chapters_manager_only.sql`):**
  - `chapters_select` becomes `using (can_read_private_story(story_id))`, `to authenticated`.
  - `chapters_insert`, `chapters_update` and `chapters_delete` become `false`.
  - Table grants for `authenticated` are cut to `select`.
  - Managers keep row access, including hidden chapters (they hid them). Players have no direct row access.
- **Alternatives:**

  | Option | Assessment | Decision |
  |---|---|---|
  | (a) A member select limited to visible chapters, with a column grant that hides `prose` and exposes a stripped copy | Needs a second prose column kept in sync, and duplicates server rendering | Rejected under the owner's server-only direction |
  | (b) A `security definer` RPC returning stripped prose for players | Viable later if browser reads are wanted (section 8) | Not built now |
  | (c) Leave select member-wide and only fix the helper | Restores the leak the moment the helper works | Rejected |

### Finding 2: `stories_select` exposes all of `turn_config` (arc plan and draft) and `world_ledger`

- **Policies (`20260812000001`):**
  - `stories_select` :74 calls `is_story_member(id)`;
  - `stories_update` :82 and `stories_delete` :85 call `is_story_owner`;
  - `stories_insert` :79 is `owner_id = auth.uid()` and is fine.
- **`turn_config` readers (all service role):**
  - `lib/engine/stories.ts:133` (`STORY_COLUMNS`), 155, 187, 219, 256, 328, 413, 434, 462
  - `lib/engine/turns.ts:247, 1324` (arc directions at 1419)
  - `lib/engine/world-authoring.ts:228, 252, 332, 358, 375, 722`
  - `lib/engine/mode-switching.ts:77, 134, 193, 221, 249`
  - `lib/engine/chapter-illustration.ts:68, 127, 191`
  - `lib/engine/chapter-video.ts:64, 108`
  - `lib/engine/deadlines.ts:83`
  - `lib/engine/image-prompts.ts:166`
  - `lib/engine/chapter-revision.ts:104`
  - `app/stories/[storyId]/illustration-actions.ts:45`
- **`world_ledger` is exposed the same way** (GM-private premise triggers and hook gates). Its readers are also service role: `lib/engine/stories.ts:137` (`STORY_COLUMNS`), `turns.ts:1398`, `chapter-revision.ts:105`, `premise-edit.ts:97`, `premise.ts:498`, `world/page.tsx:88` and `world-advisor.ts:180`. The advisor was the one member-reachable path; asking is now owner and GM only (tasks.md 8.0).
- **Arc plan writers:** `lib/engine/world-authoring.ts:341` (`arc_plan_draft`), 389 (remove draft) and 731 (`arc_plan`). Also `lib/engine/premise.ts:557`, which stashes a draft through the same path.
- **Session-client stories access:** `lib/ai/spend-actions.ts:78-82` updates `spend_cap_usd`. It errors today because `stories_update` calls `is_story_owner`; see section 10.
- **Fix (slice 8, `20261124000008_stories_select_and_turn_config.sql`):**
  - `stories_select` becomes `using (can_read_story(id))`.
  - `stories_update` becomes `can_read_private_story(id) and owner_id = auth.uid()`, which keeps today's owner-only meaning.
  - `stories_delete` becomes `false`. The app deletes through the service role at `lib/engine/stories.ts:392`.
  - `turn_config` and `world_ledger` are removed from the `authenticated` column grant (`world_ledger.premise` holds GM-private triggers and hook gates; premise review F2). Members see the premise only through `publicPremise()`. `authenticated` gets `select` on every other current column. The draft grants these dynamically: a `do` block reads `information_schema.columns` and grants each column except `turn_config` and `world_ledger`, so a column added later is not granted until a migration grants it.
- **Medium term (slice 9):** the arc plan moves out of `turn_config` entirely (section 4). The column revoke is the immediate guard.
- **Alternatives:**

  | Option | Assessment | Decision |
  |---|---|---|
  | (a) Keep `turn_config` member-readable and strip keys in a view | Views over RLS tables need `security_invoker` and still expose the base column if a grant slips | Rejected |
  | (b) Split `turn_config` into public and private jsonb columns | Bigger churn than moving two keys | Rejected |

### Finding 3: `chapter_images` and `chapter_videos` rows and files expose queued/failed rows, error text, prompts and hidden-chapter files

- **Tables (`20260823000001`):**
  - `chapter_images` has `prompt`, `storage_path`, status (queued, complete, failed) and `error`;
  - `chapter_videos` has `storage_path`, status (queued, running, complete, failed), `error` and `job_id`.
- **Policies:**
  - `chapter_images_select` :51 and `chapter_videos_select` :54 call `is_story_member`, with no `to` clause;
  - bucket policies `chapter_images_bucket_select` :77 and `chapter_videos_bucket_select` :83 call `is_story_member` on the first folder.
- **Readers and writers (all service role):**
  - `app/stories/[storyId]/chapter-images-data.ts:88-96`
  - `lib/engine/chapter-illustration.ts:61` (columns), 227 (upload), 235 (complete)
  - `lib/engine/chapter-video.ts:49`
  - `inngest/functions/generate-chapter-video.ts:62, 93, 146, 157`
  - `lib/engine/share-links.ts:194-240`
  - `lib/engine/export.ts:320-337`
- **Fix:**
  - **Slice 1 (`20261124000001`).** Both bucket policies call `can_read_chapter_media_object(bucket_id, name)`. The helper reads the media row whose `storage_path = name` and its chapter. It is true for a manager of the row's story. For a member it is true only when the row is `complete` and the chapter has `hidden_at`, `archived_at` and `rolled_back_at` all null. An object without a row is manager-only.
  - **Slice 5 (`20261124000005`).** The row policies call `can_read_chapter_media(story_id, chapter_id, status)` with the same rule. Column grants for `authenticated` leave out `prompt` and `error`. Managers lose browser access to those two columns too, which is fine because no browser reads them; the server keeps them.
- **Alternative:** a manager-only row policy. It is simpler, but the owner may later want players to fetch signed URLs for visible illustrations directly. The member rule costs nothing extra now.

### Finding 4: storage policies and about 49 table policies call the revoked helpers

This is the inventory from the migrations, with file:line:

- **stories:** select :74; update :82; delete :85.
- **story_members:** select :88; insert :93; update :103; delete (replaced at `20260820000003:26`).
- **entities (`20260812000002`):** select :44; insert :47; update (replaced at `20260820000003:10`); delete :53.
- **entity_history:** select :56; insert :59.
- **turns (`20260812000003`):** select :51; insert :54; update :57; delete :60.
- **submissions:** select :63; insert :67; update :78.
- **chapters:** select :34; insert :37; update :40; delete :44.
- **Queue tables:**
  - `extraction_queue_select` (`20260812000005:33`);
  - `memory_queue_select` (`20260819000001:51`);
  - `image_prompt_queue_select` (`20260823000006:32`).
- **`usage_log_select`** (`20260812000006:64`).
- **`arc_summaries_select`** (`20260819000001:108`).
- **story_invites (`20260820000001`):** select :44, insert :47, update :50.
- **story_reports:** select (`20260820000002:21`), insert (:24), update (`20260825000001:37`).
- **`proposals_select`** (`20260821000001:27`); **canon_exceptions:** select :50, insert :53.
- **turn_mode_changes (`20260822000001`):** select :21, insert :24.
- **chapter media:** `chapter_images_select`, `chapter_videos_select`.
- **`export_jobs_insert`** (`20260823000004:28`).
- **share_links (`20260823000005`):** select :27, insert :30, update :33.
- **`world_advisor_requests_select`** (`20260906000002:26`).
- **campaign import (`20260906000003`):** `story_import_sources_select` :21, `story_import_assets_select` :47.
- **entity_reference_images (`20260908000001`):** select :30, insert :33, delete :36.
- **Storage:**
  - `chapter_images_bucket_select`, `chapter_videos_bucket_select` (`20260823000001:77, 83`);
  - `story_import_assets_bucket_select` (`20260906000003:61`);
  - `entity_reference_images_bucket_select`, `_insert`, `_delete` (`20260908000001:48, 54, 60`).
  - `story_exports_bucket_select` was already fixed in 000031.
- **Indirect (subquery `story_members`):** dice policies at `20261123000020:175, 179, 184` and `20261123000024:29`.

**Recommendation:** deny by default and replace. Do not re-grant. The replacement for each policy is listed in `draft-migrations/20261124000010_remaining_policy_replacements.sql`. Its principle: reads that are member-wide today become `can_read_story` only where the app would show the same data to every member. Manager-only material becomes `can_read_private_story`. Every browser write the app performs through the service role becomes `false`. The specific mapping:

- **`can_read_story`:**
  - `entities_select`, `entity_history_select`, `turns_select`, `submissions_select`;
  - `arc_summaries_select`, `proposals_select`, `turn_mode_changes_select`, `entity_reference_images_select`;
  - `story_members_select`.

  These match what the app shows every member today. Entity private values are the sibling change's job (its section 6). `submissions_select` stays member-wide by the sibling's Q4 decision.
- **`can_read_private_story`:**
  - the queue tables (`extraction_queue_select`, `memory_queue_select`, `image_prompt_queue_select`);
  - `world_advisor_requests_select`, `canon_exceptions_select`;
  - `story_invites_select`, `story_reports_select`, `share_links_select`;
  - `story_import_sources_select`, `story_import_assets_select`;
  - `story_plan_edits_select` (F5, `20261125000010_story_plan_edits.sql:29-30`): already `can_read_private_story(story_id)`, not a revoked-helper policy, so no replacement is needed.

  Queues and advisor requests hold prompts, error text or GM authoring material. The current `is_story_role` policies already intended owner/GM.
- **`false`:**
  - every `insert`, `update` and `delete` policy on the tables above;
  - `entity_reference_images_bucket_insert` and `_delete`.

  The app writes all of them with the service role (for example `lib/engine/entity-images.ts:82, 90, 157`) or through `security definer` RPCs, which bypass RLS.
- **Dice:** the four dice policies are rewritten to call `can_read_story` or `can_read_private_story` instead of subquerying `story_members`. Which one each needs is decided from the existing predicate (member versus owner/GM). The draft keeps each predicate's meaning and swaps only the membership test.

Slice 10 is long and touches the most tables, so it is last. Slices 1 to 9 fix every case that is reachable or exposes GM material. Slice 10 removes the remaining traps, and its inventory test (`tests/policy_inventory_no_revoked_helpers.sql`) keeps them from coming back.

### Finding 5: `story_members` write grants already revoked; the dead policies remain

- `20261123000023_story_members_write_grants.sql:3` revoked insert, update, delete, truncate, references and trigger for `anon` and `authenticated`.
- `story_members_insert` (:93), `story_members_update` (:103) and `story_members_delete` (`20260820000003:26`) remain. They are dead, because no grant reaches them, but they are traps if a grant is ever restored.
- **Fix (slice 11):** recreate all three as `false`. Dropping them is an owner question (Q6).

### Finding 6: `export_jobs_insert` calls a revoked helper

- `20260823000004:28` is `is_story_member(story_id) and requested_by = auth.uid()`.
- The writer is `lib/engine/export.ts`, using the service role.
- **Fix (slice 2):** `with check (false)`.
- **Alternative:** `can_read_story(story_id) and requested_by = auth.uid()`. It is only useful if browser-initiated exports are wanted, so it is offered as Q5.

### Finding 7: `20261123000031` is the approved pattern

It is used as the template for every helper, policy and test here. Its own test fails today only because of the other buckets' policies, so slice 1 makes it pass unchanged.

## 4. Manager-only store (owner direction: not a restricted player view)

Two new tables are modelled on `chapter_private_flags` (`20261122000002:17-22, 44-53`).

```
chapter_gm_notes
  id uuid primary key default gen_random_uuid()
  chapter_id uuid not null
  story_id uuid not null references stories(id) on delete cascade
  ordinal int not null check (ordinal >= 0)
  anchor jsonb not null default '{}'   -- {kind: top|before-heading|end, heading?: text}
  body text not null check (length(body) between 1 and 20000)
  source text not null check (source in ('backfill', 'engine', 'gm'))
  created_at timestamptz not null default now()
  foreign key (chapter_id, story_id) references chapters(id, story_id) on delete cascade
  unique (chapter_id, ordinal)

story_arc_direction
  story_id uuid primary key references stories(id) on delete cascade
  arc_plan jsonb
  arc_plan_draft jsonb
  updated_at timestamptz not null default now()
  updated_by uuid references auth.users on delete set null
```

- **RLS:**
  - select is `to authenticated using (can_read_private_story(story_id))`;
  - there are no insert, update or delete policies;
  - grants are `revoke all from anon, authenticated; grant select to authenticated; grant all to service_role`;
  - neither table is added to `supabase_realtime`.

  This is the same shape as `chapter_private_flags`.
- **Composite FK.** It uses the existing unique key `chapters_id_story_id_private_flags_key (id, story_id)` (`20261122000002:16`), so a note cannot be authorized under another story.

### Rollout, copy first (slice 9)

1. **Migration `20261124000009_manager_store.sql`:**
   - creates both tables and their RLS;
   - creates the `security definer` function `backfill_manager_store()`, granted to `service_role` only. It inserts `story_arc_direction` rows from `stories.turn_config -> 'arc_plan'` and `-> 'arc_plan_draft'` with `on conflict (story_id) do nothing`. It inserts `chapter_gm_notes` rows from `chapters.prose` by splitting paragraphs exactly as `lib/markdown/gm-notes.ts` does: `\r\n` becomes `\n`, split on `\n{2,}`, trim, drop empty paragraphs, and match `^\*\*\s*GM note[^\n*]*:\s*\*\*` case-insensitively. Inserts use `source = 'backfill'` and `on conflict (chapter_id, ordinal) do nothing`. Anchors are computed the way `extractGmNotes` computes them (`top`, `before-heading` with the next heading text, or `end`). A note longer than the 20000-character `body` limit is skipped, not truncated, and counted. The function returns `(arc_rows, note_rows, skipped_long_notes)`, so the Manager sees any skipped notes after the run.
   - The migration **does not** call the function. The Manager runs it once with the service role after review, so a bad parse can be inspected and re-run before anything reads the table.
   - Old data is not touched.
2. **Builder handoff: dual-write.**
   - `world-authoring.ts:341, 389, 731` write both `turn_config` and `story_arc_direction` (one RPC `set_story_arc_direction`, service-role only, so both commit together).
   - Chapter publish, revision, manual chapters and both importers insert `chapter_gm_notes` rows with `source = 'engine'` (or `'gm'` for manual edits) from `extractGmNotes`, inside the same RPC call that writes the chapter (a new service-only `publish_chapter_with_gm_notes` wrapper, following `publish_chapter_with_private_flags`). Rule 2 holds: note extraction is a pure function of the prose with no model call, and a failure to insert notes logs and continues. It never blocks publication.
   - A parity test compares `extractGmNotes(prose).notes` with the rows for synthetic fixtures (no campaign text).
3. **Builder handoff: switch readers.**
   - `turns.ts:1419` reads arc directions from `story_arc_direction`. So do `world-authoring.ts:228, 252, 358`.
   - `chapter-prose.tsx` gets manager notes from `chapter_gm_notes` (passed down from the server) instead of parsing prose.
   - Fallback: if a story has no `story_arc_direction` row, read `turn_config` once and log, so a missed backfill degrades rather than breaks.
4. **Builder handoff: stop writing the old location.** `world-authoring.ts` stops writing `arc_plan` and `arc_plan_draft` into `turn_config`. The keys stay in place, unread.
5. **Owner gate (not in this change).** Removing the old keys from `turn_config`, and rewriting `chapters.prose` to cleaned prose, each need owner approval. Until then:
   - `turn_config` is hidden from `authenticated` by the slice 8 column grant;
   - `chapters` is manager-only by slice 6;
   - search ignores GM-note paragraphs by slice 7.

**Naming.** It is `chapter_gm_notes`, not `player_gm_notes`. The sibling's `player_gm_notes` is a different datum (player-authored notes to the GM). Both names stay, and the two tables share no columns. See section 11.

## 5. Hidden chapters at the database level

What "hidden from players at the database level" means after these slices:

1. **Direct rows.** `chapters` is select-only for owner/GM (slice 6), so no player can read a hidden chapter row through any client.
2. **Granted functions.** `search_story` already excludes hidden, archived and rolled-back chapters for everyone (`20261122000001:28-30`); slice 7 keeps that.
3. **Media.** Rows and files of hidden, archived or rolled-back chapters are manager-only (slices 1 and 5).
4. **Indirect tables.**
   - `chapter_private_flags` and `gatekeeper_rulings` are already manager-only.
   - `extraction_queue`, `memory_queue` and `image_prompt_queue` become manager-only (slice 10).
   - `arc_summaries` stay member-readable. They are summaries of published arcs, which the app shows every member, and they contain no hidden-chapter flag. **Gap:** an arc summary may summarise a chapter that is later hidden. This is listed as Q7.
5. **Test.** `tests/chapters_manager_only.sql` asserts that a player sees 0 rows (hidden or not), a manager sees all rows including hidden ones, and player update and insert are refused.

If browser reads are ever wanted, the visible-chapter rule (`hidden_at`, `archived_at` and `rolled_back_at` null) belongs inside a `security definer` RPC, not in a member select policy (section 8).

## 6. Search without GM notes (slice 7)

- `20260823000003:14-19` defines `chapters.search_vector` as summary (weight A) plus the full `prose` (weight B). It therefore indexes GM-note paragraphs.
- `search_story` (`20261122000001`) builds the headline from `coalesce(summary, prose)`.
- `search.ts:81-89` works around this in the app, but a player can still match a chapter by a term that appears only in a GM note. The match is dropped later, so this is an existence oracle.

**Fix (`20261124000007_search_without_gm_notes.sql`):**

1. Add the function `strip_gm_note_paragraphs(p_prose text) returns text`, `language sql immutable parallel safe`. It mirrors `stripGmNotes`: normalise `\r\n`, split on `\n{2,}`, trim, drop empty paragraphs and paragraphs matching the lead-in, and join with `\n\n`. The Builder adds a parity test in `apps/web` that runs the same fixtures through both, with fixtures stored in a shared JSON file.
2. `alter table chapters alter column search_vector set expression as (setweight(to_tsvector('english', coalesce(summary, '')), 'A') || setweight(to_tsvector('english', strip_gm_note_paragraphs(prose)), 'B'))`. This needs Postgres 17 (`SET EXPRESSION`; local stack is 17). The column is rewritten in place, not dropped, and its GIN index is rebuilt by the rewrite.
3. `search_story` keeps its signature and grant. It switches the membership check to `can_read_story`, and the chapter headline becomes `coalesce(summary, strip_gm_note_paragraphs(prose))` for every caller. Managers who want GM-note hits use the app's GM path, which already reads prose server-side.

**Sibling coordination.** The sibling's `full-text-search` requirement "Private material is never indexed" changes `entities.search_vector`. This slice changes `chapters.search_vector` and `search_story`. They are one function, so whichever lands second must start from the other's `create or replace`. Tasks note this. The `full-text-search` delta in this change adds a separate requirement and does not overlap the sibling's text.

**Alternative:** strip in the app only, as today. It is rejected because the vector itself still answers "does this term occur in a GM note".

## 7. Finding 4 recommendation in one line

Deny by default. Replace every revoked-helper call with a granted narrow helper, smallest blast radius first. Never re-grant the old helpers. Assert zero references with a `pg_policies` inventory test. The slices are self-contained, so any one can ship alone.

## 8. What browser realtime would need

Today only `research_jobs` is in the `supabase_realtime` publication. `lib/realtime/presence.ts:119-124` subscribes to `submissions` changes; that does not work, for two reasons:

- `submissions_select` errors on the revoked helper (fixed by slice 10);
- `submissions` is not in the publication.

Postgres-changes realtime on a table needs all of these:

1. a select policy for `authenticated` built only on granted helpers (slice 10 provides it);
2. table membership in `supabase_realtime` (`alter publication supabase_realtime add table ...`);
3. `replica identity full` if update and delete payloads must carry old values (otherwise realtime cannot evaluate RLS on the old row);
4. column grants that are safe to stream, because realtime sends the whole row the policy admits.

**Recommendation (Q2):** keep server-driven updates. Use a broadcast channel carrying ids only, after which the client calls a server action, or keep polling as today. Do not add story tables to the publication. If the owner wants live submissions, slice 10 is the prerequisite, and adding `submissions` to the publication is a separate small change.

## 9. Slices and deploy order

Each slice is one migration plus its test, independently shippable, in this order.

| # | Slice | Draft | Needs | Unblocks |
|---|---|---|---|---|
| 1 | Helpers and storage policies | `20261124000001_policy_helpers_and_storage.sql` | none | **`supabase/tests/export_jobs_requester_only.sql`** and all browser/session storage reads |
| 2 | `export_jobs_insert` | `20261124000002_export_jobs_insert.sql` | none | export-jobs table policies free of revoked helpers |
| 3 | App prerequisites (Builder) | none (code) | none | the slices 4, 6 and 8 tests reflect real app behaviour; fixes 3 live bugs |
| 4 | `usage_log` | `20261124000004_usage_log_select.sql` | slice 1 (helper) | spending page |
| 5 | Chapter media rows | `20261124000005_chapter_media_rows.sql` | slice 1 | none |
| 6 | `chapters` manager-only | `20261124000006_chapters_manager_only.sql` | slice 3 (search.ts:70 off the session client) | none |
| 7 | Search without GM notes | `20261124000007_search_without_gm_notes.sql` | slice 1; coordinate with sibling FTS | none |
| 8 | `stories`, `turn_config` and `world_ledger` | `20261124000008_stories_select_and_turn_config.sql` | slices 1 and 3 (spend-cap action) | none |
| 9 | Manager store and backfill | `20261124000009_manager_store.sql` + Builder dual-write/switch | slices 6 and 8 | owner gate to strip old data |
| 10 | Remaining policy replacements | `20261124000010_remaining_policy_replacements.sql` | slice 1 | realtime option; the sibling's session-client reads |
| 11 | `story_members` dead write policies | `20261124000011_story_members_dead_policies.sql` | slice 10 (select) | none |

**Rules respected:**

- **Rule 2.** No slice touches publication. The GM-note insert in slice 9 is post-prose and non-blocking.
- **Rule 3.** No `entity_history` row is changed. Slice 10 keeps `entity_history_insert` refused for browsers, so all history writes stay on the service-role path, which already writes them.
- **Rule 5.** New tables create RLS in the same file.
- **Hard rule 1 (no deletes).** No column, key, table or policy is dropped; old data stays until an owner gate.
- **Hard rule 2 (no live writes).** Drafts are applied locally by the Manager first. Hosted promotion is an owner step.

**Per-slice checks (Manager runs them):**

- apply locally;
- run the slice's test;
- run `supabase/tests/rls_coverage.sql`;
- run `supabase db advisors`;
- re-run `supabase/tests/export_jobs_requester_only.sql`;
- from `apps/web`: `npm test`, `npm run typecheck`, `npm run build`.

## 10. Live bugs found while planning (root causes)

These are real defects in shipped code. They are reported, not fixed (this plan writes no `apps/web` code). Each becomes part of slice 3.

1. **Story search fails whenever a chapter matches.** In `lib/engine/search.ts:55, 70-72`, the session-client read of `chapters` hits `chapters_select`, which calls the revoked `is_story_member`, so it fails with 42501. The thrown error surfaces as "Search failed". **Root cause:** the defence-in-depth read assumed member RLS works. **Fix:** after `search_story` succeeds (which proves membership), read the chapters with the service role.
2. **Character-sheet export (already fixed in the working tree).** An earlier version of `lib/export/visible-sheet.ts` read `story_members` through the session client, which hits `story_members_select` (revoked helper) and throws "Failed to check story membership." **Root cause:** the sibling spec said "user-scoped client so RLS decides", which assumed member RLS works. The current uncommitted file (`visible-sheet.ts:20-33`) already uses `isMember` (service role, `lib/engine/membership.ts:28-29`) and the service-role `getEntity`/`getStory`, and documents the deviation. No slice 3 work remains here; the sibling's task 4.9 wording still needs changing (section 11).
3. **The spending page always shows 0.** At `app/settings/spending/page.tsx:14-18`, the session-client read of `usage_log` filtered by `user_id` hits `usage_log_select = story_id is not null and is_story_member(story_id)` and errors. The page treats the error as no rows. **Root cause:** the policy is keyed on story membership, not ownership of the row, and it calls a revoked helper. Even with a working helper it would miss user-scoped rows and rows from stories the user has left. **Fix:** slice 4 adds `usage_log_select_own using (user_id = auth.uid())`, and the page surfaces read errors.
4. **Setting a per-story spend cap always fails.** At `lib/ai/spend-actions.ts:78-82`, the session-client update of `stories.spend_cap_usd` hits `stories_update` (`is_story_owner`, revoked) and returns "Could not save the cap. Try again." **Root cause:** same as above. **Fix:** assert ownership server-side, then update with the service role (slice 3), or rely on slice 8's `stories_update` replacement.
5. **Live submission presence never updates.** `lib/realtime/presence.ts:119-124` subscribes to `submissions` postgres changes. `submissions` is not in `supabase_realtime`, and `submissions_select` would error anyway. **Root cause:** realtime was assumed and never wired. The fix is an owner question (Q2); the recommendation is server-driven updates.
6. **Dice policies (latent, not live).** The dice policies subquery `story_members`, so any session-client dice read would error. Today `lib/engine/dice.ts` uses only the service role, so this is not user-visible. Slice 10 fixes the trap.

The other session-client calls were checked and are fine:

- `invites.ts:225`, `membership.ts:242` and `ownership-transfer.ts:25` call `security definer` RPCs;
- `creator-panel-data.ts:80` reads `creator_polls` (granted helper);
- `stories.ts:288` reads `universes` (owner-keyed);
- `private-universe.ts:21` and `universes.ts:412` read owner-keyed universe tables;
- `turn-prefs/*`, `appearance/*` and `spend-actions.ts:49` use own-row tables.

## 11. Consistency with `player-privacy-and-profiles`

That change's design was read in full. The two changes share one helper pattern and no tables. Conflicts, each with a resolution:

1. **Design line 221:** `story_gm_privacy` select is written as `is_story_member`. Use `can_read_story(story_id)` (this change's slice 1).
2. **Design line 377:** `character_voice_choices` select is written as `is_story_member`. Use `can_read_story(story_id)`.
3. **Design line 340:** uses `is_story_role` and `has_site_role`. `is_story_role` is revoked. Use `can_read_private_story` (owner/GM) or a new narrow granted helper. `has_site_role` must be created in the 000031 style.
4. **Sibling section 7 and task 4.9.** These rely on "the user-scoped client, RLS decides". That does not work today (section 10, bug 2; `visible-sheet.ts` has already deviated to the service role and says so in its doc comment) and conflicts with the owner's server-only direction. **Recommendation:** human-facing reads use the service role after an explicit membership or role assertion, and pass the viewer's role to a pure visibility function. The sibling's private tables still enforce RLS as the backstop. If the sibling keeps session-client reads, this change's slice 10 must land first.
5. **Sibling context table** ("member-readable via RLS"). This is untrue today. Every member-wide policy errors. The sibling's statements about what members can read describe the intended model, which slice 10 restores with `can_read_story`.
6. **Naming.** This change's `chapter_gm_notes` (GM-authored notes split out of chapter prose) is distinct from the sibling's `player_gm_notes` (player-to-GM notes). There is no duplicate table. The sibling's proposal already distinguishes its capability from the `gm-notes` capability of `progression-view-and-gm-notes`.
7. **Search.** The sibling changes `entities.search_vector`, and this change changes `chapters.search_vector` and `search_story`. One `search_story` definition must carry both. Whichever slice lands second rebases on the first.
8. **Profile avatars bucket (sibling slice 9).** Its storage policies must use granted helpers only (`shares_story_with`, `has_site_role`, both in the 000031 style). One revoked-helper call in any bucket breaks every bucket (section 1).
9. **Dice.** This is new information for the sibling. Policies that subquery `story_members` inherit `story_members_select`'s error, so the sibling's helpers must read `story_members` inside `security definer` functions, never in a policy subquery.
10. **`can_read_player_private` and `can_read_entity_private` (sibling slices 3 and 4).** They are consistent with this change's pattern. Their no-peek variants (sibling slice 5) should build on `can_read_private_story` rather than re-deriving owner/GM.

## 12. Tests (house style of `supabase/tests/export_jobs_requester_only.sql`)

All tests use one structure:

- `begin; do $$ ... $$; rollback;`
- synthetic actors in `auth.users` with `@private-test.invalid` emails, and synthetic stories with no campaign text;
- `set_config('request.jwt.claim.sub', ..., true); set local role authenticated; ... reset role;`
- `raise exception` on mismatch, and `raise notice '...: pass'` at the end.

**The finding-4 trap.** A test that only counts rows in its own bucket or table would pass vacuously, or fail for an unrelated reason, if another policy errors. Each test therefore:

- leaves its expected-success reads unwrapped, so a revoked-helper 42501 propagates and is reported as itself rather than as a wrong count. Only the expected failures (refused writes, excluded columns) sit inside `begin ... exception when insufficient_privilege then null; end;`, each followed by a "should fail" raise;
- asserts a positive case (a manager or member who should see the row sees it) as well as the negative cases, so "everything errors" and "everything empty" both fail.

| Test | Fails before | Passes after |
|---|---|---|
| `tests/storage_policies_granted_helpers.sql` | 42501 on any storage read | slice 1 |
| `tests/usage_log_own_rows.sql` | 42501 | slice 4 |
| `tests/chapter_media_visibility.sql` | 42501, and with the old policy restored would show queued, failed and hidden rows | slice 5 (and 1 for objects) |
| `tests/chapters_manager_only.sql` | 42501 | slice 6 |
| `tests/search_without_gm_notes.sql` | a player gets a hit for a GM-note-only term | slice 7 |
| `tests/manager_store.sql` | relation does not exist | slice 9 |
| `tests/policy_inventory_no_revoked_helpers.sql` | lists every policy calling the revoked helpers | slice 10 (and 11) |

The existing `supabase/tests/export_jobs_requester_only.sql` is the acceptance check for slice 1 and is not modified.

## 13. Open questions for the owner (each with a recommendation)

- **Q1. Strip GM notes out of `chapters.prose` after the manager store is live?**
  Recommendation: not yet. Keep prose as written, with chapters manager-only and search stripped. Revisit after a month of dual-write parity. It is reversible only from backups, hence the gate.
- **Q2. Browser realtime for submissions or chapters?**
  Recommendation: no. Use server-driven updates or polling. If wanted later, slice 10 plus publication membership is the path.
- **Q3. Remove `arc_plan` and `arc_plan_draft` from `turn_config` after readers switch?**
  Recommendation: yes, after the switch has run cleanly through at least one full arc. It is a separate owner-approved migration.
- **Q4. Should managers keep browser access to `chapter_images.prompt` and `error`?**
  Recommendation: no. No browser reads them, and the server keeps them.
- **Q5. `export_jobs_insert`: `false`, or member-and-requester?**
  Recommendation: `false`. Exports are started by a server action.
- **Q6. Drop the dead `story_members` write policies instead of setting them to `false`?**
  Recommendation: keep them as `false` for now. Dropping is cosmetic and needs your approval.
- **Q7. Arc summaries of later-hidden chapters.**
  Recommendation: leave arc summaries member-readable now. Open a small follow-up so hiding a chapter marks its arc summary for regeneration. Arc summary visibility is a product decision, not a database one.
- **Q8. `story-import-assets` bucket and rows manager-only?**
  Recommendation: yes. Imports are a GM authoring step, and the app serves any player-facing asset through signed URLs from the service role.
