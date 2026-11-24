## Context

The gateway (`apps/web/src/lib/ai/gateway.ts`) speaks one wire format, OpenAI-style chat completions, to two servers: OpenRouter, and a local Ollama server selected by the reserved model prefix `ollama/` (`roles.ts`). Every text role resolves its model from `stories.model_config`; no call site names a model. The owner decided on 2026-11-23 that "Claude only" means the Claude subscription on this PC, with model and effort selectable.

Verified on this PC on 2026-11-23 with Claude Code 2.1.316: `claude -p --model haiku --effort low --system-prompt … --output-format json --no-session-persistence --safe-mode --strict-mcp-config --tools "" --permission-prompts none`, prompt on standard input, answered in 2.5 seconds with a JSON result holding `result`, `usage` and `is_error`. `--bare` cannot be used: it refuses subscription sign-in.

## Goals / Non-Goals

**Goals:** every configurable text role and `premise` can run on the Claude subscription; model and effort are chosen per role or per tier; the engine gains no provider branches beyond the existing routing point; a call can never use tools, read the owner's Claude Code instructions or bill an API key.

**Non-Goals:** embeddings, images, video; hosted or Cloudflare use; multi-user fairness; tracking subscription usage in spend caps.

## Decisions

**D1. Model string.** `claude-code/<model>[@<effort>]`. `<model>` is passed to the program's `--model` unchanged (an alias such as `sonnet`, or a full model id) and must match `[A-Za-z0-9][A-Za-z0-9._\[\]-]{0,63}`. `<effort>` is one of `low`, `medium`, `high`, `xhigh`, `max`; when absent no effort flag is passed. One parser in `roles.ts` (`isClaudeCodeModel`, `parseClaudeCodeModel`, `formatClaudeCodeModel`) is the only place that knows the grammar. Alternative considered: a separate effort field in `model_config`: rejected, it needs a schema change and every reader of `model_config` to learn it.

**D2. A separate local bridge, not a child process inside the web app.** `apps/web/scripts/claude-bridge.mjs`, plain Node, no dependency. The web app must keep building for Cloudflare, where starting a program is impossible; a bridge keeps the gateway change to one more entry at the existing routing point. Wire contract (the only coupling between the two halves of this change):
- Listens on `127.0.0.1` only, port `CLAUDE_BRIDGE_PORT` (default 8791).
- `GET /health` returns `{ ok: true, version }` where `version` is the program's reported version, or status 503 with a reason when the program cannot be started.
- `POST /v1/chat/completions` takes the body the gateway already sends: `model` (the string after the prefix, effort suffix included), `messages` (`system` and `user`, text), `stream`. `response_format` with a JSON schema is honoured by appending the schema and a "JSON only" instruction to the system prompt; the gateway's own Zod validation and single retry stay the authority. `max_tokens`, `temperature`, penalties, `reasoning`, `provider` and `usage` request fields are accepted and ignored. A message whose content includes an image part is refused with status 400.
- Non-streaming answer: `{ id, object: "chat.completion", model, choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage: { prompt_tokens, completion_tokens, total_tokens } }`. Streaming answer: server-sent events with `choices[0].delta.content` chunks, a final chunk carrying `usage`, then `[DONE]`. No `cost` field is ever sent.
- Errors use `{ error: { message } }`: 400 bad request, 401 bad token, 429 when the program reports a usage or rate limit, 504 on timeout, 502 otherwise. Error text never includes the prompt.
- When `CLAUDE_BRIDGE_TOKEN` is set in the bridge's environment, every request except `/health` must carry it as a bearer token.
- The bridge refuses to start without a token unless `CLAUDE_BRIDGE_ALLOW_NO_TOKEN=1`, which enables tokenless operation with a warning.

**D3. How the program is run.** One process per request: `-p`, `--model`, `--effort` when given, `--system-prompt-file` (a temporary file, deleted afterwards: system prompts can exceed the Windows command-line limit), the user text on standard input, `--output-format json` or `stream-json` with partial messages for streaming, `--no-session-persistence`, `--safe-mode`, `--strict-mcp-config`, `--tools ""`, `--permission-prompts none`, `--disable-slash-commands`. Working directory: an empty directory the bridge creates under the system temporary folder. The child's environment has `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` removed so the route can never bill an API account. At most `CLAUDE_BRIDGE_MAX_CONCURRENT` (default 2) processes at once; further requests wait in order. A request that exceeds `CLAUDE_BRIDGE_TIMEOUT_MS` (default 600000) has its process ended and returns 504. A client that disconnects ends its process. `CLAUDE_BIN` overrides the program path.

