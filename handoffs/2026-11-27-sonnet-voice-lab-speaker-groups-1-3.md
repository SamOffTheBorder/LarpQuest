# Handoff: Sonnet Builder, voice-lab-speaker-reliability groups 1-3

Goal: implement tasks 1.1-1.2, 2.1-2.3, 3.1 of `openspec/changes/voice-lab-speaker-reliability/` (read proposal, design, specs/voice-lab-casting/spec.md, tasks.md first).

Read: `experiments/voice-lab/tts-service/chapter_parse.py`, `test_chapter_parse.py`, `main.py` (`/characters/auto-add`, roster sync endpoints), `db.py`, `test_auto_add_dedup.py`, `test_storyforge_sync.py`, `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx` and the roster screen.

In scope: only files under `experiments/voice-lab/`. Add tests with each change. Not in scope: apps/web, migrations, DB files, restarts, builds, git, network, real model or agy calls, reading `.env*`, `HunterXHunterLarp/`, `NarutoLarp/`, vaults, `storyforge-import.json`.

Notes:
- The Narrator preset is `v-narrator-m`; the default-voice picker never returns it. Pick from the preset list by sheet fields with a stable hash tiebreak; presets are data, no genre conditionals.
- "Player choices" block starts with `**Player choices, this round:**`; mark its segments kind `meta` and skip them in the player.
- Roster sync keys on entity id via `storyforge_character_link`; keep name matching only for first link.
- Run pytest for the tts-service tests (pytest.ini there) and `npx tsc --noEmit` in `experiments/voice-lab/web`. No servers.

Acceptance: scenarios in specs/voice-lab-casting/spec.md each covered by a test; checks pass; tick tasks 1.1-3.1 in tasks.md.

Return: done note at `handoffs/2026-11-27-done-voice-lab-speaker-groups-1-3.md` (what changed, files, real check output, what failed or skipped, questions). If blocked, stop and say why in the done note.
