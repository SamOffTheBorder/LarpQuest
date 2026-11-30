# Done: voice-lab-speaker-reliability groups 1-3 (Sonnet Builder)

Tasks 1.1, 1.2, 2.1, 2.2, 2.3, 3.1 done and ticked in `openspec/changes/voice-lab-speaker-reliability/tasks.md`. Not self-reviewed; needs a different agent.

## What changed (all under experiments/voice-lab/)
- 1.1 `tts-service/chapter_parse.py`: the "Player choices" block (and list lines following it) is emitted as `kind: "meta"`, markers stripped. Fixed the regex (`\b` had become a stray `\x08` byte, so it never matched). `main.py` render and `llm_attribute.py` context exclude `meta` like `heading`.
- 1.2 `web/src/api.ts` (kind union adds `meta`), `web/src/screens/ChapterPlayer.tsx`: `defaultAssign` skips heading/meta, `cineLine` returns null for meta.
- 2.1 new `tts-service/voice_default.py`: pure picker (sex and trait cue tables as data, sha1 tiebreak, never a `v-narrator*` or configured narrator id, kokoro presets only, avoids taken voices).
- 2.2 `main.py`: `auto_add`/`auto_voice` use the picker; `sync_storyforge_roster` gives voice-less characters a default via `_assign_default_voices` (never overwrites an existing voice).
- 2.3 new `web/src/narratorFlag.ts`; `ChapterPlayer` reports dialogue speakers via `onSpeakers`; `App.tsx` holds `speakerNames`; `Roster.tsx` shows a warning badge when a speaking character has no voice or a Narrator preset.
- 3.1 Roster sync already matched by entity id via `storyforge_character_link` and never by name, so no code change was needed; added tests proving it.

## Tests added
- `test_voice_default.py` (10), `test_default_voice_wiring.py` (8, includes same-name-two-stories, same-name-different-entities, rename keeps identity, new entity does not claim old row), `test_chapter_parse.py` (+3).

## Checks (real output)
- `pytest -q` in tts-service: `2 failed, 210 passed`. Failures: `test_chapter_detect.py::test_ogfile_splits_into_35_chapters` (46 != 35) and `test_gm_testing_file_two_senju_is_its_own_chapter_not_a_shared_section` (3 != 2). They read NarutoLarp data files, not code I touched; I did not confirm against git that they failed before my change.
- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.app.json` in `web`: no output, exit 0.

## Skipped / not done
- No unit test for the TS badge helper (`narratorFlag.ts`): the web app has no test runner and I may not add deps. Checked ad hoc with node strip-types only (all true).
- No servers, builds, git, or UI run; the badge was not seen in a browser.
- Handoff said "keep name matching for first link": there is no name matching in sync, so nothing was kept or added.

## Questions for owner
- Should the badge also consider the configured `narrator_preset` setting (currently any `v-narrator*` id plus no-voice)?
- Are the 2 `test_chapter_detect` failures known (NarutoLarp data drift)?
