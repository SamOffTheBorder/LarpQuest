# Done: UI redesign and Voice Lab revamp plan (with OpenRouter addendum)

- **Handoff:** `handoffs/2026-11-23-reviewer-ui-redesign-voice-lab-revamp-plan.md`, including its Addendum.
- **Author:** Claude Opus, Manager subagent, standing in for Codex B (out of usage until 2026-11-28 1:09 PM).
- **Type:** plan only. No application code, migrations, `package.json` or `.env*` were touched. No builds, database or paid calls were run.
- **Status:** awaiting the owner's REVIEW GATE.

## Paths produced

All three changes pass `openspec validate`.

- `openspec/changes/voice-lab-revamp/`: `.openspec.yaml`, `proposal.md`, `design.md`, `specs/voice-lab-revamp/spec.md`, `tasks.md`.
- `openspec/changes/ui-redesign/`: `.openspec.yaml`, `proposal.md`, `design.md`, `specs/ui-redesign/spec.md`, `tasks.md`.
- `openspec/changes/codex-image-route/`: `.openspec.yaml`, `proposal.md`, `design.md`, `specs/codex-image-route/spec.md`, `tasks.md`. Verdict: feasible only as a local, best-effort option with a fallback, not as a dependable sole default.
- This done note.

## How Voice Lab works today (one page)

**What it is.** The StoryForge "Voice Lab" page is not built into StoryForge. It is a status header plus an iframe of a separate local program (`apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:7-8`, `:109`). That program has two parts, and both must be running:
- a Python sidecar on :8000, the TTS service (`experiments/voice-lab/tts-service/main.py`);
- a Vite web UI on :5173 (`experiments/voice-lab/web/`).

If either is down, the page tells you to start `storyforge-voice-lab.bat` (`workspace.tsx:106`).

**The eight inner tabs** (`experiments/voice-lab/web/src/App.tsx:17-25`, `:132-153`) are:
1. Roster
2. Assign preset
3. Record sample
4. Variants
5. Line player
6. Chapter
7. History
8. Settings

Assign preset, Record sample and Variants all start with "Select a character on the Roster tab first" (`screens/AssignPreset.tsx:28-29`, `screens/RecordSample.tsx:180-184`, `screens/VariantAudition.tsx:23-24`).

**From character to playback:**
1. When the page opens, StoryForge copies the story's characters into the sidecar. Every non-archived entity of type `character` is sent (`apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts:24`), and the sidecar keeps at most 100 (`tts-service/main.py:293-309`).
2. The iframe announces it is ready, and StoryForge tells it to refresh its roster. This is the roster-empty fix (`workspace.tsx:23-61`; `App.tsx:71-84`).
3. In Roster or Assign preset, you give each character a voice, either by hand or with "Auto voice". Auto voice asks a local Ollama model and silently falls back to a fixed pick when Ollama is off (`Roster.tsx:328`; `main.py:544-571`).
4. Optional steps: record a sample to clone a voice, or audition variants.
5. To voice a chapter, StoryForge sends the chapter to the sidecar (`apps/web/src/lib/voice-lab-render.ts:52-111`). The sidecar attributes lines to speakers (with Ollama again), renders the audio, and plays it in the Chapter tab.
   - The "Render voices" button appears only when the render mode is `manual` (`apps/web/src/app/stories/[storyId]/voice-lab-render-controls.tsx:31`).
   - The mode is stored in your browser and defaults to `off` (`voice-lab-render.ts:5-9`). This is why the button seems to be missing.

**What the "LLM" badge means.** It reports only whether a local Ollama server answers (`App.tsx:42-53`, `:112-124`; `main.py:1341-1363`; `tts-service/llm_attribute.py:1-11`, `:20`, `:25`). It has nothing to do with StoryForge's model settings or OpenRouter. The Ollama model (`llama3.1:8b`) is used for:
- Auto voice casting;
- auto-describe and auto-add;
- variant presets and voice blends;
- line attribution and recheck;
- scene-image prompts and image selection.

Without Ollama, auto-describe returns 503 (`main.py:574`) and the badge is red.

**Why you cannot pick characters there.** It is by design in embedded mode:
- the Add box is hidden (`Roster.tsx:459-467`);
- delete is disabled (`Roster.tsx:432`);
- names are read-only (`Roster.tsx:448`).

The roster is meant to mirror StoryForge, but the mirror is "every character", with no way to choose a voiced cast (`snapshot/route.ts:24`).

