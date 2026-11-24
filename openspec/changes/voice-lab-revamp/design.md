## Context

Voice Lab is two programs:

1. StoryForge's Voice Lab page (`apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`). It checks the sidecar's health, posts a roster snapshot from the browser to `localhost:8000` (`apps/web/src/lib/voice-lab-render.ts:52-84`), and iframes the Vite UI on :5173 (`workspace.tsx:109`).
2. The local Voice Lab program in `experiments/voice-lab/`: a FastAPI sidecar and a React UI with eight tabs (`experiments/voice-lab/web/src/App.tsx:17-25`, `:132-153`).

All of its language-model work goes to a local Ollama server. The default model is `llama3.1:8b`, set by `VOICELAB_LLM_MODEL` (`tts-service/llm_attribute.py:20`, `:25`). The Ollama call sites are:

- `pick_voices` (`llm_attribute.py:368`);
- `describe_characters` (`:414`);
- `attribute` (`:187`);
- `consensus` (`:297`);
- `variant_presets` (`:463`);
- `blend` (`:508`);
- image prompts (`tts-service/image_prompt.py:7`, `:23`, `:473-540`);
- image selection (`tts-service/image_select.py:169-222`).

None of these calls goes through StoryForge's gateway, so none of them declares a role, reads `stories.model_config` or writes `usage_log`. Rules 6 and 8 apply only to calls made through StoryForge; the sidecar's Ollama calls are outside StoryForge today.

The roster-empty fix (`handoffs/2026-11-23-builder-voice-lab-roster-empty-fix.md`) is already applied. `run()` syncs and then posts a refresh (`workspace.tsx:23-43`). The ready handler refreshes once per iframe load (`workspace.tsx:51-61`), and the frame state is no longer reset (`workspace.tsx:26`). This design keeps that mechanism.

## Goals / Non-Goals

**Goals**
- A first-time user can go from "a character exists" to "a chapter plays aloud" by following one visible next-step button per screen.
- Characters can be picked for the voiced cast and removed from it.
- Voice casting works without Ollama, through the story's own model route, under rules 6 and 8.
- One source of truth for the casting model, editable in two places.

**Non-Goals**
- Rewriting the TTS engines, the chapter player or the audio pipeline.
- Hosting Voice Lab. It stays a local program.
- Moving line attribution or image prompts off Ollama (decision D9).
- A durable job queue for renders. Jobs stay in the sidecar's memory (`tts-service/main.py:80-86`); durable orchestration is Phase 3.

## Decisions

### D1. Voiced cast is a StoryForge table, chosen from story characters
A new table `voice_cast(story_id, entity_id, added_by, added_at)` is created with RLS in the same migration, gated through `story_members` (rule 5). Owner and gm members write; story members read.

- The snapshot route filters to cast members instead of all characters (it currently selects all of them at `apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts:24`).
- Additions and removals write `entity_history` rows (rule 3) with compensating rows on removal, not deletes of history.
- First-run convenience: when the cast is empty, the Cast view offers "Add player characters", which preselects entities controlled by a member. The user still confirms.
- Alternative: keep auto-sync and add a "hide" flag in the sidecar. Rejected. It keeps the source of truth in the local program and stays invisible to StoryForge.

The entity type used is whatever the universe schema calls a voiced entity type. Today that is `character` in the snapshot route. No genre or universe conditional is added: the type list comes from data, not branches.

