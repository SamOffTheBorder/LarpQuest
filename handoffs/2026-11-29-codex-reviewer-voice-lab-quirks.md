# Handoff: review voice-lab quirk sounds (backend + web)

**From:** Manager (Claude)  **To:** Reviewer (Codex Sol)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds task 5.5

**Vault node:** none

## Goal
Independently review two builders' work (both Codex Terra) for the voice lab quirk-sound feature against the spec and design. You did not write it. Findings only: do NOT edit source files. The only file you write is the done note.

## Read first
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/`: `proposal.md`, `design.md` (D1-D6, starter kinds), `specs/quirk-sounds/spec.md`, `tasks.md`
- Builder done notes: `handoffs/2026-11-29-done-voice-lab-quirks-backend.md`, `handoffs/2026-11-29-done-voice-lab-quirks-frontend.md`
- Builder briefs (they hold the fixed API contract): `handoffs/2026-11-29-codex-builder-voice-lab-quirks-backend.md`, `handoffs/2026-11-29-codex-builder-voice-lab-quirks-frontend.md`

## Files under review (`experiments/voice-lab/`; this tree is git-ignored, so there is no diff, read the files)
Backend (`tts-service/`): `config.py`, `quirk_audio.py`, `quirk_plan.py`, `db.py` (quirk, plan-cache, status-revision tables/helpers), `engines/base.py`, `engines/f5_engine.py` (`synthesize_short`), `main.py` (quirk endpoints), `chapter_parse.py` (`scene_break_before`), tests `test_quirks.py`, `test_quirk_audio.py`, `test_chapter_parse.py`.
Web (`web/`): `src/api.ts`, `src/quirkPlayer.ts`, `src/quirkPlayer.test.ts`, `src/screens/Roster.tsx`, `src/screens/ChapterPlayer.tsx` (quirk wiring only), `tsconfig.app.json`.

## Questions to answer (rank findings by severity; each marked fix-now or owner-decision, with file and line)
1. **Contract match.** Do the response/request shapes in `main.py` match exactly what `api.ts` and `ChapterPlayer.tsx` send and read (field names, `audio_url`, 409 `detail` shape, `cues[]`, `clip_ids`, `warning`)? List every mismatch.
2. **Stage D hard limits** (`quirk_plan.py`): no cue in the speaker's own segment; min gap 4 segments overall; 12-segment per-character cooldown; ~30 s same-kind spacing; density scaling; per-chapter cap; density `off` returns empty without touching the cache; only present characters with a kept clip of that kind; conflicts keep higher confidence. Are these applied last and unconditionally, including when the model stage returns garbage or too many cues?
3. **Planner never raises**, Ollama failure/invalid output twice falls back to deterministic, endpoint never 5xx on planner trouble.
4. **No `voice_kind` (or genre/universe/media) branching** in new code; capability resolved via `supports_quirks` through the registry.
5. **Data safety.** Migrations additive and safe on the real `storage/voicelab.db`; rejecting never deletes rows or files; generation cannot overwrite an existing clip file; path handling cannot escape `storage/quirks/` (check character_id/clip id use in paths).
6. **Clip processing** (`quirk_audio.py` and `synthesize_short`): fix_duration formula, trim -40 dBFS, 1.6 s cap with fades, -3 dBFS peak, min length and RMS floor, engine lock shared with normal renders.
7. **Cache.** Key includes chapter text, kept-set (and status revisions), density, use_llm, `PLANNER_VERSION`; keep/reject invalidates.
8. **Player lifecycle** (`quirkPlayer.ts` + `ChapterPlayer.tsx`): narration is never gated or delayed by the plan (plan loads async, failure means no quirks); pause holds pending and pauses active; stop/skip/runId change clears everything; 300 ms tail guard; live volume (narration x quirk_volume); seeded deterministic clip pick; load/play errors swallowed and logged once; toggle off or density off makes no plan request; timer cleanup on unmount (no leaks); stale plan response for a previous chapter/run is ignored.
9. **Roster UI:** unsupported characters show the backend reason and cannot generate; audition at full level independent of quirk volume; `discarded` note; rejected hidden behind a toggle.
10. **Tests:** do they actually assert the spec scenarios, or only smoke-pass? Name any spec scenario with no real test.

## Scope and rules
- Read-only on all source. Write only the done note.
- Do not run npm builds, Docker, F5 or Ollama. You may run read-only checks. To run pytest from `tts-service`, use `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py`; if the sandbox blocks temp dirs, say so and review by reading instead (the Manager already ran the full suite outside the sandbox: 225 passed, 2 pre-existing chapter-detection failures; web build exit 0; 5/5 node tests).
- Do not touch git state.

## Return format
Done note `handoffs/2026-11-29-done-voice-lab-quirks-review.md` (template `~/.agents/templates/done-note.md`): ranked findings table (severity, file:line, issue, concrete failure scenario, fix-now or owner-decision), per-question verdict (1-10: ok / issue), spec scenarios lacking tests, and anything you could not check.

## If blocked
Write the blocker in the done note and stop. Do not guess.

## Gate
None.
