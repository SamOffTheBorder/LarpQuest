# Done note: voice-lab quirks review

**By:** Codex (GPT-6, Reviewer lane; independent of the Terra builders)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-reviewer-voice-lab-quirks.md`

## Result

Done: independent review completed, with six fix-now findings; recommend returning the change to the Manager for fixes before promotion.

## What was done

What this change does: it adds an auditioned library of short cloned character sounds, a cached chapter cue planner, and a separate background playback layer. The Roster manages clips and the Chapter Player exposes volume, density, and plan controls.

- Read the proposal, design, spec, tasks, both builder briefs and done notes, and the scoped source/tests, following connected registry, database, model-client, and playback paths.
- Reviewed for the current local, single-owner experiment. The executor finding below can occur with one owner changing settings; it does not assume production traffic.
- Ran the permitted focused Python tests, Node scheduler tests, web typecheck, and small in-memory probes with network/database calls mocked as needed.
- Wrote only this done note. No source fixes, git operations, live DB migrations, model runs, or promotion. Task 5.5 is completed by this report; the Manager should update its checkbox. The handoff's explicit only-this-note scope overrides claim-table and done-note-log writes.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Focused Python suite, from `tts-service` | fail: fixture setup blocked | `PYTHONIOENCODING=utf-8`, `PYTHONDONTWRITEBYTECODE=1`, `.venv/Scripts/python.exe -m pytest -q -p no:cacheprovider test_quirks.py test_quirk_audio.py test_chapter_parse.py`; exit 1: `23 passed, 5 warnings, 7 errors in 1.64s`. All seven errors are temp-path fixture failures: `PermissionError: [WinError 5] Access is denied: 'C:\\Users\\blaze\\AppData\\Local\\Temp\\pytest-of-blaze'`. |
| Node scheduler tests, from `web` | pass | `node --test --test-isolation=none src/quirkPlayer.test.ts`; exit 0: `tests 5`, `pass 5`, `fail 0`. |
| Web typecheck, from `web` | pass | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json`; exit 0, no output. No npm build. |
| Cap/RMS in-memory probe | fail: confirmed defect | 48,000 samples at 24 kHz, zeros except sample 0 = 0.02 and samples 40,000 onward = 0.5. `process_quirk` returned `reason= None samples= 38400 peak= 0.0 RMS= 0.0`. |
| First-playing-event guard, extracted from source and evaluated with fake element/session | fail: confirmed rejected start | `currentTime=0` produced `scheduled=1`; `currentTime=0.001` produced `scheduled=0`. No browser or real audio was used. |
| Public planner malformed-input probe | fail at module boundary; endpoint protected | Direct call with `{'kind':'narration','text':None}` raised `TypeError: object of type 'NoneType' has no len()`. Calling `chapter_quirk_plan` with DB helpers mocked returned `{'plan_id': 'unavailable', 'cached': False, 'density': 'normal', 'cues': [], 'warning': 'Quirk planning failed: TypeError'}`, with `cache_writes=0`. |
| Model unavailable via exception | pass | Mocked `ollama_available` raising `OSError('offline')`; deterministic result was one Yuma giggle at anchor 5, confidence 0.95, clip pool `['q']`. |
| Model request transport | issue confirmed by intercepted request | Mocked `urllib.request.urlopen` and inspected `_ollama` JSON. The quirk prompt is sent with the attribution-only `_SYSTEM`, whose required example uses `i`/`speaker`, not quirk cue fields. No HTTP request reached a service. |
| API, dispatch, migrations, cache, and lifecycle | mixed | Detailed verdicts below; source inspection, not live integration. |

## Review

**Reviewer:** Codex Reviewer, reviewing the Terra builders' implementation, not its own source.

Paths in the findings and verdicts are relative to `experiments/voice-lab/`.

