# Handoff: voice-lab quirk sounds, backend (tasks 1 and 2)

**From:** Manager (Claude)  **To:** Builder (Codex Terra)  **Date:** 2026-11-29
**Project:** c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** voice-lab-quirk-sounds tasks 1.1-1.6 and 2.1-2.6

**Vault node:** none

## Goal
The voice lab's tts-service can generate, store, audition-gate and serve short cloned "quirk" clips (giggle, hmph, ...) per character, and can plan, from a chapter's segments, where those clips should fire. A separate builder is doing the web side at the same time against the API contract below, so the contract is fixed.

## Read first
- `experiments/voice-lab/openspec/changes/voice-lab-quirk-sounds/` : `proposal.md`, `design.md` (D1-D4 and the starter-kinds table), `specs/quirk-sounds/spec.md`, `tasks.md`
- `experiments/voice-lab/tts-service/engines/base.py`, `engines/f5_engine.py` (`CloneEngine.synthesize` is the pattern for `synthesize_short`), `engines/registry.py`
- `experiments/voice-lab/tts-service/config.py`, `db.py` (copy its ALTER-guard/CREATE IF NOT EXISTS migration style), `main.py` (how endpoints, the engine lock and storage paths are used)
- `experiments/voice-lab/tts-service/chapter_parse.py` (`parse_chapter`, `_roster_match`), `llm_attribute.py` (`_ollama`, `_extract_json_array`, `ollama_available`)
- Existing tests such as `test_voice_default.py`, `test_chapter_parse.py` for style

## Scope
- **Do:** tasks 1.1-1.6 and 2.1-2.6 in `tasks.md`, only under `experiments/voice-lab/tts-service/`. Tick the boxes in `tasks.md` you complete.
- **Do not touch:** anything under `experiments/voice-lab/web/`, `apps/web/`, `supabase/`, git state (read-only `.git`; no branch/commit steps), `storage/` contents, `storage/voicelab.db` (the real DB; tests use a temp DB), `package.json` files. No new Python dependencies; numpy and soundfile style helpers already in the venv (check `audio_utils.py`) are fine.
- **Work in:** the working tree as is. Do not run Docker, the F5 model, or Ollama. Tests mock the engine and Ollama and must not read ambient env vars.

## Decisions already made (do not reopen)
- Clone engine only. Kokoro/Kitten/preset characters get a typed `QuirkUnavailable`. Resolve via the engine registry and `engine.supports_quirks` (False on `Engine`, True on `CloneEngine`); no `voice_kind` string comparisons in new code (project rule: no conditionals on genre/universe/media type).
- 23 starter kinds, data only in `config.py`: giggle, chuckle, laugh, snicker, snort, hmph, tsk, hum, mm, hmm, sigh, gasp, wow, grr, ugh, aww, yay, yelp, oops, gulp, yawn, ha, tch. Texts per kind are in the table in `design.md`. Users may also pass any other kind slug (validate: lowercase `[a-z0-9-]{1,24}`), in which case `text` is required in the request.
- Rejected clips stay in the DB and on disk; the app never deletes quirk files.
- Planner guarantees live in code (Stage D), not in the model. Ollama is optional, one retry, then deterministic fallback; planning never raises to the caller.
- Plan is cached and playback never waits on it.

## Additive change needed in the parser
`parse_chapter` drops `---` rules, so the planner cannot see scene breaks. Add an optional boolean `scene_break_before: true` on the first segment emitted after a `---` rule (and on the first segment after a heading is NOT required; headings already appear as `kind: "heading"` and the planner treats a heading as a scene break too). Additive only; existing consumers and `test_chapter_parse.py` must still pass unchanged. Add one test for it.

## API contract (the web builder codes against this exactly)
All JSON. Errors use the existing FastAPI HTTPException shape `{detail: ...}`; `QuirkUnavailable` is HTTP 409 with `detail` = `{"code": "quirk_unavailable", "character_id": ..., "character": <name>, "reason": <string>}`.

- `GET /quirk-kinds` -> `{"kinds": [{"kind": "giggle", "texts": ["hehe", ...]}, ...]}`
- `GET /characters/{cid}/quirks` -> `{"supported": bool, "reason": string|null, "quirks": [Quirk, ...]}` where `reason` explains unsupported (null if supported). `Quirk = {"id", "character_id", "kind", "text", "duration_ms", "status", "created_at", "audio_url": "/quirks/<id>/audio"}`. Sorted newest first. Includes rejected rows.
- `POST /characters/{cid}/quirks/generate` body `{"kind": string, "takes"?: int (1..QUIRK_TAKES, default QUIRK_TAKES), "text"?: string}` -> `{"created": [Quirk...], "discarded": [{"text": string, "reason": "too_short"|"too_quiet"}]}`. 409 `quirk_unavailable` when unsupported (and no rows created).
- `POST /quirks/{id}/keep` -> Quirk (status `kept`); `POST /quirks/{id}/reject` -> Quirk (status `rejected`). Both are valid from any status (the owner can change their mind). 404 if unknown.
- `GET /quirks/{id}/audio` -> `audio/wav` (works for any status, so rejected clips can still be auditioned). 404 if unknown/missing.
- `POST /chapters/quirk-plan` body `{"segments": [...parsed segments as returned by the existing parse endpoint, incl. kind/text/speaker and optional scene_break_before...], "roster": [names] , "pov"?: string|null, "density": "off"|"low"|"normal"|"high", "use_llm"?: bool (default true), "llm_model"?: string, "chapter_key"?: string}` -> `{"plan_id": string, "cached": bool, "density": ..., "cues": [{"segment_index": int, "character_id": string, "character": string, "kind": string, "anchor_char": int, "confidence": float, "reason": string, "clip_ids": [kept quirk ids of that character+kind]}]}`. `density: "off"` returns an empty `cues` without touching the cache. Never 5xx because of planner/Ollama problems; return an empty plan with `"warning": string` instead. The roster characters are resolved to DB characters by name (reuse whatever lookup `main.py` already uses for characters/roster by name).