**Where it gets stuck:**
- two local servers to start;
- a roster you cannot curate;
- eight tabs, three of which dead-end until you select a character;
- a render button hidden by a browser-only default;
- a red LLM badge whenever Ollama is closed, even though StoryForge already has working OpenRouter and Claude routes.

## What the proposals do (short)

- **voice-lab-revamp:**
  - a voiced-cast checklist chosen in StoryForge, so only chosen characters sync;
  - four tabs instead of eight (Cast, Voice, Chapter, Settings), each with one next-step action.
  - **Addendum:** a new declared role `voice_caster` (bookkeeper tier). It is resolved from `stories.model_config` like every other role (rule 6) and runs server-side through the existing gateway with a Zod-parsed result (rule 7) and a `usage_log` row on every call (rule 8). It can use OpenRouter, the Claude subscription bridge or Ollama, so Ollama no longer has to be open.
  - One setting (`model_config.roles.voice_caster`), edited by the same picker in story Settings and on the Voice Lab page, is the single source of truth.
  - The OpenRouter key stays in the encrypted `api_keys` table and is read only on the server (`apps/web/src/lib/ai/api-key.ts:7-25`). It is never sent to the browser or the sidecar; the sidecar receives only the casting result.
  - A per-story render mode replaces the browser setting.
  - A status display shows the route actually used.
- **ui-redesign:**
  - a shared story layout with a section nav (Play, Chapters, Cast, World, Rules, and for gm members Voice and Settings) that replaces the per-page "Back to story" buttons;
  - a Play home with the turn first;
  - the header button wall split up: navigation to the nav, Search, Export and Consistency to a Tools menu, Archive and Delete to a Settings danger zone;
  - a three-state turn panel;
  - Cast search and filters;
  - grouped Settings and Rules;
  - one model picker that shows what each role resolves to and its cost kind.
  - Section visibility depends only on the member's role, never on genre, universe or media type.
- **codex-image-route:**
  - a localhost, token-protected bridge (like the Claude bridge) that drives `codex exec`, picks up the PNG Codex saves, and hands it to the existing image path;
  - a `codex/` model string allowed for the illustrator only;
  - a per-story choice with an explicit OpenRouter fallback;
  - a cost-0 usage row per attempt.
  - The proposal separates verified facts from assumptions (`proposal.md`, "Verified facts" and "Assumptions").

**Later-phase flags.** Embeddings stay in Phase 4. A durable render or casting job queue would be Phase 3 orchestration and is not included. Nothing in the three changes needs a genre, universe or media-type conditional.

## Cost and approval points

- **Voice casting on an OpenRouter model is a paid call.** It goes through the existing caps ($25 per story and $50 per user, `apps/web/src/lib/ai/budget.ts:11-12`; check at `:43`). Whether it also needs per-use confirmation is decision D7. Claude-bridge and Ollama casting record cost 0.
- **Codex images use the owner's ChatGPT subscription quota**, the same quota as the Builder and Reviewer lanes. They are logged at cost 0, so the caps do not see them. The OpenRouter fallback is paid and capped.
- **The verification steps that make real model calls** (voice-lab-revamp 2.4, codex-image-route 1.1 and 5.2) are marked as needing owner approval per run.
- **No new npm dependency.** New shadcn component files (decision D6) would wrap `@base-ui/react` 1.7.0, which is already installed.

## agy (Antigravity CLI)

**Verified:**
- The CLI is at `C:/Users/blaze/AppData/Local/agy/bin/agy`.
- `agy --help` lists `--print`, `--model`, `--mode`, `--project`, `--sandbox` and `--remote-agent`, and the subcommands `models` and `agents`.
- There is no `login` subcommand.
- The dispatch log shows Antigravity jobs on 2026-11-23 around 01:28 that ended in ERROR after about 24-33 s. The cause is not in the log lines I read.

**Assumed:**
- Signing in is done by running `agy` interactively once in a terminal, or by signing in through the Antigravity desktop app. This would also explain the quick ERROR exits.

**What it could do here:** agy runs Gemini and Gravity (Claude or GPT-OSS models on the Antigravity quota) as Builder or Reviewer lanes. Good fits are:
- ui-redesign steps 1-5, each a small PR;
- the Voice Lab sidecar tab collapse (voice-lab-revamp 4.1);
- docs updates;
- second-opinion reviews of Claude or Codex work.

**Limits:**
- no gates or design decisions;
- every Write job is reviewed by a different agent;
- at most 2 jobs per agent.

Studio and Blender limits do not matter for this project.

It cannot generate images for StoryForge; that is the Codex or OpenRouter question.

## Owner decisions

Answer by number; the tasks files refer to these numbers.