| ID / severity | File:line | Issue and concrete failure scenario | Smallest corrective direction | Disposition |
|---|---|---|---|---|
| F1 / P1 | `web/src/screens/ChapterPlayer.tsx:1949` | The first `playing` handler refuses to schedule if `el.currentTime > 0`. A legitimate first event observed at 0.001 seconds is rejected, and the listener uses `once: true`, so that segment never gets an overlay. The source-extracted probe confirms this exact branch. Session/run checks already guard obsolete audio; an exact-zero media-clock assumption drops valid starts. | Remove the exact-zero guard; start once for the live session and account for media time already elapsed. Add a wiring test with a positive initial `currentTime`. | fix-now |
| F2 / P2 | `tts-service/quirk_audio.py:19` (cap/fades at 21-25) | RMS is accepted before the hard cap and fades. Loud audio beyond 1.6 s can satisfy the floor, then be discarded by the cap; a sole leading active sample is erased by fade-in. The probe above returns an entirely silent clip as accepted, so generation stores an unusable candidate instead of reporting `too_quiet`. | Check the final capped/faded signal before normalization/storage, including zero peak; retain the raw-level floor check so normalization cannot rescue silent/near-silent output. Add the sparse-leading-sample/loud-tail regression. | fix-now |
| F3 / P2 | `tts-service/quirk_plan.py:110`; `tts-service/llm_attribute.py:53` (system prompt at 65) | The reused `_ollama` helper always injects the dialogue-attribution system instruction and its `[{"i": ..., "speaker": ...}]` output schema. A model following that instruction returns attribution objects; strict `ModelCue` validation rejects both attempts and discards the intended model selection. The intercepted HTTP payload confirms the conflicting instructions. Deterministic fallback protects narration but does not implement a working optional selector. | Allow this helper to receive the appropriate system instruction, preserving attribution's default, and use a quirk-specific instruction here. Test the actual transport payload, not only a stub of `_ollama`. | fix-now |
| F4 / P2 | `tts-service/main.py:2312`; shared executor at `main.py:58`, `main.py:837`; `web/src/screens/ChapterPlayer.tsx:755` | Planning uses the same four-worker executor as synthesis/alignment. Changing density/chapter repeatedly starts new planners; effect cleanup only ignores old responses and does not cancel their backend work. Four slow model requests can occupy all workers, leaving narration renders queued behind optional planning (each model stage may try two 60-second calls). Thus the frontend's non-awaited fetch does not guarantee narration independence. | Keep planning/model waits off the synthesis executor, with bounded planner concurrency. Verify a slow planner cannot prevent a narration job starting, including superseded plan requests. | fix-now |
| F5 / P2 | `web/src/quirkPlayer.ts:26`, `web/src/quirkPlayer.ts:32`; wiring at `web/src/screens/ChapterPlayer.tsx:1948` | Scheduling and the 300 ms check use elapsed wall time, not the narration clock. If narration stalls after its first `playing` event, a pending cue still fires during the stall. Likewise, the tail check runs before creating/loading the quirk audio: a clip requested with 400 ms left can start after a slow load when only 100 ms remains, or after the segment. No waiting/playing clock synchronization or post-load start check is provided. | Schedule against current narration position, hold on buffering, and verify remaining narration time when a loaded clip can actually start. Add delayed-load and stalled-narration cases using the browser adapter/session wiring. | fix-now |
| F6 / P2 | `tts-service/quirk_plan.py:30`, `tts-service/quirk_plan.py:55`, `tts-service/quirk_plan.py:72` | The public planner is not non-raising as specified. Only the model block is caught. A dict with `text: None` passes the endpoint's `list[dict]` request shape and raises in the deterministic stage; direct callers receive `TypeError`. The endpoint catch correctly returns an empty warning plan, so this is a module-contract failure, not a demonstrated endpoint 5xx. | Validate/normalize segment inputs and protect the public planner boundary with the promised safe fallback. Keep the endpoint catch too. Test deterministic-stage failure separately from mocked model failure. | fix-now |

Verdict: fix F1-F6 before promotion. These are implementation fixes, not requests to reopen the owner's feature decisions.

### Per-question verdicts

1. **Contract match — ok.** No request/response field mismatches found. `main.py:2172-2185` accepts the client fields; `api.ts:152-181` matches `audio_url`, the nested 409 `detail`, `created`/`discarded`, `cues`, `clip_ids`, and optional `warning`. The player sends parsed segments and a string-array roster. URLs go through the existing `audioUrl` helper. `chapter_key` is accepted but unused; the cache derives content from segments, so this is not a contract mismatch. The UI does not display plan warnings, but the contract does not require that display.

