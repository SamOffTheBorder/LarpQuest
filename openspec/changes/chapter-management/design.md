## Context

`chapters` today supports two lifecycle operations after publication: `hide` / `unhide` (a visibility flag for non-managers, `hidden_at`/`hidden_by`, owner+GM) and `rollback` (`rollback_chapter` DB function, reverses entity diffs via compensating rows, keeps prose visible, owner-only via app check). There is no delete, no reversible full removal, and no way to change a published chapter's prose. `turns` and `chapters` are loosely coupled: `chapters.turn_id` is nullable and is null for every campaign-imported chapter (`campaign-importer.ts` inserts chapter rows directly). `open_turn` (migration `20260905000001`) computes the next turn number as `max(turn_number)` across `turns ∪ chapters`, so a purged trailing chapter frees its number only if no `turns` row still holds it.

A `delete_chapter` DB function, `deleteChapter` engine wrapper, and `DeleteChapterButton` component were already written in this session as a first cut. This design keeps them as the *purge primitive* and builds the rest of the lifecycle around them.

Constraints from `CLAUDE.md` and the build plan that shape every decision here:
- Entity history is append-only; reversal writes compensating rows.
- Never block (re-)publication on extraction.
- Submissions persist independently of any generation.
- Every model call names a role, resolves its model from `stories.model_config`, parses through a Zod schema, and writes a `usage_log` row (including billed failures).
- No engine branch on genre, universe, or media type.
- RLS on every new persisted column path, gated through `story_members`.

## Goals / Non-Goals

**Goals:**
- An owner can reversibly take a chapter out of the reading flow (archive) and put it back (restore) with zero effect on prose, turn number, history, or state.
- An owner can permanently delete an archived chapter and reclaim its turn number, with entity effects reversed the same way `rollback_chapter` does.
- An owner/GM can edit a published chapter's prose in place — by hand or by narrator revision — on the same row and turn number, with entity state and the extraction queue reconciled automatically.
- All of it survives `supabase db reset` (real migrations) and passes the RLS/append-only coverage checks.

**Non-Goals:**
- Chapter reordering, insertion, renumbering (beyond reclaiming a freed trailing number).
- Structured / per-paragraph prose editing; the editor is a whole-`prose` textarea.
- Versioning a chapter's prose across edits (archive protects the chapter, not each revision).
- Re-running the validator/gatekeeper loop on edited prose — reconciliation covers extraction only.
- Non-owner archive/purge access. GMs get prose edit (matching their entity-edit rights), not archive/purge.

## Decisions

### D1. Archive is a third visibility flag, not a new state or table

Add `chapters.archived_at timestamptz` and `chapters.archived_by uuid` (nullable), mirroring `hidden_at`/`hidden_by` exactly. Archive/restore are a `archive_chapter(p_chapter_id, p_user_id)` / `restore_chapter(p_chapter_id, p_user_id)` DB function pair, `security definer`, `EXECUTE` revoked from `public, anon, authenticated` (same pattern as `rollback_chapter`). The app checks `isOwner` before calling, matching `rollback_chapter`'s "ownership checked in application code" comment.

Every chapter reader excludes archived rows for *everyone* (unlike `hidden_at`, which only hides from non-managers): `listChapters`, `getSharedStoryView`, `story-export`, and `search_story`. The reading-flow story page never shows an archived chapter; the archive view is the only place it appears.

*Alternative considered:* a `chapters.status` enum (`live` / `archived` / ...). Rejected — `hidden_at` already established the nullable-timestamp idiom for chapter visibility, a second one keeps the two orthogonal (a chapter can be hidden *and* archived independently), and it avoids a data migration of existing rows.

**RLS:** no new policy needed. `archived_at`/`archived_by` are plain columns on `chapters`, already covered by `chapters_select` (`is_story_member`) and `chapters_update` (`is_story_member`). Mutation only happens through the `security definer` functions, which are not reachable via the `authenticated` role at all; owner-gating is the app-level `isOwner` check, consistent with `rollback_chapter` and the `chapters_delete` policy's `is_story_owner` intent.

