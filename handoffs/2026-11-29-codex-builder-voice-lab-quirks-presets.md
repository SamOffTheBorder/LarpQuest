# Handoff: voice-lab quirk sounds for preset voices (owner reversal of "clone only")

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds, preset-voice extension

**Vault node:** none

## Goal
The owner decided (2026-11-29) that quirk clips must also be generatable for characters whose voice_kind is `preset` (Kokoro and the other catalogue presets such as `am_echo`), starting with Vanitas. This reverses the earlier "clone only" decision. Preset voices cannot clone laughs, so clips are the preset voice speaking the sayable text ("hehe", "hmph") through the same trim/cap/fade/normalise pipeline, then audition-and-keep as before.

## Read first
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/` : `design.md` (D2 point 4 and D6 say clone-only), `specs/quirk-sounds/spec.md`, `tasks.md`
- `experiments/voice-lab/tts-service/`: `engines/base.py`, `engines/f5_engine.py` (`synthesize_short`), `engines/openvoice_engine.py` (`PresetEngine.synthesize`, Kokoro delegation), `engines/kokoro_engine.py`, `engines/registry.py`, `main.py` (`_quirk_engine`, `generate_quirks`, around lines 2170-2260), `quirk_audio.py`, tests `test_quirks.py`
- `experiments/voice-lab/web/src/api.ts` (quirk types), `web/src/screens/Roster.tsx` (quirks panel)

## Scope
- **Do:**
  1. Spec first: edit `design.md` (D2.4 and D6 "Quirks for Kokoro/preset voices"), `specs/quirk-sounds/spec.md` and `proposal.md` where they say clone-only, so they state that clone voices use fixed-duration F5 with seeds and preset voices speak the text deterministically through the existing preset engine. Then `openspec validate voice-lab-quirk-sounds` must pass (run from `experiments/voice-lab`).
  2. `PresetEngine`: `supports_quirks = True` and `synthesize_short(character_id, voice_ref, text, seed)` returning `(audio float32 mono ndarray, sample_rate)`. Implement it by calling the existing `synthesize(...)` for the preset id, reading the wav with soundfile, and returning it (delete nothing; the render file under renders/ may be left as the existing renders are). Preset rendering is deterministic, so `seed` is ignored. Do not branch on `voice_kind` or preset engine name; Kokoro vs OpenVoice stays inside `PresetEngine.synthesize`.
  3. `main.py` `_quirk_engine`: replace the hard-coded "clone reference file must exist" check with an engine-owned capability. Suggested: add `def quirk_source_problem(self, character: dict) -> str | None` on `Engine` (default None... or returns a reason), `CloneEngine` returns the "clone reference is missing" reason when `voice_ref` is not an existing file, `PresetEngine` returns a reason only when `voice_ref` is empty. The unsupported message strings for other engines stay as they are. No new `voice_kind ==` comparisons in main.py or quirk modules. The existing user-facing reason for a character with no voice assigned stays.
  4. Duplicate handling: preset takes are deterministic, so the same text gives an identical clip. In `generate_quirks`, for an engine that is not seeded (add class attribute `quirk_seeded = True` on `CloneEngine`, `False` on `Engine`/`PresetEngine`), skip any utterance whose text already exists for that character and kind among non-rejected rows, and report it in `discarded` with `reason: "duplicate"`. Only the texts of the kind are cycled once for unseeded engines (no `takes` exceeding the number of distinct texts). For `body.text` custom text the same duplicate rule applies. Clone behaviour is unchanged.
  5. Web: add `"duplicate"` to the discarded reason type in `api.ts` and make sure Roster shows it as a short note (follow the existing `discarded` display). Nothing else in web changes. The quirk player and planner are engine-agnostic and must not change.
  6. Tests (Ollama/engines mocked, temp DB, no real storage): a preset character now returns `supported: true`; a preset generate creates clips via a mocked `PresetEngine.synthesize_short`; duplicate text is reported and not re-created; a character with no voice or empty `voice_ref` still returns the typed 409; clone behaviour tests still pass; capability test reads the flags (no `voice_kind ==`). Update any existing test that asserted preset characters are unsupported (that assertion is now intentionally obsolete, say which).
- **Do not touch:** `storage/` contents, `storage/voicelab.db`, `apps/web/`, git state (read-only .git), package.json/lockfiles, the planner's Stage D logic, `ChapterPlayer.tsx`/`quirkPlayer.ts`. Do not run npm builds, Docker, F5 or Kokoro models, or Ollama.
- A reviewer (Codex Sol) is reading the same quirk files read-only right now. Keep edits minimal and confined to the lines you need so its file:line references stay valid.

## Decisions already made (do not reopen)
- Owner chose presets over cloning for Vanitas (2026-11-29). Quality will be plainer than clones; that is accepted. Per-character pitch/speed shaping of preset voices is NOT applied to quirks in this change (note it in the done note as a follow-up).

## Acceptance checks
- [ ] `openspec validate voice-lab-quirk-sounds` passes (real output).
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py test_voice_default.py` passes (the full suite is run by the Manager outside the sandbox; if the sandbox blocks temp dirs use the workarounds from `handoffs/2026-11-29-done-voice-lab-quirks-backend.md`, and say so).
- [ ] From `experiments/voice-lab/web`: `npx tsc -b --noEmit` exits 0 (no `npm run build`, the Manager runs it).
- [ ] grep shows no new `voice_kind ==` in the changed files.

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-presets.md` (template `~/.agents/templates/done-note.md`): what changed, files, real check output, the obsolete test(s) you changed, anything skipped.

## If blocked
Stop and write the question in the done note. Do not guess on design.

## Gate
None. Sol reviews after.
