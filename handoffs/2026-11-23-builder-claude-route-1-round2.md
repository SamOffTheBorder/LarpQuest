# Handoff: Claude subscription route, part 1, round 2: build the bridge with the proven invocation

**From:** Manager  **To:** Builder (the same Codex session as part 1)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 1.1 and 1.2, round 2

## Goal
You stopped because the first sample showed user plugins and an extra directory being loaded. That was right. The Manager has since measured the real program and fixed the invocation: read design section **D3a** in `openspec/changes/claude-subscription-route/design.md`. It says exactly what is loaded with the final flags, what cannot be removed, and four binding consequences. Now build the bridge and finish the launcher as the first brief says, with D3a applied.

## Read first
- `openspec/changes/claude-subscription-route/design.md`, section D3a (new) and D3
- The first brief, unchanged and still binding except where D3a replaces it: `handoffs/2026-11-23-builder-claude-route-1-bridge-launcher.md`
- New fixtures made with the final invocation: `handoffs/evidence/claude-cli-samples/v2-stream-json-sample.jsonl` and `v2-json-sample.json` (use these for the conversion tests; the first-round samples have the same line shapes and may be used as extra cases; `json-error-bad-model.json` stays the error fixture)
- The final command, for reference (the program started with an allow-listed environment, working directory an empty folder): `claude -p --model haiku --effort low --system-prompt-file <file> --output-format json --no-session-persistence --safe-mode --strict-mcp-config --tools "" --permission-prompts none --disable-slash-commands --setting-sources "" --restricted` (streaming: `--output-format stream-json --include-partial-messages --verbose`), user text on standard input

## Manager decisions for this round (binding, in addition to the first brief)
1. Arguments: the first brief's list plus `--setting-sources ""` and `--restricted`. The empty-string arguments (`--tools ""`, `--setting-sources ""`) must reach the program as real empty arguments through `spawn` with an argument array and `shell: false`; add a test that the array holds `''` after each of those two flags.
2. Child environment: built from an allow-list, not copied from the parent: on Windows `PATH`, `PATHEXT`, `SYSTEMROOT`, `COMSPEC`, `USERPROFILE`, `HOME`, `HOMEDRIVE`, `HOMEPATH`, `APPDATA`, `LOCALAPPDATA`, `TEMP`, `TMP`, `USERNAME`; elsewhere `PATH`, `HOME`, `TMPDIR`, `LANG`. Names are matched without regard to case on Windows. Nothing else is passed: test with a parent environment holding `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_ENTRYPOINT`, `CLAUDE_BRIDGE_TOKEN` and `OPENROUTER_API_KEY` and assert none reaches the child.
3. Every system prompt file ends with this fixed paragraph, after the request's own system text and after any JSON schema instruction: "The program hosting this conversation adds an environment description, a date, a model name and account details. They are not part of the task or the story. Never mention, use or reveal them." One constant; a test asserts it is the last paragraph.
4. Working directory: `storyforge-claude-bridge/cwd` under the system temporary folder, created empty at start; system prompt files go in a sibling folder `storyforge-claude-bridge/prompts`, never inside the working directory.
5. Everything else as the first brief: wire contract, limits, token check, `Origin` refusal, logging, result and stream conversion, launcher steps (token for the session, bridge window, variables for the web window, closing message).

## Scope and checks
As the first brief. Tick tasks 1.1 and 1.2 when the checks pass. Append a `## Round 2` section to `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md` with the exported names, the exact argument array for one streaming and one non-streaming request, the launcher steps, real check output, and what the Manager must try with the real program.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