### D2. Purge = `delete_chapter` (kept as-is), reachable only after archive

`delete_chapter` from migration `20260905000002` already does the three required steps: reverse still-clean diffs via compensating rows, `DELETE FROM chapters` (cascades `extraction_queue`, `memory_queue`, `story_reports`, `chapter_images`, `chapter_videos`, `image_prompt_queue`; `entity_history.chapter_id` → SET NULL), recompute `stories.current_turn` from `max(turn_number)` across `turns ∪ chapters`.

Change: add a guard at the top of `delete_chapter` — `if chapter_row.archived_at is null then raise exception ... using errcode = 'check_violation'` — so purge is only ever a second step after archive. The spec requires "a chapter MUST be archived before it can be purged"; enforcing it in the function (not just the UI) means the archive view is the only entry point by construction. The `deleteChapter` engine wrapper maps that error to a typed `ChapterNotArchivedError`.

`DeleteChapterButton` moves out of the chapter card (`page.tsx`) and into the archive view. Its confirm-dialog copy already describes the reversal behavior.

### D3. Orphan turn rows get their own tiny function

An orphan turn row is `turns.status = 'published' AND NOT EXISTS (SELECT 1 FROM chapters WHERE chapters.turn_number = turns.turn_number AND chapters.story_id = turns.story_id)`. Add `delete_orphan_turn(p_turn_id, p_user_id)`: verifies the row is `published` and truly orphaned, verifies the caller owns the story, `DELETE FROM turns WHERE id = p_turn_id`. `security definer`, execute revoked. This is deliberately *not* folded into `delete_chapter` — purge frees the *chapter*, and whether to also drop the turn row (fully freeing the number for replay vs. leaving a gap) is the owner's call, made in the archive view where both the archived chapters and the orphan turns are listed side by side.

*Alternative considered:* `delete_chapter` always deletes a matching `published` turn row. Rejected — it couples two decisions the user explicitly wanted separated ("It can be archived somewhere, and there is where it can truly be deleted"), and an imported chapter's turn row (`turn_id` null, created by an in-app replay) is exactly the case where the owner may want the turn record kept for audit even after the chapter is gone.

### D4. In-place prose edit is one transactional DB function

