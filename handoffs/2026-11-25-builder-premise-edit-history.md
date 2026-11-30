# Handoff: before/after history for premise and story-plan edits (F5)

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

GM canon edits and World Advisor applies keep a before/after record (`world_advisor_requests.before_ledger`/`after_ledger`). Premise edits and story-plan (arc plan) edits keep nothing, even though the narrator reads both. The owner approved F5: these edits get a before/after record too. Source: `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md`, finding F5.

N1 is closed with no change. After a conflict, Save keeps refusing and the GM reloads. Do not add an overwrite option.

## Read first

- `CLAUDE.md`, rules 1-8 and the Gotchas section.
- `apps/web/src/lib/engine/premise-edit.ts` (CRLF): `setPremiseSections`, its originals check and `updated_at` conflict check, and `PremiseEditConflictError`.
- `apps/web/src/lib/engine/world-authoring.ts`:
  - `setArcPlan` (:267);
  - `mutateBeat` (about :689) and the beat writers `armBeat`, `fireBeat`, `voidBeat` and `addPrivateArmedBeat`;
  - `persistArcPlan` (about :717). It reads `turn_config`, then writes the whole object back.
- Callers that pass a user: `world/actions.ts:134`, `:195` and `:212`; `beat-check.ts:207`, which passes `story.owner_id` for an automatic arm; `premise.ts:537`.
- Patterns to follow:
  - `supabase/migrations/20260906000002_world_advisor.sql`: table, select policy, "no browser insert/update" comments, a security definer RPC with `set search_path = public, pg_temp`, and `revoke ... grant execute ... to service_role` (:127-128).
  - `supabase/migrations/20260907000001_gm_canon_edit.sql`: the role check inside the RPC (:109-112) and `select ... for update` (:117-120).
  - `is_story_role(story_id, array['owner', 'gm'])` for owner/GM-only select policies (`20260820000001_story_invites.sql:45`).
  - SQL tests: `supabase/tests/gm_canon_edit.sql` and `supabase/tests/take_as_fact_audit.sql`.
- `apps/web/src/app/stories/[storyId]/world/page.tsx`. `isGM` is computed at :38, and the GM-only premise editor block starts at :71.
- `apps/web/src/lib/supabase/database.types.ts`. Edit it by hand; you cannot run type generation.

## Design (Manager decisions)

1. **New migration** `supabase/migrations/20261125000010_story_plan_edits.sql`, LF line endings. Numbers `20261125000002` to `...008` are claimed by the draft change `player-privacy-and-profiles`. Grep `openspec/` and `supabase/` first; if `...010` is taken, use the next free number and say so.
2. **Table `story_plan_edits`:**
   - `id uuid` primary key;
   - `story_id` referencing `stories`, on delete cascade;
   - `target text not null`, checked to `'premise'` or `'arc_plan'`;
   - `source text not null`, for example `'gm'`, `'beat_check'` or `'story_creation'`;
   - `editor_id uuid`, nullable, referencing auth users. Match how other tables reference users.
   - `before_value jsonb` and `after_value jsonb`;
   - `created_at timestamptz not null default now()`;
   - an index on `(story_id, created_at desc)`.

   Store only the edited subtree: `world_ledger->'premise'` or `turn_config->'arc_plan'`. Never store the whole ledger or the whole `turn_config`.
3. **RLS, in the same migration.** Enable RLS. Add one select policy, `is_story_role(story_id, array['owner', 'gm'])`. No insert, update or delete policy: rows are append-only, and only the RPCs write them. Revoke table privileges the way recent migrations do. Players and spectators must read nothing; both premise and arc plan hold GM-private material.
4. **Two security definer RPCs**, each with `set search_path = public, pg_temp`. Revoke them from `public`, `anon` and `authenticated`, and grant execute to `service_role` only.
   - `apply_premise_edit(p_story_id uuid, p_user_id uuid, p_expected_updated_at timestamptz, p_premise jsonb)`. It:
     - repeats the owner/GM check for `p_user_id`, as `apply_gm_canon_edit` does;
     - locks the story row with `for update`;
     - returns a conflict result, with no write and no row, when `updated_at` is not `p_expected_updated_at`;
     - sets only the `premise` key, with `jsonb_set` or `||`, so the other ledger keys are untouched;
     - inserts the history row with `target 'premise'` and `source 'gm'`.

     Pick a clear return shape (for example a status text, or a row with `conflict boolean`) and keep it typed in `database.types.ts`.
   - `apply_arc_plan_edit(p_story_id uuid, p_user_id uuid, p_source text, p_plan jsonb)`. It:
     - checks owner/GM for `p_user_id` when `p_source = 'gm'`. Other sources come only from server code, and only the service role can call the RPC;
     - locks the row;
     - sets only `turn_config->'arc_plan'`.

     Today `persistArcPlan` writes the whole `turn_config` back, so a concurrent write of another `turn_config` key (for example `arc_plan_draft` or dice settings) can be lost. Setting the single key under the lock fixes this. Log that root cause in the done note.
   - In both RPCs: when the new subtree equals the stored one, write nothing and insert no row, and return success.
