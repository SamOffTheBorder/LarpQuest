## Why

Once a story has chapters — especially a story built by campaign import — an owner has no way to correct the chapter record. `rollbackChapter` reverses a chapter's entity effects but deliberately keeps the prose visible, and there is no path to remove a chapter, hide it from the reading flow reversibly, fix a typo in its prose, or ask the narrator to rewrite it. The concrete trigger: a campaign import leaves a real transcript intact but the first in-app turn played on top of it produced a ~1KB stub chapter standing on incomplete extracted state, and the owner can neither delete it nor regenerate it in place — the turn loop only regenerates `failed` turns, and this one published.

## What Changes

- **Chapter archive / restore.** An owner can archive a published chapter. An archived chapter is removed from the story's reading flow, export, share view, and search (the same visibility surface `hidden_at` already governs), but its row, prose, and entity effects are untouched and it can be restored to exactly its prior state.
- **Per-story archive view.** A new route lists a story's archived chapters and its orphaned `turns` rows (a `published` turn whose chapter has been purged). From here an owner can restore a chapter, or **purge** it — permanent deletion via the already-written `delete_chapter` database function, which reverses the chapter's still-live entity effects through compensating history rows, deletes the row (cascading its queue/media/report rows), and recomputes `stories.current_turn`. Purge also removes a named orphan `turns` row so its turn number is freed for replay.
- **In-card manual prose edit.** Each chapter card gains an expandable editor (in place, not a new route or a new chapter) where an owner or GM can edit the chapter's prose directly. Saving keeps the same `chapters` row and `turn_number`.
- **In-card AI revision.** The same expandable panel offers a "revise with the narrator" action: the owner gives a revision instruction, the narrator regenerates the chapter's prose against the same assembled context plus that instruction, and the result replaces the existing chapter's prose in place. Submissions for the turn are never touched (they persist independently, per `turn-loop`).
- **Extraction reconciliation for in-place edits.** Any edit that changes a chapter's prose — manual or AI — MUST first reverse every entity diff that chapter has already applied (compensating rows, append-only), then re-queue extraction for that chapter. Publication-style ordering holds: the edited prose is saved and readable immediately; re-extraction runs after and never blocks the save.
- The `delete_chapter` migration (`20260905000002_delete_chapter.sql`), its `deleteChapter` engine function, and `DeleteChapterButton` are **kept** as the purge primitive; the button moves from the chapter card to the archive view.

## Capabilities

### New Capabilities
- `chapter-management`: An owner's lifecycle controls over an existing chapter after publication — archive, restore, purge (permanent delete with entity-effect reversal and turn-number reclamation), and in-place prose editing both by hand and by narrator revision, with a defined reconciliation against append-only entity history and the extraction queue. Includes the per-story archive view.

### Modified Capabilities
- `turn-loop`: The "Publication precedes extraction" requirement is extended to cover re-extraction triggered by an in-place edit of an already-published chapter — an edit re-queues extraction and MUST NOT be blocked, delayed, or reversed by it, mirroring first publication.
- `entity-state`: The "Rollback via history" requirement gains a sibling scenario — purging or in-place-editing a chapter reverses that chapter's diffs the same way an unpublish does, via compensating rows, surfacing a conflict (not a silent overwrite) when a later change has since touched a field.

## Impact

- **Migrations**: keep `20260905000002_delete_chapter.sql`; add a migration for `chapters.archived_at` / `archived_by` (nullable, owner-gated like `hidden_at`), an `archive_chapter` / `restore_chapter` function pair, an `edit_chapter_prose` function (reverse-diffs + update prose + re-queue extraction in one transaction), and a `delete_orphan_turn` function for the archive view. RLS on every new column path, gated through `story_members`, owner-only for archive/restore/purge and owner-or-GM for prose edit (matching `entity-state`'s manual-edit rule).
- **`apps/web/src/lib/engine/chapters.ts`**: `archiveChapter`, `restoreChapter`, `editChapterProse`, `reviseChapterWithNarrator`, `listArchivedChapters`, `deleteOrphanTurn`; `listChapters` and the share/export/search readers exclude `archived_at IS NOT NULL` the same way they already exclude hidden chapters for non-managers.
- **`apps/web/src/lib/supabase/database.types.ts`**: new RPC signatures.
- **UI**: new `apps/web/src/app/stories/[storyId]/archive/page.tsx`; chapter card gains an `ArchiveChapterButton` and an expandable `ChapterEditPanel` (manual textarea + narrator-revision form); `DeleteChapterButton` moves into the archive view.
- **AI**: narrator revision reuses the existing `narrator` role and `generateTurn`'s context assembly; no new role, no new model string at a call site, one `usage_log` row per revision call including failures.
- **Docs**: `docs/docs/architecture/` note on the chapter lifecycle after publication.
- No engine conditional on genre, universe, or media type is introduced; all new dispatch is on chapter/turn state only.

## Non-goals

- **No chapter reordering or insertion.** Turn numbers stay dense and monotonic; this change reclaims a freed trailing number on purge but does not let an owner renumber or splice chapters.
- **No per-paragraph or structured prose editing.** The manual editor is a plain textarea over the whole `prose` field; rich editing is out of scope.
- **No revision history for prose itself.** Entity history stays append-only, but a chapter's `prose` is overwritten in place on edit — prior prose is not versioned or recoverable (archive/restore protects the *chapter*, not each prose revision).
- **No automatic re-validation or re-gatekeeping** of edited prose. An in-place edit re-queues *extraction* only; it does not re-run the validator/gatekeeper loop.
- **No non-owner archive access.** Archived chapters and the archive view are owner-only; GMs get in-place prose edit (consistent with their existing entity-edit rights) but not archive/purge.
- Phase: this is **Phase 8 (Polish)** work — it refines lifecycle controls over the Phase 1 turn loop and Phase 1 entity history without adding a new phase's mechanics.
