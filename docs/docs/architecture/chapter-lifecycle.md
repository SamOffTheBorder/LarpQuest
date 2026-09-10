---
sidebar_position: 12
title: Chapter Lifecycle After Publication
---

# Chapter Lifecycle After Publication

A chapter is published the moment narration produces complete, non-empty prose
([The Turn Loop](/architecture/turn-loop)). After that, an owner has five
distinct controls over it. They differ in what they touch and what can be
undone.

## Reader status and generation time

Every generated chapter has a **Quick Status** disclosure immediately above
its prose. It starts closed whenever the chapter is rendered, and reads the
current structured state for player-controlled entities plus entities supplied
to that chapter's context; it is not a second, narrator-written status record.

While a chapter is being written, the turn panel shows elapsed time and an
advisory estimate of time remaining. Successful narrator generations retain a
nullable `generation_duration_ms` value on their chapter and show the completed
writing time in the reader. Imported and legacy chapters intentionally have no
fabricated duration.

| Control | Touches prose? | Touches entity state? | Visible in reader? | Reversible? | Who |
|---|---|---|---|---|---|
| **Hide** | No | No | No (non-managers only) | Yes — unhide | owner / GM |
| **Rollback** | No | Yes — reverses this chapter's diffs | Yes, with a badge | Partly — compensating rows, no un-rollback | owner |
| **Archive** | No | No | No (everyone) | Yes — restore | owner |
| **In-place edit** | Yes — overwrites `prose` | Yes — reverses this chapter's diffs, then re-extracts | Yes | No — prior prose is not versioned | owner / GM |
| **Purge** | Deletes the row | Yes — reverses this chapter's diffs | Gone | No | owner, archived chapters only |

## The shared reversal helper

Rollback, in-place edit, and purge all reverse a chapter's applied entity
diffs the same way: `_reverse_chapter_diffs` (migration
`20260905000003_chapter_lifecycle.sql`) walks the chapter's non-reversal
`entity_history` rows newest-first and writes a **compensating** row per
reversal — the append-only ledger is never edited or deleted. A field a later
change has since moved is left untouched and reported as a conflict, not
silently overwritten. Rollback additionally stamps `rolled_back_at`; edit and
purge do not (edit keeps the chapter live, purge removes it).

## Archive and restore

`archive_chapter` / `restore_chapter` set and clear `chapters.archived_at` /
`archived_by`. An archived chapter is filtered out of the story reader,
`search_story`, the export, and the public share view — for **everyone**,
owner included, unlike hide which only affects non-managers. Nothing else
about the chapter changes; restore puts it back exactly as it was, in its
original turn-number position.

Archived chapters live in a per-story **archive view**
(`/stories/[storyId]/archive`, owner-only), which also lists **orphaned turn
records** — a `published` `turns` row whose chapter has been purged.

## In-place editing

Each chapter card exposes an editor for owners and GMs (matching their
existing entity-edit rights). Two paths, both keeping the same `chapters` row
and `turn_number`:

- **Save prose** — overwrite the text by hand.
- **Revise with the narrator** — give a free-text instruction; the `narrator`
  role rewrites the chapter against the same assembled context a turn would
  get (minus player submissions), plus that instruction. The model is
  resolved from `stories.model_config`; a `usage_log` row is written even on a
  billed failure; a failed or empty generation leaves the prose untouched.

Either path runs `edit_chapter_prose` in one transaction: reverse this
chapter's still-clean diffs, overwrite `prose`, clear `extracted_diffs`, set
`extraction_status = 'pending'`, and re-arm the `extraction_queue` row. The
saved prose is readable immediately; re-extraction runs afterward through the
normal queue worker and can never block or reverse the save — the same
"publish, then extract" rule as first publication. A byte-identical edit is a
no-op.

## Purge and turn-number reclamation

Purge (`delete_chapter`) is reachable only from the archive view — the
function itself rejects a chapter that is not archived. It reverses the
chapter's still-clean diffs, deletes the row (cascading its extraction-queue,
memory-queue, report, and media rows; `entity_history.chapter_id` is set to
null so the ledger survives), and recomputes `stories.current_turn` from the
highest remaining turn number across `turns` and `chapters`.

`open_turn` derives the next turn number from that same
`max(turn_number)` across both tables. Purge automatically removes the
chapter's own `published` orphan turn row when no other chapter shares its
number, so the number is immediately available for a new turn. A
non-published turn (open or generating) is left intact because it may
represent a live session. The archive view's `delete_orphan_turn` action
remains available for published orphan rows created by other causes.

Archive and restore recompute `stories.current_turn` from visible chapters and
turn rows: archiving a trailing chapter moves the counter back, and restoring
it moves the counter forward again. Existing turn numbers are never
renumbered.

Verified end to end against real tables in `supabase/tests/delete_chapter.sql`,
`supabase/tests/edit_chapter_prose.sql`, and
`supabase/tests/archive_restore_chapter.sql`.