5. **App code:**
   - `setPremiseSections` keeps its role check, its validation, its originals compare and `PremiseEditConflictError`. Only the final write changes: it calls `apply_premise_edit` with the `updated_at` it read. A conflict result throws `PremiseEditConflictError`. An RPC error throws `PremiseEditError`, as now. Update the comment that says no history row is written.
   - `persistArcPlan(storyId, plan, { editorId, source })` parses with `arcPlanSchema` as now, then calls `apply_arc_plan_edit`. Map the callers:

     | Caller | source | editor |
     |---|---|---|
     | `setArcPlan` | `'gm'` | the user |
     | `fireBeat` | `'gm'` | the user |
     | `voidBeat` | `'gm'` | the user |
     | `armBeat` from `beat-check.ts` | `'beat_check'` | the user passed (the owner id) |
     | `addPrivateArmedBeat` from `premise.ts` | `'story_creation'` | the user |

     Thread a source parameter through `mutateBeat` without changing who checks roles. Do not change `stashArcPlanDraft` or `clearArcPlanDraft`: drafts are not the live plan.
   - **Read helper** `listStoryPlanEdits(storyId, userId, limit = 50)`. Put it in a new `apps/web/src/lib/engine/story-plan-history.ts`, or next to `premise-edit.ts`.
     - It calls `requireRole(storyId, userId, ['owner', 'gm'])` before any read, and returns newest first.
     - It derives a display summary in TypeScript: for `premise`, which section keys changed; for `arc_plan`, which arcs were added, removed or changed (by arc name), and which beats changed status.
     - Resolve editor display names the way the World tab already shows who asked the advisor; find that pattern rather than inventing one.
     - No conditionals on genre, universe or media type (rule 1). `target` is a storage label, not a genre.
   - **UI:** a GM-only "Plan history" section on the World tab, inside the existing `isGM` block of `world/page.tsx`. Fetch the history only when `isGM`, so a player's page never queries it. It is server-rendered, with one collapsed `<details>` per entry showing:
     - when;
     - who, or "Beat check (automatic)" for `source 'beat_check'`;
     - "Premise" or "Story plan";
     - the changed sections or arcs;
     - before and after: section text for premise, and arc and beat lines for the arc plan.

     Keep it plain and match the surrounding components. No restore or undo button: that is a follow-up.
6. **`database.types.ts`:** add the table's Row/Insert/Update types and both functions' Args/Returns, in the file's existing style.

## Out of scope / do not touch

- Do not apply the migration, and do not run any SQL, `supabase` command, database, build, git (including stash and read-only commands), network or real model call. Do not restart any process. The Manager applies the migration after the Opus review.
- **Running in parallel, so do not edit:**
  - `world/actions.ts`, `world-advisor-panel.tsx` and `world-advisor.ts` (an Opus review of those is queued);
  - anything under `openspec/changes/database-privacy-hardening/`.

  The new RPCs name `world_ledger` and `turn_config`, so that change's slice 8 inventory (`tasks.md` 8.0 and the SQL header in `draft-migrations/20261124000008_stories_select_and_turn_config.sql`) will need a line. Write the exact text to add in your done note, and the Manager will route it.
- In `world/page.tsx`, add only the history fetch and the section, and list the changed lines in the done note.
- Do not add the new table to any export, sheet or share path.
- No new npm dependencies.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault.

## Tests

- **Vitest**, colocated, with mocked Supabase in the style of `premise-edit.test.ts`:
  - `setPremiseSections` calls the RPC with the read `updated_at` and the merged premise only;
  - a conflict result throws `PremiseEditConflictError`;
  - the originals conflict still throws before any RPC call;
  - a player is refused before any read or RPC call.
  - `persistArcPlan` callers pass the right source and editor; `armBeat` via the beat-check path passes `'beat_check'`.
  - `listStoryPlanEdits` refuses a player before any read, and derives the premise and arc summaries correctly.
  - The World page does not call the history reader for a player. Follow `premise-visibility.test.ts`.
  - Existing tests: do not weaken or delete an assertion. If one asserted the old `.update` write path, change only that, and name it in the done note.
- **SQL test** `supabase/tests/story_plan_edits.sql`. Wrap it in `begin` / `rollback`; do not run it. It covers:
  - premise RPC: ledger and row written together, other ledger keys unchanged;
  - a stale `updated_at` gives a conflict, with no row and the ledger unchanged;
  - a player `p_user_id` is refused, with no row;
  - an equal premise gives no row;
  - arc plan RPC: other `turn_config` keys are preserved;
  - as `authenticated`, a player selects 0 rows, a GM sees the rows, and insert, update and delete are refused;
  - `anon` and `authenticated` cannot execute either RPC.

  Print row counts before and after where it helps the Manager confirm nothing persisted.

## Acceptance checks

From `apps/web`, in PowerShell, run these and paste the real output:
- `npx vitest run src/lib/engine/premise-edit.test.ts src/lib/engine/world-authoring.test.ts "src/app/stories/[storyId]/world/premise-visibility.test.ts"`, plus your new test files. If `world-authoring.test.ts` has another name, find the right one.
- `npx vitest run src/lib/engine`, to catch other users of `persistArcPlan` and the beat writers.
- `npm run typecheck`

Report the line endings, by byte count, for every file you changed or created. Keep existing files as they are (`premise-edit.ts` is CRLF). New SQL is LF.

## Return

Write the done note at `handoffs/2026-11-25-done-premise-edit-history.md`. It covers:
- each change, with file and line;
- the RPC return shapes;
- the `persistArcPlan` root cause;
- the caller mapping as built;
- the slice 8 text for the Manager;
- the check output;
- anything skipped, and any decision you had to make that this brief did not settle.

If blocked, write the blocker there and stop.
