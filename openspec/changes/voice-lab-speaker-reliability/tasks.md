## 1. Skip non-spoken blocks (fix 4)

- [x] 1.1 `chapter_parse.py`: mark the Player choices block `meta`; test in `test_chapter_parse.py`
- [x] 1.2 `ChapterPlayer.tsx`: skip `meta` segments; typecheck

## 2. Distinct default voices (fix 2)

- [x] 2.1 Pure default-voice picker (sheet fields, stable tiebreak, never Narrator) with tests
- [x] 2.2 Use it in `/characters/auto-add` and roster sync
- [x] 2.3 Roster badge for speaking characters on the Narrator voice

## 3. Entity-keyed roster sync (fix 5)

- [x] 3.1 Match by entity id via `storyforge_character_link`; test same-name entities

## 4. NPC extraction (fix 1)

- [x] 4.1 Post-publish speaker handler via `createEntity`; match names and aliases; retry on failure; tests

## 5. Speaker tags (fix 3)

- [x] 5.1 Decide storage (see design open question)
- [x] 5.2 Zod schema, prompt change, retry and typed error; tests
- [x] 5.3 Voice Lab reads tags first with fallback; tests

## 6. Verify

- [x] 6.1 Different-model review of each group; `npm test` and `npm run typecheck` from `apps/web`; Voice Lab pytest (2026-11-30: Sol APPROVE; web 3602 passed; pytest 286 passed + 2 known pre-existing `test_chapter_detect` failures; see review-log.md)
