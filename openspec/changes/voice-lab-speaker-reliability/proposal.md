## Why

Chapter 9 of the Base World story rendered badly in the Voice Lab: Mirel and Pell had no character so ~15 of their lines went to the Narrator, the "Player choices" block was read aloud as speakerless dialogue, only 11 of 37 dialogue lines had a speaker (attribution depends on "X said" tags and an optional Ollama pass), and most roster characters sat on the placeholder Narrator voice. Each cause recurs on every chapter, so one-off fixes will not hold.

## What Changes

- Voice Lab parser skips the "Player choices" block as non-spoken (fix 4).
- New characters get a distinct, non-Narrator default voice chosen from their sheet; the Voice Lab flags any speaking character still on the Narrator voice (fix 2).
- After a chapter is published, extraction creates NPC entities for new named speakers, with `entity_history` rows, never blocking publication (fix 1).
- StoryForge emits per-line speaker tags as Zod-parsed structured output; the Voice Lab reads them first and falls back to guessing only for older chapters (fix 3).
- Voice Lab roster sync merges characters by entity id, not name (fix 5).

## Capabilities

### New Capabilities
- `speaker-npc-extraction`: post-publish creation of NPC entities for new named speakers.
- `chapter-speaker-tags`: per-line speaker tags in chapter output, schema-validated, consumed by the Voice Lab.
- `voice-lab-casting`: non-spoken blocks, distinct default voices, Narrator-voice flag, entity-keyed roster sync.

### Modified Capabilities

## Impact

- `experiments/voice-lab/tts-service/chapter_parse.py`, `main.py`, `db.py`; `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx` and the roster screen.
- `apps/web/src/lib/engine/` extraction and chapter generation; chapter output Zod schema; prompts.
- No new dependencies. No migration expected for fixes 4, 2 and 5; fixes 1 and 3 may add a nullable column or JSON field (decided in design).

## Model complexity

| Stage | Complexity | Anthropic (Pro) | Codex (Pro) | Latitude / fallback |
|---|---|---|---|---|
| Proposal / specs | Low-medium, clear scope | Sonnet | Terra | Haiku for boilerplate |
| Design | Medium: cross-cutting, structured-output risk | Opus | Sol | Sonnet if scope shrinks |
| Implementation 4, 2, 5 | Low-medium, local | Sonnet builds, Opus reviews | Terra | Escalate to Opus on repeated test failure |
| Implementation 1, 3 | Medium-high: extraction and prompts | Sonnet builds, Opus reviews | Terra builds, Sol reviews | Codex is out of usage until 2026-11-28; acting on the Codex column is manual |
