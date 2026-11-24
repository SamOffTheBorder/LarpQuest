## Context

Images in StoryForge come from the `illustrator` role through `generateImage` (`apps/web/src/lib/ai/media-gateway.ts:92-152`), which uses OpenRouter only. The Claude subscription route showed how a local subscription program can be wrapped as a localhost, token-protected, OpenAI-shaped endpoint (`apps/web/scripts/claude-bridge.mjs`; `docs/docs/architecture/local-deployment.md:91-101`). The Codex CLI can generate images, but only as a side effect of an agent turn, and it writes them to disk (see the verified facts in proposal.md).

## Goals / Non-Goals

**Goals:** let a story choose Codex for images on this PC under rules 6 and 8, with automatic fallback, and no secrets in the browser.

**Non-Goals:** making Codex the hardcoded default; hosted use; guaranteed prompt fidelity or size.

## Decisions

### D1. Bridge contract
- Request: `POST /v1/chat/completions`, with `{ model: "codex/<label>", messages, modalities: ["image","text"] }` (the shape media-gateway sends today, `media-gateway.ts:118-119`).
- Response: `choices[0].message.images[0].image_url.url = "data:image/png;base64,..."`, plus `usage: { prompt_tokens, completion_tokens, cost: 0 }`. This lets `decodeDataUrl` (`media-gateway.ts:78-83`) and usage parsing (`media-gateway.ts:132-134`) work unchanged.
- Errors:
  - quota or usage-limit text from the CLI maps to HTTP 429 with code `codex_quota`;
  - no PNG found maps to 502 `codex_no_image`;
  - a timeout (default 300 s) maps to 504.
- Process: the bridge spawns the CLI with an argument array, never a shell string. The prompt is passed on stdin, and the working directory is an empty temp folder in read-only sandbox mode. `CODEX_HOME` is chosen by bridge config (account A or B). The bridge never logs prompts to files outside its own log.

### D2. Locating the image
1. Parse the `thread.started` event for the session id.
2. After `turn.completed`, list `<CODEX_HOME>/generated_images/<session-id>/*.png` and pick the newest.
3. If none is found, fail with `codex_no_image`.

This relies on an undocumented file layout (an assumption, proposal.md). Preflight verifies it with a dry check: the CLI path exists and `codex features list` shows `image_generation` enabled.

### D3. Model string and role rules
- The `codex/` prefix joins the prefix list and the local route table (`apps/web/src/lib/ai/roles.ts:486-487`, `:538-545`).
- The modality check accepts `codex/` for the illustrator role only. It is refused for text roles, embedder and videographer, with a typed error naming the role (compare the claude-code refusal, `roles.ts:238`).
- No call site names a model. `resolveModel('illustrator', modelConfig)` stays the only resolution point (`media-gateway.ts:101`).

### D4. Default and fallback
- No global default changes. The legacy default stays `google/gemini-2.5-flash-image` (`roles.ts:171`).
- Per story, the owner can set the illustrator to `codex/default`. A new optional `illustrator_fallback` entry in `model_config` names the OpenRouter model to use when the bridge returns 429, 502, 504 or is unreachable.
- The fallback is one extra call and its own `usage_log` row. With no fallback set, the error is shown and nothing is spent.
- The fallback is resolved by a route table keyed on error class, not by branching on genre, universe or media type.

### D5. Usage recording
One `usage_log` row per bridge attempt (rule 8). Tokens come from `turn.completed`. Cost is 0, and the route is recorded as `codex`. Token counts are large, because the agent loads its context (about 282k input in the smoke run), so the UI must not show them as spend.

### D6. Accounts and quota
- The bridge uses one `CODEX_HOME` at a time, set in its config.
- On `codex_quota` it may try the other home once, the same policy as dispatch.
- Image work competes with the Builder and Reviewer lanes for the same quota. The owner decides whether StoryForge may use account B only (decision D5).

## Risks / Trade-offs

- **Fragility:** an alpha CLI with an undocumented output location. A CLI update can break the route silently; preflight catches only part of this.
- **Latency:** minutes per image, against seconds on OpenRouter. Suitable only where images are generated in the background.
- **Quota contention:** images eat the subscription quota that development work depends on. Both accounts are exhausted until 2026-11-28 1:09 PM.
- **Terms:** automated app use of a consumer subscription may not be permitted. The owner should check before relying on it.
- **Fidelity:** the smoke images did not follow the composition closely.
