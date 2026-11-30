# Handoff: Voice Lab speaker attribution fixes (audit of HxH chapter 30)

**From:** Manager (Claude Opus)  **To:** Builder (Codex)  **Date:** 2026-11-30
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `voice-lab-speaker-reliability` task 5.3, plus the parser fixes from the ch30 audit (audit fixes 2 and 3)

## Goal
Dialogue in a rendered chapter is read in the right character's voice, and non-story blocks are not read aloud. Voice Lab uses StoryForge's stored speaker tags when they exist and falls back to its regex parser when they don't.

## Background (audit findings, 2026-11-30, HxH chapter 30)
- 95 clips were generated. Only 10 used a character voice, and 4 of those were wrong:
  - Mirel's "Better?" was read in Vanitas's voice.
  - Marit's "I hate it." and Pell's count were read in Solomon's voice.
- At least 17 dialogue lines went to the narrator, including every line of Hask's and Gino's.
- In `experiments/voice-lab/tts-service/chapter_parse.py`:
  - `_TAG_AFTER` (around line 40) matches only the `Name said` form. It misses `said Name` and tags placed before the quote (`Name said, "..."`, `Name: "..."`).
  - `_PRONOUN_TAG` maps he/she to the section's POV character even when another named character spoke last or was the last named subject.
  - `_SPEECH_VERBS` lacks common verbs such as gasped, breathed, snapped, rasped, counted.
  - `_PLAYER_CHOICES_RE` marks only the Player choices block as `meta`.
- Spoken that should not be:
  - the `## Reality Check` section (137 s);
  - the status recap paragraphs that start with bold labels such as `**What moved**` and `**Open threads**` (64 s);
  - stray fragments with no dialogue context, for example "Which Zyaire took for agreement." spoken as a line.
- StoryForge now stores per-line speaker tags in `chapters.speaker_tags`. Migration `20261127000001_chapter_speaker_tags.sql` is being applied locally by the Manager today. Voice Lab does not read them yet; that is task 5.3.

## Read first
1. `openspec/changes/voice-lab-speaker-reliability/` (`proposal.md`, `design.md`, `tasks.md`, `specs/`).
2. `apps/web/src/lib/engine/speaker-tags.ts` (stored format: `buildStoredSpeakerTags`, `parseStoredSpeakerTags`, `promptLines`) and `speaker-extraction.ts`.
3. `experiments/voice-lab/tts-service/chapter_parse.py` and `test_chapter_parse.py`.
4. How Voice Lab gets a chapter from StoryForge today. Search `experiments/voice-lab/tts-service/main.py` and the StoryForge Voice Lab routes under `apps/web/src/app` for the chapter fetch.
5. `experiments/voice-lab/tts-service/pytest.ini`.

## Scope
- **Do:**
  1. **Task 5.3.** When the chapter Voice Lab renders has valid stored tags for its current prose, use them to assign speakers. Validity follows the same rules as `parseStoredSpeakerTags`: tags for different prose are ignored. Fall back to the regex parser for untagged lines or when no valid tags exist. If StoryForge does not yet send `speaker_tags` to Voice Lab, add it to the existing fetch path. An additive field on an existing route or response is pre-authorized; a new route is not (stop and ask). Respect existing auth and membership checks.
  2. **Parser fixes** in `chapter_parse.py`:
     - Tags before and after the quote: `"...," said Name`, `Name said, "..."`, `Name: "..."`, and `"...," Name said`.
     - Widen the speech verbs.
     - Pronoun attribution resolves to the most recent named speaker or subject of matching use in the same paragraph or the one before. Use the POV character only when nothing closer exists.
     - A speaker name must match the roster, or a capitalized name at a tag position. Never assign a line to a character named only as an object.
  3. **Non-spoken blocks:**
     - Mark the `Reality Check` section `meta`. Match any heading level, case-insensitively.
     - Mark the status recap paragraphs led by bold labels (`**What moved**`, `**Open threads**`, and the same `**Label**` lead pattern in a trailing status block) `meta`.
     - Keep the existing Player choices handling. Check that `ChapterPlayer.tsx` already skips `meta` segments (task 1.2); change it only if it does not.
     - Do not branch on genre or story; these are generic chapter-structure labels.
  4. **Tests** in `test_chapter_parse.py` for each pattern above. Use short synthetic paragraphs modelled on the chapter 30 cases (they are listed in Background), and add tests for the tags-first path, including the fallback on prose mismatch.
- **Do not touch:**
  - `supabase/migrations/` and database data;
  - `apps/web/scripts/agy-image-bridge.mjs` and the image engine files (another Builder job owns them);
  - voice assignments in `storage/voicelab.db`.
  - Do not run `npm run build` (the Manager runs one build after both jobs). Do not add pip or npm packages.
- **Work in:** the working tree on branch `work/storyforge-2026-11-23`. No git commands.

## Decisions already made (do not reopen)
- Owner approved audit fixes 1 to 4 on 2026-11-30.
- Tag storage is the `chapters.speaker_tags` JSON column (task 5.1, done).
- Voice choices (Solomon on `am_santa`, Gino sharing `v-gruff-man` with Ging) are owner listening decisions. Do not change them.

## Acceptance checks
- [ ] Voice Lab pytest passes (from `experiments/voice-lab/tts-service`, the command `pytest.ini` implies). Paste the summary.
- [ ] If any `apps/web` file changed: `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web` pass. Paste the summaries.
- [ ] Parse the real chapter 30 prose and report the speaker for each dialogue line, plus whether Reality Check and the status recap come out `meta`. The prose is at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\95e58830-ec3a-4081-8f39-1678dafc1ca7\scratchpad\ch30-prose.md` (an in-project copy is at `handoffs/evidence/2026-11-30-hxh-ch30-prose.md`; use that if the temp path is not readable). Give the before and after counts of narrator-assigned dialogue lines.
- [ ] Tick task 5.3 in `openspec/changes/voice-lab-speaker-reliability/tasks.md` only if the tags-first path is implemented and tested. `openspec validate voice-lab-speaker-reliability` passes.

## Return format
Write a done note at `handoffs/2026-11-30-done-voice-speaker-fixes.md` (template `~/.agents/templates/done-note.md`).

## If blocked
Stop and put the question in the done note.

## Gate
none
