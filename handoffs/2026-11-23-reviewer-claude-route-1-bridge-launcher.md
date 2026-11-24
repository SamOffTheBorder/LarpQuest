# Handoff: review the Claude bridge and the launcher change

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 1.1 and 1.2, review 1

## Goal
`apps/web/scripts/claude-bridge.mjs` is a small local server that runs the Claude Code program installed on the owner's PC, signed in to the owner's subscription, once per request, to answer prompts that contain text written by players. Decide whether it can be trusted to do only that: no tool use, no reading of the owner's files or settings, no API key billing, no access from other programs or web pages, no leftover files, no prompt text in logs or errors; and whether it meets its wire contract. Then check the launcher change. Read only: you write one review note and leave every other file as you found it.

## Read first
- `openspec/changes/claude-subscription-route/design.md` (D1, D2, D3, **D3a**, D7) and the spec requirements "Claude Code model strings", "Bridge runs Claude Code safely", "Preflight and launcher"
- `handoffs/2026-11-23-builder-claude-route-1-bridge-launcher.md`, `handoffs/2026-11-23-builder-claude-route-1-round2.md`, and the done note `handoffs/2026-11-23-done-claude-route-1-bridge-launcher.md` (both rounds)
- `apps/web/scripts/claude-bridge.mjs`, `claude-bridge.d.mts`, `apps/web/src/lib/ai/claude-bridge.test.ts`; fixtures in `handoffs/evidence/claude-cli-samples/`
- `storyforge-local.bat` (`git diff -- storyforge-local.bat`), `storyforge-voice-lab.bat`
- `apps/web/src/lib/ai/gateway.ts`: the request the app sends and the stream reader (`streamNarration`) the bridge must satisfy

## What the Manager already ran for real (12:36 AM, Claude Code 2.1.316, bridge on port 8791 with a token)
Health returned the program version; a request without the token got 401; with an `Origin` header 403; `haiku@turbo` got 400; an unknown model got 502 "Claude Code failed (api_error)."; a non-streaming call answered in 1.7 seconds with usage 675 + 9 tokens; a streaming call sent text chunks; the app's real gateway (structured call with a Zod schema, then streamed narration) worked against it and recorded three usage rows at zero cost; a prompt asking the model for the date, folder and account email was refused by the model; the prompts folder was empty afterwards. Not tried: the launcher, timeouts, client disconnect, the concurrency limit, a usage-limit response, very long prompts, Windows process ending under load.

## Questions to answer
1. **Command and environment.** The argument array for both modes equals design D3 plus D3a, with the model and effort as separate elements, empty-string elements after `--tools` and `--setting-sources`, `shell: false`. The child environment is the allow-list only (case-insensitive on Windows). Can any request field reach the argument array or the environment other than the validated model and effort? Can a model string with leading dashes be read by the program as a flag (for example a model of `--dangerously-skip-permissions`)? Check the grammar and the position of the value.
2. **Prompt handling.** System text goes to a per-request file outside the working directory, always ends with the fixed host paragraph, and is removed on success, failure, timeout, disconnect and a thrown error. User text goes to standard input. File names are unpredictable and cannot be steered by the request. What happens with two simultaneous requests, a 3 MB prompt, and a request with no system message?
3. **Access control.** Loopback bind only; the token is required for the chat endpoint when configured and compared in constant time (including unequal lengths); `Origin` refusal; no CORS headers on any response including errors and `OPTIONS`; method and path restrictions; body size limit enforced while reading, not after. With no token configured the bridge serves any local process: is that stated at start-up, and should it refuse to start without a token unless a flag says otherwise? Say what you recommend.
4. **Failure mapping and leakage.** Statuses per the brief; error bodies and the log never contain prompt text, system text, answers, stderr or the token. Search every `console`, `write` and string built from request or program output. The done note says only fixed reason codes are returned: is the 429 detection still possible with that (how does it recognise a usage limit), and is a limit distinguishable from other failures in the real `json-error` fixture's fields?
5. **Streaming.** Chunks satisfy the gateway reader; usage chunk then `[DONE]`; partial lines split across reads are handled; a midstream failure ends the stream so that the gateway records an incomplete stream (read the reader and confirm what the app then does with the turn); backpressure or a slow client cannot grow memory without bound.
6. **Limits.** Concurrency limit and arrival order (the builder fixed an ordering race: read the fix); queue has no bound: should it; timeout ends the process and its children on Windows (`child.kill` behaviour for `claude.exe`: say what is and is not guaranteed); client disconnect ends the process; no zombie on bridge exit.
7. **Result conversion.** Usage arithmetic; empty result; `is_error`; non-JSON output; multiple `result` lines; a result containing a JSON code fence is passed through unchanged.
8. **Launcher.** Read the batch file as cmd would run it: the token is created without being written to disk or echoed; it reaches the bridge window and the web window (how variables are inherited by `start`); the Ollama check is a warning; nothing that worked before is removed; quoting and `setlocal` scope are right; a failure of the bridge window does not stop the rest. Anything that would print the token to the console?
9. **Tests.** Name the test that fails if: `--tools ''` were dropped; the environment were copied from the parent; the host paragraph were omitted; the token check were skipped; the temporary file were left behind on timeout; `shell: true` were used. Name any that would not. Run the bridge test file and the full suite (one unrelated failure is known: `cf-safety.test.ts` expects two new variables in a docs page another builder is editing).

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/ai/claude-bridge.test.ts`, the full suite the same way, `npm run typecheck`, `node --check scripts/claude-bridge.mjs`. You may import the bridge's pure functions in a throwaway script outside the repository. Write only the review note.
- **Do not:** start the bridge server, the real `claude` program or the launcher; edit any project file; run database commands, builds, model or network calls, git commands that change anything. Other agents are editing the settings screens, docs and `turns.ts`.

## Return format
Write `handoffs/2026-11-23-done-claude-route-1-bridge-launcher-review.md`: ranked findings with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
