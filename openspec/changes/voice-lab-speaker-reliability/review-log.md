# Review log: voice-lab-speaker-reliability and HxH chapter 30 audit fixes

## 2026-11-30: HxH chapter 30 audit fixes 1-4 closed

**Decision:** accept both workstreams. The owner approved fixes 1-4 on 2026-11-30.

### Images (fixes 1 and 4)
- **Builder:** Codex A, Terra.
- **Review:** Codex Sol. First CHANGES NEEDED, then APPROVE (`handoffs/2026-11-30-done-chapter-image-fixes-review.md`).
- **Root causes fixed:**
  - **Agy bridge fallback picked up reference images.** When agy saved no image, the fallback took Antigravity's re-encoded copy of a reference (`.system_generated/logs/media/`), which the sha256 check misses.
    - Fix: skip `.system_generated`, and exclude images whose dimensions match a reference (PNG, JPEG and WebP, rotation-aware).
    - If a reference's dimensions can't be read, the fallback fails closed.
    - Root causes of the follow-up fix: WebP headers weren't parsed, and dimensions were compared in order only.
  - **Quota exhaustion went unnoticed.** Render failures were swallowed separately, so workers never learned the quota was gone.
    - Fix: the gateway keeps the HTTP status. A 429 stops new work, and the remaining rows are settled as failed.
    - Follow-up root causes:
      - the gateway dereferenced a null body before checking HTTP status;
      - the quota-skip updates ignored their errors.
  - **No aspect ratio was requested.** Now 3:2 landscape, in the prompts, the bridge instruction and the OpenRouter `image_config`.
  - **The image prompt projection dropped all entity data.** The appearance field now passes through, after GM notes are stripped and with a 400-character cap.
- **Data repair (local):** 18 false-complete `chapter_images` rows marked failed. Count: 18 before, 18 after. Nothing deleted.
- **Open:** OpenRouter's `image_config: { aspect_ratio: '3:2' }` is UNVERIFIED. Checking it needs a paid call, which needs owner approval.

### Voice speaker attribution and meta blocks (fixes 2 and 3)
- **Builder:** Codex B, Terra, six rounds.
- **Review:** Codex Sol, `handoffs/2026-11-30-done-voice-speaker-fixes-review.md`. CHANGES NEEDED three times, then APPROVE at re-review 3.
- **Root causes fixed** (detail in `handoffs/2026-11-30-done-voice-speaker-fixes.md`):
  - **Stored tags were never used.** The render path sent prose only, and trimmed it, so stored tags could not be used or checked against the prose. Now the snapshot sends `speaker_tags` and the Voice Lab reads tags first, falling back to the parser.
  - **Fallback parser gaps:**
    - missing speech-tag forms;
    - pronouns attributed to the POV character only;
    - each quote resolved on its own;
    - non-story sections (Reality Check, status recap) read as prose.
  - **Mapping and alternation (round 3 fixes):**
    - wrapped quotes could shift a tag onto the next line;
    - alternation accepted more than two people;
    - the subject check bypassed the quoted-phrase safeguard;
    - a feminine-pronoun shortcut guessed an antecedent without evidence.
  - **Pronoun agreement (rounds 4-6):**
    - the last-subject fallback ignored pronoun use it already knew was incompatible;
    - object pronouns and possessives taught the subject's class;
    - the reply preference overrode a matching named subject;
    - a name later in the sentence was not guarded across a sentence boundary.
- **Accepted limits:**
  - a character's pronoun class can stay unknown;
  - unnamed dialogue can stay with the narrator;
  - recap detection needs a `Status` heading (Manager decision; this avoids silencing story paragraphs that open in bold).

### Manager verification
- **Web:** `npm run typecheck` exit 0; `npm test` 262 files, 3602 passed, 3 skipped; `npm run build` exit 0.
- **Voice Lab pytest, full suite run outside the sandbox:** 286 passed. Two known failures in `test_chapter_detect`, both pre-existing (logged 2026-11-29, root cause not yet established):
  - `test_ogfile_splits_into_35_chapters`
  - `test_gm_testing_file_two_senju_is_its_own_chapter_not_a_shared_section`
- **Chapter 30 re-tag (local, Claude bridge, Haiku):**
  - 17 tags stored. Prose lines 28 (Mirel) and 30 (Vanitas) are correct.
  - 4 NPCs created: Hask, Mirel, Marit and Pell. Each is a real named speaker in the prose.
  - Counts before → after:
    - entities 37 → 41;
    - entity_history 293 → 297;
    - usage_log 545 → 548. Two of the three new rows are runs that failed because the bridge wasn't running yet.
  - The other 30 chapters were not re-tagged.

## 2026-11-30: owner decisions after close-out
- **No re-tag of old chapters.** Chapter 30 keeps its tags. Older chapters use the fallback parser, and new chapters get tags from the speaker step.
- **Paid 3:2 check approved:** one OpenRouter image call. The result is recorded below.
- **3:2 check result (2026-11-30): NOT VERIFIED.** The single approved call went through `generateImage` with the default model `google/gemini-2.5-flash-image` and `aspectRatio: '3:2'`. OpenRouter answered HTTP 402: the account has no credit. Nothing was billed (0 tokens, $0). The gateway showed the GM-facing 402 message and recorded a failed usage row, as designed. There was no retry. Verifying 3:2 needs OpenRouter credit, then a new owner approval.

## 2026-11-30: pre-commit review of the whole working tree
The owner asked for every change to be reviewed before the commit and push. Two Sonnet reviewers went over the tree, one on lib and migrations, one on app routes and components. Neither found a blocker.

**Fixed by the Manager.** Small fixes, each spot-checked by a different model:
- **Mojibake in 8 files.** Root cause: Windows tooling read UTF-8 text as cp1252 and saved it back, so `—` became `â€”`.
  - Most of the damage came from this diff.
  - `universes.ts` was already double-encoded at HEAD, with one byte lost; its em dashes were restored by hand.
  - One user-facing error string in `media-gateway.ts` was affected.
- **Multi-file reference uploads were refused with a generic error.** Root cause: the server-action body limit was 3 MB, but the picker allows several 2 MB files.
  - The limit is now 11 MB, with a 5-file cap enforced in the action and stated in the picker.
- **Role errors leaked ids to the client.** Root cause: `illustration-actions.ts` `errorMessage` returned `InsufficientRoleError.message`, which carries user and story ids.
  - It now returns "Only the GM can do that.", the same as `world/actions.ts`.
- **A bad `chapterId` made the Voice Lab snapshot return 404.** Root cause: the id went to Postgres without a UUID check; the cast error was caught as "not found".
  - Ids that aren't UUIDs are now ignored.

**Owner decisions, not fixed:**
- **`chapter_images.batch_id` has no column grant for `authenticated`.** Migration 20261124000005 grants columns one by one, so later columns are missing. All current reads use the service-role client, so nothing is broken today. Add a grant if a session-client read is ever needed.
- **Profile-character cascade deletes leave storage objects behind** unless the delete goes through `deleteProfileCharacter`.
- **`story_plan_edits` cascades away with its story.** This matches the other per-story tables.
- **`armBeat` records the triggering GM as `editor_id`** for `beat_check` rows, not null.
- **The Voice Lab image poll reads every batch** and then filters to the latest. Correct, but wasteful on long stories.
- **`queueSweep` is registered with Inngest unconditionally** and is a no-op when hosted.
- **The OpenRouter image body no longer has the "Manga-style panel illustration." prefix.** Style now comes from the story's image style.