`edit_chapter_prose(p_chapter_id, p_user_id, p_new_prose)` — `security definer`, execute revoked, app checks `requireRole(owner|gm)` first (matching `entity-state`'s "manual edit ... by that entity's controller, or by a user holding role `owner` or `gm`"). In one transaction:

1. `SELECT ... FOR UPDATE` the chapter. Reject if `archived_at IS NOT NULL` (`check_violation` → typed `ChapterArchivedError`).
2. If `p_new_prose` is byte-identical to `prose`, return `(reversed_count 0, conflict_count 0, changed false)` and do nothing else.
3. Reverse every `entity_history` row where `chapter_id = p_chapter_id AND is_reversal = false` that a later change has not touched — the *exact* loop body from `rollback_chapter` / `delete_chapter`, factored into a shared `_reverse_chapter_diffs(p_chapter_id, p_user_id, p_evidence_prefix)` PL/pgSQL helper so the three call sites (rollback, purge, edit) cannot drift. A field whose current value ≠ what this chapter set it to is counted as a conflict and left alone. This does **not** set `rolled_back_at` (the chapter stays live; only its *stale extraction* is being undone).
4. `UPDATE chapters SET prose = p_new_prose, extraction_status = 'pending', extracted_diffs = NULL WHERE id = p_chapter_id`.
5. `INSERT INTO extraction_queue (chapter_id, story_id) VALUES (..., ...) ON CONFLICT (chapter_id) DO UPDATE SET status = 'queued', attempt_count = 0, claimed_at = NULL, last_error = NULL` — re-arm the queue row whether or not one already existed.

The transaction commits with the new prose readable; the extraction worker picks the row up on its next run. Re-extraction failure is already handled by the existing `extraction_queue` retry/stale-claim path — nothing new.

*Why reverse diffs on a manual typo-fix too:* the spec says any prose change re-queues extraction, and re-extraction will re-derive diffs from the new prose. If the old diffs stayed applied, re-extraction would stack a second set on top (or hit stale-diff conflicts against its own prior output). Reversing first means re-extraction starts from the chapter's pre-effect baseline, exactly as if it were extracting a freshly published chapter. A truly cosmetic edit that yields identical diffs on re-extraction ends up in the same place; the reversal + re-apply is a no-op net of history rows (two compensating rows that cancel), which is acceptable and keeps the ledger honest about what happened.

### D5. Narrator revision reuses `generateTurn`'s context assembly and `streamNarration`

`reviseChapterWithNarrator(chapterId, userId, instruction)`:

1. `requireRole(owner|gm)`; reject archived chapter.
2. Build context. If `chapters.turn_id` is non-null, reconstruct the `Turn` and call the existing `buildTurnContext(turn)`. If `turn_id` is null (imported chapter, or one whose turn row was purged), assemble a **reduced context** from the same inputs `buildTurnContext` uses minus submissions: story row (`world_ledger`, `model_config`, `content_rating`, `conflict_policy`, universe pin), current entities, and the 5 chapters *preceding* this one by `turn_number`. Submissions are absent by definition for an imported chapter — there is no player intent to honor, only the prose to rework.
3. Call `streamNarration` with `role: 'narrator'`, model resolved from `context.modelConfig` (never a literal), `userPrompt = <original assembled prompt or, for a turn-less chapter, the preceding-prose recap> + "\n\n## Revision instruction\n" + instruction + "\n\nRewrite the chapter accordingly. Output only the revised chapter prose."`. `streamNarration` already writes the `usage_log` row (including on billed failure) and strips a leading `<think>` block.
4. On success (`result.completed === true` and non-empty prose): call `edit_chapter_prose(chapterId, userId, result.prose)` — i.e. revision funnels through the exact same D4 transaction (reverse diffs, swap prose, re-queue extraction). On failure/timeout/empty: leave the chapter untouched, surface a typed `NarratorRevisionError`; the `usage_log` row from `streamNarration` still records the spend.

No new role, no Zod schema needed for the *revision text* itself (narration is free prose, same as first-pass generation — `streamNarration` does not schema-parse its output; the extractor's Zod parse happens later on re-extraction, unchanged). The revision *instruction* is a plain string from an owner/GM, length-capped in the server action.

*Alternative considered:* a dedicated `reviser` role. Rejected — the build plan's role table has `narrator` for "turn this context into chapter prose", which is exactly this; a revision is a narration with an extra instruction line, not a different model tier. Matches how `fight-chapter-split` continuations reuse `narrator`.

### D6. Failure behavior, explicitly

| Operation | Timeout / call error | Invalid / empty model output | Retry exhaustion |
|---|---|---|---|
| Archive / restore | DB function is synchronous, no model call; a transaction error rolls back cleanly, `archived_at` unchanged, typed error to the owner | n/a | n/a |
| Purge (`delete_chapter`) | Transaction rolls back — chapter and all its rows intact; typed error | n/a | n/a |
| `delete_orphan_turn` | Transaction rolls back — turn row intact; typed error | n/a | n/a |
| Manual prose edit | Transaction rolls back — old prose intact, no compensating rows written, extraction not re-queued; typed error | n/a (no model) | n/a |
| Narrator revision | Chapter prose unchanged; `NarratorRevisionError` surfaced; `usage_log` row written by `streamNarration` if tokens billed | Same — `result.completed === false` or empty prose ⇒ no `edit_chapter_prose` call, chapter untouched | `streamNarration` makes one attempt; there is no auto-retry loop for revision. The owner re-submits manually. |
| Re-extraction (queued by an edit) | Handled by existing `extraction_queue` worker: row stays `queued`/`claimed`, stale-claim recovery re-runs it | Existing extractor behavior: `failed` status, chapter stays published and readable with `extraction_status = 'pending'`/`failed` badge | Existing queue policy; no change |

The one-live-turn invariant is untouched: none of these operations open a turn. Narrator revision runs against a `published` turn and leaves it `published`.

## Risks / Trade-offs

- **[Re-extraction of an edited chapter re-derives diffs that later chapters already built on]** → The shared `_reverse_chapter_diffs` helper only reverses a field a later change has *not* touched, and reports the rest as conflicts (same rule as rollback). The archive view and the edit panel surface the conflict count. This is the identical trade-off `rollback_chapter` already ships; editing a chapter deep in history is as risky as rolling one back and the UI says so.
- **[An imported chapter has no submissions, so narrator revision has thin context]** → Accepted and documented in D5: for a turn-less chapter the revision context is story + entities + preceding prose. That is strictly more than the campaign importer itself had, and the owner is giving an explicit instruction. A revision is opt-in per chapter.
- **[Prose is overwritten in place with no undo]** → Out of scope by decision (Non-Goals). Mitigation for the user: archive the chapter first if they want a safety net, then the pre-edit chapter is recoverable via restore — but only the *last* saved prose. A future change could snapshot prose into a `chapter_prose_revisions` table; not now.
- **[`_reverse_chapter_diffs` refactor touches `rollback_chapter`]** → The extracted helper must be byte-for-byte the current loop body. `supabase/tests/rollback_conflict.sql` already exercises that path end to end and must keep passing after the refactor; `supabase/tests/delete_chapter.sql` covers the purge path; a new `supabase/tests/edit_chapter_prose.sql` covers the edit path. All three run in `db reset` CI.
- **[Archive view is a new owner-only route]** → Follows the existing `members` / `consistency` owner/GM sub-route pattern under `stories/[storyId]/`; `requireUser` + `isOwner` guard, `notFound()` on failure, same as `baseline/[turnNumber]/page.tsx`.

## Migration Plan

1. **Keep** `supabase/migrations/20260905000002_delete_chapter.sql` (already applied locally). Add the `archived_at IS NULL` guard to `delete_chapter` inside a **new** migration rather than editing the applied one — `20260905000003_chapter_lifecycle.sql`:
   - `ALTER TABLE chapters ADD COLUMN archived_at timestamptz, ADD COLUMN archived_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;`
   - `CREATE FUNCTION _reverse_chapter_diffs(...)` — the shared helper; then `CREATE OR REPLACE FUNCTION rollback_chapter` and `delete_chapter` to call it (bodies otherwise unchanged; `delete_chapter` also gains the archive guard).
   - `CREATE FUNCTION archive_chapter`, `restore_chapter`, `delete_orphan_turn`, `edit_chapter_prose`.
   - `REVOKE EXECUTE ... FROM public, anon, authenticated` on each.
   - Partial index `chapters_archived_idx ON chapters (story_id) WHERE archived_at IS NOT NULL` for the archive view query.
2. Regenerate / hand-edit `apps/web/src/lib/supabase/database.types.ts` for the new RPCs (the repo hand-maintains this file — follow the existing alphabetical `Functions` block).
3. Engine + UI changes are additive; no existing signature changes except `DeleteChapterButton`'s mount point.
4. **Rollback strategy:** the migration is forward-only in the sense that dropping `archived_at` would lose archive state, but no existing behavior depends on the new columns/functions — reverting the app code leaves the DB objects unused and harmless. If the migration itself must be undone before release, a `20260905000004_revert_chapter_lifecycle.sql` dropping the four new functions, restoring `rollback_chapter`/`delete_chapter` to their prior bodies, and dropping the two columns is straightforward since nothing else references them.
5. After applying: run `supabase db query --local --file supabase/tests/rls_coverage.sql`, the three chapter test files, and `supabase db advisors --linked` per `CLAUDE.md`.

## Open Questions

- **Should re-extraction after an edit be automatic, or owner-confirmed?** This design makes it automatic (spec says "re-queue"), matching first-publication. If owners find surprise state changes from a prose tweak jarring, a follow-up could add a "re-extract now / leave state as-is" choice on the edit panel. Deferring — automatic is the consistent default.
- **Archive view: also surface `rolled_back_at` chapters?** They are still in the reading flow today. Out of scope here; the archive view lists archived + orphan-turns only. A rolled-back chapter the owner wants gone is archived then purged like any other.