1. **D1: How integrated Voice Lab should be.**
   - Recommendation: B.
   - (A) Keep it as an embedded separate program and only fix the cast, the model setting and the status.
   - (B) Move cast, the casting model, render mode and next-step guidance into StoryForge pages, and keep TTS, voices, recording and playback in the sidecar.
   - (C) Rebuild the whole Voice Lab UI natively in StoryForge. This is much larger, and the sidecar would still be needed for audio.
2. **D2: Cast model.**
   - Recommendation: A, preselecting player characters for new stories.
   - (A) A voiced-cast checklist per story.
   - (B) Keep "sync every character" and raise the 100 limit.
3. **D3: Voice casting model.**
   - Recommendation: A, defaulting to the story's bookkeeper tier, so a story on OpenRouter casts on OpenRouter and a local story casts locally.
   - (A) A new `voice_caster` role in Model settings, resolved like every other role.
   - (B) Reuse an existing role (such as the bookkeeper) with no new setting.
   - A sidecar-only "Local Ollama" choice stays available in both cases.
4. **D4: Render mode.**
   - Recommendation: per-story, with default `manual` once the cast has a voiced character.
   - Alternatives: keep the browser setting with a new default of `manual`; or `auto` by default, which renders after each chapter.
5. **D5: Codex for images.**
   - Recommendation: B, using account B only, so account A keeps its quota for building.
   - (A) Make Codex the default illustrator for every new story.
   - (B) Offer "Codex subscription (local)" as a per-story choice and in the Local/subscription preset, with an OpenRouter fallback.
   - (C) Do not build it now and revisit after the quota reset.
   - Either way, please confirm that OpenAI's subscription terms allow an app to drive the CLI for images. Building waits on a verification run after 2026-11-28 1:09 PM.
6. **D6: New UI component files.**
   - Recommendation: approve. The redesign is noticeably clearer with them.
   - Approve shadcn tabs, dropdown-menu, tooltip, sheet and combobox. They wrap the already-installed `@base-ui/react`, so `package.json` is unchanged.
   - Or no: the plan then uses headed sections, `<details>` and plain links.
7. **D7: Spending on casting.**
   - Recommendation: A, plus a visible cost tag on the picker.
   - (A) OpenRouter casting runs under the existing caps with no extra prompt.
   - (B) Each paid casting run asks for confirmation.
8. **D8: agy login.**
   - Please run `agy` once in a terminal, or sign in to the Antigravity app, so Gemini and Gravity jobs stop failing.
   - Confirm whether agy may take ui-redesign Builder steps once the gate clears.
9. **D9: The other Ollama uses.**
   - Recommendation: B.
   - (A) Also move line attribution and scene-image prompts to StoryForge's model route in a follow-up change.
   - (B) Leave them on local Ollama for now. They are only needed when rendering, and casting is the main pain point.
10. **D10: Chapters off the home page.**
    - Recommendation: approve.
    - Approve moving earlier chapters to a Chapters page, with only the latest chapter on Play.
    - Or keep all chapter cards on the home page below the turn panel.

## Checks run

Commands run from `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`:

```
== openspec validate voice-lab-revamp
Change 'voice-lab-revamp' is valid
exit=0
== openspec validate ui-redesign
Change 'ui-redesign' is valid
exit=0
== openspec validate codex-image-route
Change 'codex-image-route' is valid
exit=0
```

I also checked the following on this PC, read-only:
- `codex --version`, `codex exec --help` and `codex features list`, run from the extension binary;
- `agy --help`;
- the dispatch-log tail.

## Skipped or uncertain

- **No Codex image call was run.** Both accounts are exhausted until 2026-11-28 1:09 PM, and a run would also be a usage call. Feasibility rests on the two 2026-11-21 smoke tests and the CLI help.
  - These are unverified: reliability, latency (about 2-3 min is from memory), size control, rate limits, the effect of `--ephemeral`, and the subscription terms.
- **The agy sign-in method is assumed**, and the cause of the 2026-11-23 Antigravity ERROR exits is unknown.
- **No `npm test`, typecheck or build was run.** This is a plan only, and no code changed.
- **Not checked:** whether the Voice Lab web app defines a typecheck script (voice-lab-revamp 5.2 says "if defined").
- **Line numbers may drift.** Citations were read on 2026-11-23 against the working tree, which has uncommitted changes (for example `workspace.tsx` after the roster-empty fix). They may shift before implementation.
- **Not re-planned:** the roster-empty fix. The plan builds on it.
- **Nothing was quoted from the campaign folders.**
