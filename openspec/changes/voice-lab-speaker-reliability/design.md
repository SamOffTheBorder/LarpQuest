## Context

Voice Lab parses chapter markdown into segments (`kind`, `text`, `speaker`) in `chapter_parse.py`, resolves speakers through the roster (`charByName` in `ChapterPlayer.tsx`), and defaults unattributed text to `__narrator__`. StoryForge writes the chapter, then runs post-publish extraction. See the proposal for the failure case and the model-complexity table; this file notes only deltas.

## Goals / Non-Goals

**Goals:** every named speaker has a roster character with a non-Narrator voice before playback; new chapters need no guessing; none of this blocks publication.

**Non-Goals:** changing voice engines; re-rendering old chapters automatically; retroactive tags for old chapters.

## Decisions

1. **Non-spoken blocks (4).** The parser marks a block starting with `**Player choices` as kind `meta`; the player skips it. A StoryForge-side marker alone was rejected because old chapters would stay broken.
2. **Default voice (2).** Choose from the preset list by sheet fields (age, sex hints, tone words) with a stable hash tiebreak so characters differ; never the Narrator preset. A pure function with tests. The roster screen shows a "speaks, on Narrator voice" badge. Voice presets are data, so no genre conditionals.
3. **NPC extraction (1).** The existing post-publish extraction proposes new named speakers; a handler creates entities through `createEntity` (writes the history row) with `controlled_by` null. Failure queues a retry; publication is untouched.
4. **Speaker tags (3).** Chapter output gains a structured list of `{line_index, speaker}` validated by a Zod schema (one retry with the error appended, then a typed error). Stored with the chapter and read by the Voice Lab first, falling back to current attribution.
5. **Roster merge (5).** Sync keys on the StoryForge entity id via `storyforge_character_link`; name matching stays only as a first-link heuristic.

## Risks / Trade-offs

- Tag drift if the model skips lines → per-line fallback to current attribution.
- Duplicate NPCs → match on name and alias before creating.
- Prompt growth from tags → measure token cost on one chapter before enabling by default.

## Open Questions

- Tag storage: JSON column on `chapters` vs markers in prose. Decide before task 5.1; a column needs a migration and RLS review.