## Implementation notes
- **Clip generation (D2):** `CloneEngine.synthesize_short(character_id, clone_ref, text, seed)` uses `fix_duration` = ref duration + clamp(0.35 + 0.09*len(text), 0.5, 1.6) seconds and a seed; see how `f5_engine.py` reads the ref file (line 1 wav path, line 2 ref text). Use the engine lock so it queues behind chapter renders. Post-process in `quirk_audio.py` (pure numpy): trim silence below -40 dBFS, cap at `QUIRK_MAX_S=1.6` with a 40 ms fade-out and 10 ms fade-in, peak-normalise to -3 dBFS, discard under `QUIRK_MIN_S=0.12` or below an RMS floor (put the floor in config). Store as 24 kHz mono wav under `storage/quirks/<character_id>/<id>.wav`. Each take uses a different preset text (cycle) and different seed.
- **Planner:** `quirk_plan.py` per `design.md` D3. Stage A presence (speaker, named/aliased via `_roster_match` or equivalent, `PRESENCE_WINDOW=6`, POV always present, `scene_break_before` or heading resets). Stage B deterministic lexicon (giggled, chuckled, laughed, smirked, sighed, hummed, scoffed, gasped, snorted, hmphed, yawned, tsked, grinned ...) mapped to kinds, anchored at the cue word's character offset, high confidence; plus implied beats (short alternating banter, quip ending a dialogue run, ellipsis/silence pause, surprise-reveal sentence) with lower confidence and a reason string. Stage C optional Ollama selection, strict schema, one retry with the error appended, then fall back. Stage D hard limits applied last: present character with kept clip of that kind, never in that character's own speaking segment, `QUIRK_MIN_GAP_SEGMENTS=4`, `QUIRK_CHAR_COOLDOWN=12`, same-kind spacing ~30 s of estimated narration (estimate with chars/15 per second), density scaling (off=empty, low x2 gaps and small cap, normal, high x0.6 gaps), per-chapter cap; conflicts keep the higher confidence; sorted, deduplicated. Expose `PLANNER_VERSION` constant. Constants live in `config.py`.
- **Cache:** `quirk_plan` table keyed by hash of (chapter text from segments, kept-quirk set hash over (id,status) of all kept clips for the roster, density, use_llm, `PLANNER_VERSION`). Keep/reject changes the set hash, so the next request recomputes.
- Seeded determinism: the plan response is stable for the same inputs; the clip pick is done client-side from `clip_ids`.
- Migrations must be safe on the existing real DB: only CREATE TABLE IF NOT EXISTS / guarded ALTER; do not wipe or rewrite anything.

## Acceptance checks
- [ ] From `experiments/voice-lab/tts-service`: `PYTHONIOENCODING=utf-8 .venv/Scripts/python.exe -m pytest -q` passes, including all pre-existing tests (report the totals, before and after).
- [ ] New tests cover each spec scenario in `specs/quirk-sounds/spec.md` that the backend owns: generate candidates (engine mocked, <= QUIRK_TAKES, each <= QUIRK_MAX_S); keep/reject transitions and no file deletion on reject; unsupported character -> 409 typed error and zero rows; over-long capped with fade; tiny/silent discarded and reported; implied cue; explicit cue word anchored at the word; absent character; scene-break reset; model proposes too many cues; cue on speaker's own line; invalid model output twice -> fallback; no Ollama -> deterministic; density off -> empty; cache hit then invalidation after keep/reject. Ollama is mocked and no test reads ambient env vars.
- [ ] `capability` check test: `supports_quirks` is read from the engine; grep shows no new `voice_kind ==` comparison in the new modules.
- [ ] Endpoint tests use FastAPI TestClient with a temp DB and the engine mocked; the real `storage/` and `voicelab.db` are untouched (report `git status` of `storage/` is not needed; just state the temp-path approach).
- [ ] `openspec validate voice-lab-quirk-sounds` still passes (run from `experiments/voice-lab`).

## Self-check before handing back (Builder)
Run the pytest suite and paste the real summary line and exit code. Recount the tests you added. Check every path you cite exists. Write files as UTF-8 and scan for stray `?` from encoding loss. Do not run `npm` builds; the web builder and Manager own those.

## Return format
Done note: `handoffs/2026-11-29-done-voice-lab-quirks-backend.md` (template `~/.agents/templates/done-note.md`): what was done, files changed, check output, what failed or was skipped, open questions. List any deviation from the API contract explicitly, because the web side depends on it.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions. A needed new Python dependency is an owner decision.

## Gate
None. A different model (Sol) reviews after both builders finish.
