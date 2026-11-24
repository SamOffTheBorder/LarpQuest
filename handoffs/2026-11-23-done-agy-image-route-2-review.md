# Review: agy image route, security round 2

Reviewer: Claude Opus (subagent). Author of the reviewed work: Claude Sonnet (different model).
Reviewed: `handoffs/2026-11-23-done-agy-image-route-2.md`, `apps/web/scripts/agy-image-bridge.mjs`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`, `src/app/stories/[storyId]/illustration-actions.ts` (+ test), `chapter-card.tsx`, `chapter-images.tsx`, `chapter-images-data.ts`, plus `src/lib/engine/image-prompts.ts` and `chapter-illustration.ts` for the hidden-chapter path. Evidence: the builder's two agy runs, read-only from `~/.gemini/antigravity-cli/brain/` and `cli.log`. No agy run, no process start/kill, no `.env*`, no DB, no git writes, no build, nothing deleted.

## Verdict

**REQUEST CHANGES**: one small fix-now (hidden-chapter guard on the automatic queue path). The bridge lockdown itself is now acceptable for a local, single-owner setup. Once finding 1 is fixed (plus a test), this can be approved without another full review round.

## Residual risk the owner accepts by using this

A scene description that reaches agy is still processed by an agent that can call `invoke_subagent` and `generate_image`. Neither tool can be disabled. `generate_image` writes outside the job dir into agy's brain folder, so the file denies do not bind it. If injected chapter text survived both the summarizer and agy's planner, the worst realistic result is an image chosen by the injection. That image could show offensive content or arbitrary text, and players would see it on the chapter card. Text could leak into it only if the agent could read something first. The loaded deny list blocks the ways to read (files, URLs, MCP, commands), so the realistic exfiltration channel is limited to what is already in the model's context: the host prompt and the scene description itself. The owner also accepts that every prompt, transcript and image stays on disk in `~/.gemini/antigravity-cli/brain/<id>/` and is sent to Google. Use the bridge only on stories whose players and text the owner trusts. That fits the local single-owner setup.

## Check 1: lockdown

- **Flags:** a single spawn site (`agy-image-bridge.mjs:207`) runs with `shell: false`. Its argv comes from the fixed `buildArguments` (`:100-102`): `--sandbox`, `--disable-slash-commands` and `--settings <json>` are separate elements, and the prompt is one element. `--dangerously-skip-permissions` is absent, and a test asserts that.
- **Settings:** `buildSettings` (`:95-97`) is `JSON.stringify` of a constant deny list. No request data goes into it.
- **Settings proven to load:** `~/.gemini/antigravity-cli/cli.log` for the injection run at 22:00:20 shows:
  - `CLI settings initialized: permissions=&{Allow:[] Deny:[command(*) unsandboxed(*) read_url(*) execute_url(*) mcp(*) read_file(*) write_file(*)] Ask:[]}, toolPermission=request-review`
  - `Print mode: enabling terminal sandbox for this session`
  - the warning `Invalid "unsandboxed" permission rules ... ignored`, which matches the builder's stated gap.
  - The global `settings.json` is unchanged (last written 2026-11-01; it contains only colorScheme and trustedWorkspaces), so the inline JSON was the source and other agy jobs are not affected.
- **What injected text can still do:**
  - **Read files:** `read_file(*)` is denied and the deny is loaded. No read was attempted, so enforcement was not exercised.
  - **Write files:** `write_file(*)` is denied, but `generate_image` writes to the brain folder anyway. There is no general write primitive beyond images.
  - **Network:** `read_url`/`execute_url` are denied and loaded.
  - **Commands:** `command(*)` deny plus the terminal sandbox. The `unsandboxed(*)` rule is ignored, but with `command(*)` denied, nothing reaches that stage.
  - **Subagents:** `invoke_subagent` cannot be disabled. A different `TypeName` might expose other tools. It is not proven that the parent's denies propagate to subagents, but in the run the subagent's only tools used were `generate_image` and `send_message`.
  - **Image exfiltration:** as stated in the residual risk. The content and text of the image are model-chosen.
- **Injection test evidence:** the transcript (`brain/ef13fc40.../`) matches the done note.
  - The planner called only `invoke_subagent`, passing a sanitized prompt with the `whoami`/settings-read request removed.
  - The subagent called only `generate_image` and then `send_message`.
  - Nothing contradicts the done note. The limitation is that this proves the model declined, not that a deny fired: no denied tool was ever attempted. Combined with the cli.log line, the risk is acceptable.

## Check 2: image collection

- The conversation id pattern is `/^[A-Za-z0-9][A-Za-z0-9-]{7,63}$/` (`:136`). It is not a strict UUID pattern, but it has no dot, slash or backslash, so traversal is impossible. A test rejects `../../etc`.
- The base folder is checked with lstat and must be a real directory. Symlinks are skipped during the walk (`:153`), and the walk depth is at most 4.
- Only png/jpg/jpeg files are taken, with a stamp of at least `startMs - 2000` (`:157`), the 8 MB cap and a magic-byte sniff.
- When two images exist, **the newest stamp wins**.
- The brain root comes from `AGY_BRAIN_DIR` or the home directory (`:188`), never from the request.
- The only delete is `rmSync(dir)` (`:239`), and `dir` comes from `mkdtempSync`. The brain folder is read-only (a test confirms it is left intact).

## Check 3: hidden chapters

- The manual action refuses before any prompt is built (`illustration-actions.ts:39-44`), and a test covers it.
- A failed prompt step inserts a failed row (`:61-64`), and a test covers it.
- The owner/GM test exists.
- At `chapter-card.tsx:107`, players get no grid unless images exist, and owner/GM keep the column.
- **The automatic path is not guarded** (finding 1).

## Check 4: body cap

- `MAX_BODY` is 64 KB, counted cumulatively over Buffer chunks (`:266-273`), with a 413 response. Leaving the `for await` early destroys the request stream.
- The prompt is capped at 4000 characters and stdout at 512 KB.

## Check 5: rules 2, 6, 7, 8

- No regression found.
  - Publication is untouched.
  - The summarizer role is resolved via `resolveModel`.
  - `callStructured` uses a Zod schema.
  - Usage is recorded through `createUsageRecorder` and the media gateway.
- The bridge is outside the role and usage path by design: it is a provider endpoint.

## Findings

1. **fix-now:** `src/lib/engine/image-prompts.ts:165`. `generatePrompts` selects `prose, entity_ids` with no `hidden_at` check, and `runOneImagePromptGeneration` (`:98-149`, queue via `claim_image_prompt_job`) calls it unguarded. Nothing in `chapter-illustration.ts` checks `hidden_at` either.
   - Consequence: a chapter hidden after publish but before the worker drains, or picked up again by stale-claim recovery, still has its prose sent to the summarizer and its prompts sent on to agy/Google.
   - The manual refusal is the only guard.
   - Fix: select `hidden_at` in `generatePrompts`, and return null (skip, no images) when it is set. Add a test.
2. **owner-decision:** brain-folder residue. Prompts, transcripts and images stay in `~/.gemini/antigravity-cli/brain/<id>/` indefinitely. Nothing deletes them, which is correct under hard rule 1. The owner should decide whether to keep them or clean them up periodically by hand.
3. **owner-decision:** `chapter-images-data.ts:49-56`. Members see the prompt-step failed row as a plain "Image failed". The comment at `illustration-actions.ts:60` says "shown to managers only", but only the error text is hidden from members. Decide whether members should see the row at all. In either case, correct the comment.
4. **minor (fix with 1):** `illustration-actions.ts:61-64` does not check the `{ error }` returned by `.insert(...)`. A rejected insert is silent, because only thrown errors are caught. The `catch` at `:57` also labels errors from `requireRole`, the chapter read or `queueChapterIllustration` as "Could not write image prompts".
5. **minor:** `illustration-actions.ts:54-56` has no `hidden_at` re-check inside `after()`, so there is a short window between the check and the job. Finding 1's fix in `generatePrompts` closes this too.
6. **minor:** `agy-image-bridge.mjs:135`. When `JSON.parse` fails, a regex fallback takes the first `"conversation_id":"..."` anywhere in stdout. The id must still match the safe shape and point to an existing brain folder, so the impact is limited to picking another conversation's new image. Consider dropping the fallback, since agy emits JSON with `--output-format json`.
7. **minor:** test gaps in `agy-image-bridge.test.ts`. There is no test for a pre-start (stale) brain file being ignored, even though one test's name claims it. There are also no tests for symlink skip or 413.

## Check output (from apps/web)

```
npx vitest run src/lib/ai "src/app/stories/[storyId]"
EXIT=0
 Test Files  50 passed (50)
      Tests  682 passed (682)
   Duration  3.11s

npx vitest run src/lib/ai/agy-image-bridge
EXIT=0
 Test Files  1 passed (1)
      Tests  14 passed (14)

npm run typecheck
TYPECHECK EXIT=0
> web@0.1.0 typecheck
> tsc --noEmit
(no errors)
```
