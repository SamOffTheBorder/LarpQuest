## Why

The owner asked how Voice Lab works inside StoryForge, why characters cannot be picked there, and for a more intuitive section. A later addendum asks that Voice Lab use OpenRouter models (or the story's own route) so Ollama does not have to be opened, with the setting shown in both Voice Lab and general settings, and asks for Voice Lab to be more integrated with StoryForge.

Current behaviour (all read 2026-11-23):

- The StoryForge Voice Lab page is a status header plus an iframe of a separate local program (`apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:7-8`, `:109`). It needs two local servers, the sidecar on :8000 and the web UI on :5173. If they are down, the page tells the user to start `storyforge-voice-lab.bat` (`workspace.tsx:106`).
- The roster is not chosen. Every non-archived entity of type `character` is copied in (`apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts:24`). The sidecar accepts at most 100 (`experiments/voice-lab/tts-service/main.py:293-309`). Inside the embed, the Add box is hidden (`experiments/voice-lab/web/src/screens/Roster.tsx:459-467`), delete is disabled (`Roster.tsx:432`) and names are read-only (`Roster.tsx:448`). So a user cannot pick or add characters from inside the tab.
- There are eight inner tabs (`experiments/voice-lab/web/src/App.tsx:132-153`). Three of them start with "Select a character on the Roster tab first" (`screens/AssignPreset.tsx:28-29`, `screens/RecordSample.tsx:180-184`, `screens/VariantAudition.tsx:23-24`).
- The chapter render button is hidden by default. The render mode lives in browser localStorage and defaults to `off` (`apps/web/src/lib/voice-lab-render.ts:5-9`). The button renders only in `manual` mode (`apps/web/src/app/stories/[storyId]/voice-lab-render-controls.tsx:31`).
- The "LLM" badge reports only a local Ollama server (`App.tsx:42-53`, `:112-124`; `tts-service/main.py:1341-1363`; `tts-service/llm_attribute.py:1-11`, `:20`, `:25`). The Ollama model is used for Auto voice casting, auto-describe, auto-add, variant presets, voice blends, line attribution and recheck, and scene-image prompts and selection. Without Ollama, Auto voice silently falls back to a deterministic pick (`Roster.tsx:328`, `main.py:544-571`), and auto-describe returns 503 (`main.py:574`).

## What Changes

- **Voiced cast, chosen in StoryForge.** A per-story list of which characters get a voice replaces "sync every character". It is a checklist on a new StoryForge Cast view, with the story's character entities as the source. Only the chosen cast is synced to the sidecar. It builds on the roster-empty fix already applied in `workspace.tsx:23-61`.
- **One flow, three steps, fewer tabs.** The embedded Voice Lab collapses from eight tabs to four: Cast, Voice, Chapter and Settings. Variants and Record sample become sections of Voice. Line player and History become sections of Chapter. Every screen shows one primary next-step action and a truthful status.
- **Voice casting through StoryForge's model route.** A new declared text role `voice_caster` (bookkeeper tier) resolves its model from `stories.model_config`, like every other role. It runs server-side through the existing gateway, so it can use OpenRouter, the Claude subscription bridge or Ollama. Each call writes a `usage_log` row and passes the spend check. The sidecar receives only the result. The OpenRouter key stays in the encrypted `api_keys` table and is read only on the server.
- **One setting, two places.** The voice-casting model is a `model_config` entry. It is edited from the same picker component in the story Settings page and in the Voice Lab page. A sidecar-only "Local Ollama" option stays available for offline use.
- **Render mode becomes a per-story setting** (`off`/`manual`/`auto`) stored with the story instead of in browser localStorage. The default becomes `manual` once the cast has at least one voiced character.
- **Truthful status.** The badge names the route actually used: "Casting: OpenRouter <model>", "Claude subscription", "Local Ollama" or "Not set". It never shows a red "LLM" for a route the story does not use.
- **What stays in the sidecar program:** TTS engines, voice presets, sample recording and cloning, variant audition, audio rendering and playback, and the chapter player.
- **What moves into StoryForge pages:** choosing the cast, the voice-casting model setting, the render mode, render start and status on chapters, and the "next step" guidance.
- Not in this change: moving the remaining Ollama uses (line attribution, scene-image prompt and select) to StoryForge's route. That is owner decision D9 and a possible follow-up. Embeddings stay Phase 4. A durable render job queue stays Phase 3 orchestration.

## Capabilities

### New Capabilities
- `voice-lab-revamp`: voiced cast selection, the reduced tab flow, the `voice_caster` role and its single setting, per-story render mode, and truthful status.

### Modified Capabilities
<!-- none archived in openspec/specs for Voice Lab yet; earlier changes integrate-voice-lab-into-storyforge, voice-lab-chapter-rendering and move-voice-lab-render-control stay as written -->

## Impact

- StoryForge: `roles.ts` (new role), model settings and role picker, the Voice Lab page, the snapshot route, the render controls, `voice-lab-render.ts`, a new casting API route, and a migration for a cast table (with RLS gated through `story_members`, rule 5) plus a per-story render mode column or a `model_config`-adjacent settings field.
- Sidecar (`experiments/voice-lab/`): App.tsx tab layout, Roster/Assign screens, and an endpoint that accepts a casting result instead of calling Ollama when StoryForge supplies one.
- **Cost:** voice casting on an OpenRouter model is a paid call. It is covered by the existing story and user caps (`apps/web/src/lib/ai/budget.ts:11-12`, `:43`). The owner decides whether casting needs per-use confirmation (decision D7). Claude-bridge and Ollama calls record zero cost.
- New npm dependency: none planned.