2. **Stage D — ok for endpoint-produced inputs.** `quirk_plan.py:118-142` applies limits after deterministic/model selection, independent of whether model validation succeeds. Strict schema validation rejects negative indices, bad numeric types, nonfinite confidence, unknown fields, and invalid output; invalid output twice leaves deterministic candidates intact. Presence, own-speaker exclusion, kept-kind eligibility, heading/meta exclusion, and anchor bounds are checked. Candidates are considered by descending confidence, so conflicts favor the stronger cue; final output is sorted/deduplicated by the spacing rule. Normal gaps are 4/12 segments and 30 estimated seconds; low doubles them and high deliberately scales them to 3/8 segments and 18 seconds, consistent with the builder brief's high-density factor rather than an unconditional 4/12/30 interpretation. Cap uses chapter length and the density factor. `main.py:2288` returns off before DB/cache access. The endpoint only builds nonempty pools from kept rows. A standalone caller can supply an empty pool key; the module does not independently validate that precondition.

3. **Planner never raises — issue.** Model reachability/validation failures are caught, retried as applicable, and fall back. Endpoint trouble is caught and returns an empty plan plus warning; the probe verifies that path without a live DB. Direct deterministic-stage errors escape the public planner (F6). Model selection also receives the wrong system instruction (F3).

4. **Engine dispatch — ok.** New generation resolves via `registry.resolve_engine` then `engine.supports_quirks` (`main.py:2192-2201`). Base is false and clone true. No new voice-kind, genre, universe, or media comparison was found in the quirk implementation. Roster dependencies on `character.voice_kind` only trigger refetches; they do not select an engine. Existing registry comparisons are pre-existing dispatch behavior.

5. **Data safety — ok for normal application-created IDs; strict file guarantees incomplete.** New tables use `CREATE TABLE IF NOT EXISTS`; status updates retain rows/files and increment revisions transactionally. No deletion occurs on reject. All current character-creation/import paths generate internal UUIDs (`db.py:123`, `222`, `396`); generation requires the character to exist, so a raw traversal CID does not become a new output directory. Clip IDs are also generated UUIDs; audio lookup uses a bound DB query, not a caller-built path. However, `main.py:2251-2254` does not resolve/check containment and `sf.write` is not exclusive creation. Consequently, containment relies on DB-controlled UUIDs and normal filesystem layout, and a reused UUID/existing destination would be overwritten before the insert fails. No reachable traversal exploit or ordinary UUID collision was demonstrated, so these are explicit limits of the safety verification, not a claim of an exploitable vulnerability. Use exclusive creation and containment checks if the acceptance check demands unconditional guarantees. The real DB and filesystem were not migrated or modified by this review.

6. **Clip processing and lock — issue.** Duration formula, shared normal/short clone lock, -40 dBFS trim, 1.6 s cap, 10/40 ms fades, -3 dBFS peak, minimum length, 24 kHz mono storage and unique per-request seeds are present. F2 shows the floor is checked against the wrong stage of the signal. Normal and short inference both acquire the same clone instance's `_lock` (`f5_engine.py:78`, `90`). Real F5 inference/lock contention was not run.

7. **Cache — ok by inspection.** `main.py:2303-2308` hashes segments (including text/scene markers), resolved roster, POV, kept IDs grouped by character/kind, status revisions, density, `use_llm`, model, and `PLANNER_VERSION`. Status changes increment revisions (`db.py:709-711`), so keep/reject, including restoring an older kept set, changes the cache key. Repeating the same status is intentionally a no-op. Off bypasses the cache. Cache endpoint execution tests were among those blocked by temp setup; their source genuinely asserts hits and keep/reject invalidation.

8. **Player lifecycle — issue.** F1/F5 affect timing; F4 weakens narration independence. Positives: the fetch effect is not awaited by the narration loop; missing/failed plans mean no overlay; off/toggle-off makes no request. Active/pending pause and resume, stop/seek/segment cleanup, unmount disposal, live volume multiplication, deterministic pool selection, and caught/log-once playback errors are present. Effect cleanup ignores responses from old chapters/settings through a `current` flag. There is no run-ID check on the plan fetch, so a response started before stop/restart can still load for the same chapter; since that content is unchanged and loading alone does not start playback, no separate wrong-chapter playback failure was established. Alignment uses word starts, otherwise proportional timing. Scheduler timers are cleared on disposal. Audio/GainNode routing was read, but browser resource retention and audible mixing were not measured.

9. **Roster UI — ok by inspection.** Backend `supported` and `reason` control the disabled Generate button; audition creates a separate plain Audio element at volume 1. Discarded takes are reported. Kept clips are grouped by kind, and rejected clips are hidden behind a toggle (`Roster.tsx:298-341`). No rendered UI or audible audition was tested.