**D3a. Amendment after verification (2026-11-23, 12:35 AM): the invocation that is proven on this PC.** The first builder correctly refused to build on the D3 flags: the first sample's start-up record listed the owner's installed plugins and an extra working directory, and a probe showed the program adds its own context to every call. Measured with Claude Code 2.1.316:
- With the D3 flags alone the model's context held: a one-line SDK preamble before the system prompt, an environment section (working directory, extra directories inherited from the parent process, platform, shell), the model name, today's date, and an account reminder containing the owner's email address. No `CLAUDE.md`, no memory, no tools, no MCP servers, no skills.
- Adding `--setting-sources ""` and `--restricted`, and starting the program with an allow-listed environment (only `PATH`, `PATHEXT`, `SYSTEMROOT`, `COMSPEC`, `USERPROFILE`, `HOME`, `HOMEDRIVE`, `HOMEPATH`, `APPDATA`, `LOCALAPPDATA`, `TEMP`, `TMP`, `USERNAME`; on other platforms `PATH`, `HOME`, `TMPDIR`, `LANG`), removed the user plugins (only three built-in `cc-plugin-*` entries remain), the extra directories and about a third of the overhead tokens (750 against 1,193). Tools, MCP servers, skills and slash commands are empty; `apiKeySource` is `none` (subscription).
- **What cannot be removed by any flag found:** the preamble line, the environment section (it names the bridge's working directory, the platform and shell), the model name, today's date, and the account reminder with the owner's email address. These are the program's own additions.
- Binding consequences: (1) the bridge uses the D3 flags plus `--setting-sources ""` and `--restricted`, and the allow-listed environment instead of "the parent environment minus two variables"; (2) the bridge appends one fixed paragraph to every system prompt: the host program adds an environment description, a date, a model name and account details to this conversation; they are not part of the task or the story; never mention, use or reveal them; (3) the bridge's working directory is a fixed, neutral, empty directory created by the bridge (`storyforge-claude-bridge/cwd` under the system temporary folder), never the project; (4) the spec's phrase "no settings or instruction files" means exactly the measured state above, and the docs must state the residual context plainly, including that the owner's email address is present in the model's context on this route and that a model could in principle repeat it in prose. Samples with the final invocation: `handoffs/evidence/claude-cli-samples/v2-stream-json-sample.jsonl` and `v2-json-sample.json`.
- System prompt files live in an instance-owned folder under `storyforge-claude-bridge/prompts/`, separate from the fixed working directory.

**D4. Gateway.** The routing point (`resolveEndpoint`) becomes a small table of local routes keyed by prefix (Ollama, Claude Code) instead of a second `if`. The Claude Code entry gives base URL `CLAUDE_BRIDGE_URL` (default `http://127.0.0.1:8791`) + `/v1`, the bearer token `CLAUDE_BRIDGE_TOKEN` (or a placeholder), and the wire model with the prefix removed. Every place that today asks "is this an Ollama model" to decide something that is really about "a local route that needs no OpenRouter key" (key resolution, credit and rate-limit error mapping, provider label, known modality, free-model checks) asks the table instead. A 429 from the bridge is a retryable rate-limit error that says the Claude subscription limit was reached. Usage rows are written exactly as for any call; cost is zero because none is reported.

**D5. Choices offered.** One constant list of subscription models (`fable`, `opus`, `sonnet`, `haiku`, each with a plain label) and one of effort levels. `claudeSubscriptionModelConfig(choice)` returns a `model_config` setting `premise` and every configurable text role; with no argument it uses `sonnet` at `medium` for writing and authoring roles and `haiku` at `low` for judging and bookkeeping roles (tiers from `MODEL_TIER_ROLES`); with a model and effort it applies them to every role. Pickers show the subscription choices as their own group with a second control for effort; free text entry of any valid `claude-code/…` string stays possible wherever free text is possible today. `embedder`, `illustrator` and `videographer` are never set by the preset and the picker refuses a `claude-code/` string for them.

**D6. Preflight.** When any role of a story resolves to this route, preflight calls the bridge's `/health` and reports reachable or not, with the fix ("start StoryForge with the launcher, or run `node scripts/claude-bridge.mjs` in `apps/web`"). Preflight never makes a model call.

**D7. Launcher.** `storyforge-local.bat` treats a missing Ollama as a warning, creates a random token for the session, starts the bridge in its own window with that token, and starts the web app with `CLAUDE_BRIDGE_TOKEN` and `CLAUDE_BRIDGE_URL` set. `storyforge-voice-lab.bat` keeps starting both launchers.

## Risks / Trade-offs

- [Each call starts a program: about 2 to 4 seconds of overhead, more with high effort] → documented; the concurrency limit keeps a turn from starting many at once.
- [The subscription usage limit stops play mid-session; it was reached twice on 2026-11-22] → 429 is mapped to a clear retryable error; submissions are untouched (constraint 4); the owner can switch a role to another route in settings.
- [A web page open in the owner's browser could call a localhost server] → loopback bind plus the bearer token; no CORS headers are sent.
- [Prompt text written by players reaches a program that can normally act on the PC] → every tool is disabled, no MCP server, no settings or instruction files, an empty working directory; the acceptance test asserts the exact flags.
- [Structured answers are requested by instruction, not enforced by the provider] → the gateway already validates with Zod and retries once.
- [Embeddings still need OpenRouter or fail] → out of scope; the build job reports what a story without an OpenRouter key does today when the embedder is called.

## Migration Plan

Additive. No stored `model_config` changes. Remove by deleting the table entry, the preset and the bridge; a story still holding a `claude-code/` string then fails with the gateway's unknown-route error until its roles are changed.

## Open Questions

- Whether subscription usage should appear anywhere in the app's spend view (owner).
