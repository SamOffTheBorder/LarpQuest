> **Update 2026-11-23: the owner replaced Codex with Antigravity (agy) Gemini for chapter images.** The bridge shape below is kept; it now drives `agy` (`apps/web/scripts/agy-image-bridge.mjs`, route prefix `agy/`, role `illustrator`) instead of `codex exec`. Verified 2026-11-23: one `agy -p ... --model gemini-3.8-flash-medium --output-format json` run from an empty directory wrote a valid 1376x768 PNG (1.77 MB) in about 93 seconds, with no `--dangerously-skip-permissions`. Bridge behaviour is covered by fake-agy tests; the end-to-end run through the app was not verified by the builder. Details: `handoffs/2026-11-23-done-agy-image-route.md`.

## Why

The owner asked to "use codex as the default model for image generation". This change establishes what that can mean on this PC and proposes the nearest workable route.

Verdict: **feasible only as a local, best-effort route with a fallback; not feasible as a dependable sole default.** There is no documented image-output interface in the Codex CLI. The working path drives `codex exec` and picks up the PNG its built-in image tool saves to disk. Both Codex accounts are out of usage until 2026-11-28 1:09 PM.

## Verified facts (checked on this PC, 2026-11-21 to 2026-11-23)

- **The CLI is installed, but not on PATH.** It lives at `C:\Users\blaze\.vscode\extensions\openai.chatgpt-26.1120.41243-win32-x64\bin\windows-x86_64\codex.exe` (`codex-cli 0.171.0-alpha.13.2`). The dispatch script locates it under the extension (`~/.agents/bin/codex-dispatch.ps1:38`).
- **`codex exec --help` has no image-output flag.**
  - `-i/--image` attaches input images only.
  - The other flags are `-m/--model`, `-s/--sandbox`, `--json` (JSONL events), `-o/--output-last-message`, `--output-schema`, `--ephemeral`, `--skip-git-repo-check`, `-C/--cd` and `--ignore-user-config`.
- **`codex features list`** shows `image_generation  stable  true`, `image_generation_animation  under development  false` and `view_image  stable  true`.
- **Two dispatched smoke tests (2026-11-21) generated images** with the built-in image tool from `codex exec` on both accounts, with no API key (`handoffs/2026-11-21-done-image-smoke-test-A.md`, `handoffs/2026-11-21-done-image-smoke-test-B.md`).
  - Files were saved under `C:/Users/blaze/.codex/generated_images/<session-id>/exec-<uuid>.png`, and the `.codex-b` equivalent.
  - The output was a 1672x941 PNG of about 3 MB.
  - The prompt was followed only approximately (extra figures, aspect roughly 16:9).
- **The JSONL event log has no image-specific event.** Event types seen were `thread.started`, `turn.*`, `item.*`, `agent_message`, `command_execution` and `file_change` (`handoffs/logs/20261121-201149-...-codexA-image-smoke-test-53c215.jsonl`). The image path has to be found by scanning `generated_images/<session-id>/`.
- **The usage figures are token counts with no cost field.** `turn.completed` reported input 282469 (cached 257408) and output 3618.
- **StoryForge's image call path:**
  - `generateImage` resolves `resolveModel('illustrator', modelConfig)` (`apps/web/src/lib/ai/media-gateway.ts:101`).
  - It calls OpenRouter chat with `modalities: ['image','text']` (`media-gateway.ts:118-119`).
  - It decodes data URLs only; remote URLs are not implemented (`media-gateway.ts:78-83`).
  - It records `usage_log` on success and before throwing (`media-gateway.ts:92-95`, `:144`, `:152`).
- **Route restrictions in StoryForge:**
  - The illustrator's legacy default is `google/gemini-2.5-flash-image` (`apps/web/src/lib/ai/roles.ts:171`).
  - `claude-code/` strings are refused for illustrator (`roles.ts:238`).
  - Illustrator choices are checked against the image modality (`roles.ts:248`; `apps/web/src/app/stories/[storyId]/settings-actions.ts:125-137`).
- **The Claude bridge is the precedent for a local subscription route.**
  - It binds to localhost and requires a per-session bearer token (`apps/web/scripts/claude-bridge.mjs:94-102`).
  - It serves `POST /v1/chat/completions` only (`claude-bridge.mjs:254`) and handles text only (`claude-bridge.mjs:31`).
  - The gateway selects it through a local route table (`apps/web/src/lib/ai/gateway.ts:309-312`; `roles.ts:538-545`).
- **Both Codex accounts are exhausted until 2026-11-28 1:09 PM** (dispatch log tail, `handoffs/logs/`).

## Assumptions (not verified)

- That a headless `codex exec` call reliably triggers the image tool when asked. Only two runs exist.
- Which model generates the image, and whether size, aspect or quality can be controlled. No flag exists; the prompt is the only lever.
- Rate limits per account for images, and how image use counts against the subscription's 5-hour and weekly limits.
- Whether OpenAI's terms allow driving the subscription CLI from an app for image generation. This is a policy question the owner should check.
- Whether `--ephemeral` still writes to `generated_images/`.
- Latency: about 2-3 minutes per image (from memory of the smoke runs, not a measured series).
- That the CLI's flags and the image file location stay stable across extension updates. The version is an alpha build.

## What Changes

- A local **Codex image bridge** (`apps/web/scripts/codex-image-bridge.mjs`) modelled on the Claude bridge: localhost only, bearer token, concurrency 1, timeout. It:
  1. spawns `codex exec --json --skip-git-repo-check -s read-only -C <empty temp dir>` with a fixed instruction to generate one image for the prompt;
  2. reads the session id from `thread.started`;
  3. takes the newest PNG under `<CODEX_HOME>/generated_images/<session-id>/`;
  4. returns it as a base64 data URL in the OpenRouter chat response shape that `media-gateway.ts` already parses.

  The bridge copies the file; it never deletes Codex's files.
- A model string prefix `codex/<label>` that is accepted **for the illustrator role only**, added to the local route table, and needs no OpenRouter key.
- A **per-story choice**, not a hardcoded default. Story creation and the illustrator picker offer "Codex subscription (local)". When the bridge is reachable, the "Local / subscription" preset sets the illustrator to `codex/default`.
- A **fallback model** (`model_config.roles.illustrator_fallback` or a tier fallback) used when the bridge is unreachable or reports a usage limit. The fallback call is a normal OpenRouter image call, so it is paid and subject to caps.
- `usage_log`: one row per bridge call with tokens from `turn.completed` and cost 0, marked by route. This mirrors the Claude route, which also records zero cost.
- Not in this change: Codex for text roles; any hosted use; animation (`image_generation_animation` is "under development").

## Capabilities

### New Capabilities
- `codex-image-route`: the bridge, the `codex/` illustrator prefix, the per-story choice and fallback, preflight and usage recording.

### Modified Capabilities
<!-- none -->

## Impact

- `roles.ts`, `gateway.ts` or `media-gateway.ts` (local route for images), `settings-actions.ts`, the role picker, deployment preflight, the local launcher `storyforge-local.bat`, the docs page `local-deployment.md`, and the new bridge script.
- No database change. No new npm dependency.
- **Cost and approval:** Codex calls use the owner's ChatGPT subscription quota (zero cost in `usage_log`, so caps do not see them). Fallback calls are paid OpenRouter calls under the story and user caps (`apps/web/src/lib/ai/budget.ts:11-12`).
- **Testing:** the real end-to-end check needs Codex quota, so it cannot run before 2026-11-28 1:09 PM.