10. **Tests — issue: useful assertions, incomplete scenario coverage.** The existing tests exercise actual behavior, not just construction/smoke checks. However, module-only fake audio/timer tests cannot establish the Chapter Player wiring and transport guarantees; the six findings are not covered. See the scenario and hard-limit gaps below.

### Spec scenarios without a real end-to-end assertion

- **Plan missing at play time:** no Chapter Player/session test proves narration starts while planning is pending or fails. A source-path argument in the builder note is not an execution test. Shared executor contention is also untested.
- **Quirk plays under narration:** tests assert scheduler callback timing, but do not run the actual `playing` handler, simultaneous narration, WebAudio routing, or the narration-volume adapter. This misses F1 and buffering/delayed-load behavior.
- **Toggle off:** no test asserts zero plan requests and zero playback when the UI toggle or density is off. The backend off test asserts the response but does not spy on cache calls.
- **Audition:** no Roster test asserts full-level playback independent of saved player volume.
- **Unavailable character:** backend unsupported generation is tested; the UI's disabled control and rendered reason are not.
- **Pause and resume / Stop or skip / Volume change:** scheduler behavior has real assertions, including an active clip, but no test exercises actual Chapter Player wiring, host pause, run replacement, unmount, seek, or GainNode level changes.
- **Clip fails to load:** rejected `play()` is tested and logged once; actual `onerror` loading failure and failure in the browser audio factory are not invoked by tests.
- **Model proposes too many cues:** there is a real high-confidence-conflict assertion, but it conflates overall gap, character cooldown, and same-kind spacing. Its single character/kind and short estimated duration would pass with some individual rules removed. There are no independent assertions for each rule, multi-character overall gap, the chapter cap, high density, valid-but-out-of-bounds model cues, or model-proposed unkept kinds. The low-vs-normal test only checks `len(low) <= len(normal)` and can pass when both lengths are equal.
- **Model output invalid:** the test uses the string `bad`, not two syntactically valid JSON arrays with schema-invalid objects. It proves extraction failure/retry/fallback, but does not exercise the strict schema or the actual model system prompt.
- **Short generation scenarios:** synthetic cap/fade/peak and tiny/silent discard are tested, but the final-silence regression (F2) and RMS rejection of an active but sparse waveform are absent. The existing trim test caps away the tail and does not independently assert the exact uncapped trimmed duration.
- **Quirk set changes:** ordinary keep/reject invalidation is asserted in test source; no assertion restores a formerly cached kept set to prove revision-based invalidation, or changes planner version/content/use_llm individually.

The explicit cue/anchor, absent character, scene-break reset, own-speaker exclusion, implied cue, deterministic replay, capability flags, and normal mocked-unavailable-model scenarios have meaningful assertions. Backend generation/status/audio scenarios also have meaningful assertions, although this review could not execute their temp fixtures.

## Failed or skipped

- Focused pytest did not pass: seven setup errors from the sandbox temp-directory denial, as quoted above. Per the handoff, did not work around permissions or rerun against a real DB. The other 23 tests passed.
- No npm builds, Docker, F5, Ollama, paid APIs, live storage writes, or browser/owner playback checks. Full pytest and OpenSpec validation were not rerun. The Manager-reported 225 passes/two pre-existing failures and successful build are contextual reports, not independent results from this review.
- No claim/history/task-file edits: only the done note was authorized. No Graphify graph existed; building one would violate the write scope. One preliminary read command failed because PowerShell does not support the brace-expansion syntax used; it was corrected, and the required files were subsequently read. An exploratory recursive file search reported `.pytest_cache: Access is denied`; targeted source reads succeeded. One exploratory search named nonexistent `engines/variant_engine.py`; no conclusion depends on that path.
- No guarantee of browser audio quality, physical resource cleanup, live migration compatibility, or real-model cue quality is claimed from these checks.

## Questions for the owner

- None. Findings can return to the Manager for scoped builder fixes; existing owner decisions remain sufficient.

## Next

Manager: hand F1-F6 to the builders with targeted regression checks, preserve the ignored experiment tree, then obtain a different-author review of the fixes. Include explicit exclusive-file/containment guarantees if that safety requirement is literal. Rerun blocked endpoint tests in the normal test environment and complete the browser/owner playback walkthrough before promotion. This report grants no gate or promotion approval.