### D2. Four tabs
| New tab | Contains (from today) | Primary next step |
|---|---|---|
| Cast | Roster (read from StoryForge's cast) | "Give <name> a voice" for the first unvoiced member |
| Voice | Assign preset, Record sample, Variants (sections, one character at a time, character picker at top) | "Next unvoiced character" or "Go to Chapter" |
| Chapter | Chapter player, Line player (test a line), History | "Render this chapter" or "Play" |
| Settings | Settings, plus a read-only casting-route line linking to StoryForge settings | n/a |

The character picker sits inside Voice. This removes the "Select a character on the Roster tab first" dead ends (`screens/AssignPreset.tsx:28-29`, `screens/RecordSample.tsx:180-184`, `screens/VariantAudition.tsx:23-24`). The ChapterPlayer stays mounted while hidden, as now (`App.tsx:194-198`).

### D3. `voice_caster` role through the gateway
- `voice_caster` is added to `MODEL_ROLES` and `CONFIGURABLE_TEXT_ROLES` (`apps/web/src/lib/ai/roles.ts:14-30`, `:100-112`), in the bookkeeper tier (`roles.ts:34-40`).
- It resolves through `resolveModelChoice` (role, then tier, then legacy default; `roles.ts:443-452`). Every route is allowed: OpenRouter, `claude-code/`, `ollama/`.
- A new server route `POST /api/stories/[storyId]/voice-lab/cast-voices`:
  1. requires owner or gm;
  2. loads the cast and each character's description (the same 2000-character truncation as the snapshot, `snapshot/route.ts:7-15`);
  3. asks the sidecar for the list of available voices (`GET /voices` or equivalent);
  4. calls the gateway with role `voice_caster` and a Zod-validated output schema mapping entity id to voice id (rule 7: one retry with the error appended, then a typed error);
  5. writes `usage_log` through the existing recorder (rule 8; `apps/web/src/lib/ai/usage.ts`);
  6. returns the mapping to the browser, which posts it to the sidecar's assign endpoint.
- Budget: `checkBudget` (`apps/web/src/lib/ai/budget.ts:43`) runs before the call. The default caps are $25 per story and $50 per user (`budget.ts:11-12`).
- The OpenRouter key never leaves the server. It is resolved from the encrypted `api_keys` table by the existing order (gm key, owner key, platform env; `apps/web/src/lib/ai/api-key.ts:7-25`). The browser receives only the casting result.
- Alternative: give the sidecar the key and an OpenRouter client. Rejected. It puts a paid key in a second program, bypasses usage_log and caps, and duplicates routing.
- Alternative: have the sidecar call StoryForge server-to-server. Deferred. It needs a sidecar credential for StoryForge; the browser relay above needs none.

### D4. One setting, two places
- The casting model is `model_config.roles.voice_caster`, the same storage as every role override.
- The Settings page renders it inside the existing ModelSettings (`apps/web/src/app/stories/[storyId]/model-settings.tsx:207`).
- The Voice Lab page renders the same `RoleModelPicker` (`apps/web/src/app/stories/[storyId]/role-model-picker.tsx`) bound to the same server action (`settings-actions.ts`).
- The sidecar's own Settings shows a read-only line ("Casting uses: <route>") with a link back to StoryForge.
- A sidecar-only option, "Use local Ollama directly", is kept for standalone (non-embedded) use. When embedded, StoryForge's route wins.

### D5. Per-story render mode
The render mode moves from localStorage (`apps/web/src/lib/voice-lab-render.ts:1-14`) to a story setting (`stories.voice_lab_settings` jsonb, or a `play_rules` field). It is edited in Settings and on the Voice Lab page.

The chapter's render button (`apps/web/src/app/stories/[storyId]/page.tsx:300`) and auto-render (`turn-panel.tsx:173`) read the story value. When the cast has at least one voiced character, the default is `manual`.

### D6. Truthful status strip
The Voice Lab page header shows four steps with states:

1. Program running (sidecar health);
2. Cast chosen (N characters);
3. Voices given (M of N);
4. Chapter rendered (latest job).

Each unmet step has one button: start instructions, "Choose cast", "Give voices" or "Render latest chapter". The sidecar's "LLM" badge (`App.tsx:112-124`) is replaced by the casting route's name, fed by StoryForge in embedded mode. The emoji and mojibake are removed (`App.tsx:122`; `screens/ChapterPlayer.tsx:2358`).

### D7. What moves and what stays
- **StoryForge pages:** cast selection, casting model, render mode, render start and status on chapters, the status strip.
- **Sidecar program:** engines, presets, recording and cloning, variants, rendering, playback, history.

The owner's integration preference is decision D1 in the done note. Recommendation: this split. Moving audio tooling into StoryForge would mean reimplementing about 3000 lines of ChapterPlayer (`screens/ChapterPlayer.tsx`) and the engine controls, for no user-visible gain.

## Risks / Trade-offs

- **Cost:** a cast of 36 characters (the size seen in the roster-empty handoff) is one structured call with a long prompt. On a paid OpenRouter model this costs real money; caps apply, and decision D7 covers per-use confirmation.
- **Two programs remain.** The user must still start the sidecar. The status strip makes this explicit but does not remove it.
- **Browser relay:** the casting result passes through the browser to the sidecar. It is not secret (voice ids), so this is acceptable.
- **Phase check:** nothing here needs Phase 3 orchestration or Phase 4 embeddings. The cast table is a new table, but it is not one of the deferred ones named in CLAUDE.md.
