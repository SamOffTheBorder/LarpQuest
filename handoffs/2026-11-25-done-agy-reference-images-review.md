# Done: review of agy bridge reference images (2026-11-25)

Handoff: 2026-11-25-reviewer-agy-reference-images.md. Reviewer: Claude Opus. Builder: Claude Sonnet.
Reviewed: `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts` (working-tree diff against HEAD), Builder done note, `media-gateway.ts` lines 73-117 (read only).

## Verdict: REQUEST CHANGES

The file handling, the no-images path and the tests are sound. The permission change is too broad, and the owner must decide whether to accept it (finding 1). There is also one cheap fix-now gap in the brain fallback (finding 2).

## Findings (ranked)

### 1. read_file is unscoped when references are present. Owner decision, with a fix-now part
`agy-image-bridge.mjs:138-142`, used at `:153`.

What agy can reach. These facts come from `agy --help` (run read-only) and https://antigravity.google/docs/permissions.md and sandbox.md:
- Dropping the `read_file(*)` deny does not grant any reads. It puts reads back on agy's defaults: "Ask (auto-allowed in workspace)". Files outside the workspace "require approval".
- `--sandbox` only "isolates shell commands executed by agents". It does not limit the agent's built-in file-read tool, so it gives no file protection here. The Builder's note ("limited only by the `--sandbox` flag") overstates it.
- The docs do not say what happens to an "Ask" in print mode (`-p`). It could auto-deny (safe), hang until the timeout, or be approved. They also do not define the workspace in print mode. `--add-dir` ("Add a directory to the workspace") suggests the cwd, which is the job temp folder, but that is an inference.
- Result: if `-p` auto-approves or treats Ask loosely, agy can read the repo, `.env*` files, the user profile, the campaign folders and `~/.gemini`. Nothing in the bridge prevents it. The only barrier is the prompt sentence "reading them is allowed, nothing else is", and that is not a control. The scene text is untrusted (story text shaped by players and an LLM). An injection could ask agy to read a file and draw its contents into the image, which comes back to the app. `read_url`, `execute_url` and `mcp` stay denied, so that image (and the model provider) is the only way out. The risk is real but narrow.

Can it be scoped? Rules accept path targets: `read_file(/abs/path)` or `read_file(dir)` grants recursive read, and Windows paths are matched with the drive letter stripped and forward slashes. There is no glob support beyond a bare `*`. The priority order is Deny > Ask > Allow, so "deny `read_file(*)` plus allow the job folder" cannot work, because the deny always wins.

Safest option that keeps the feature (recommended; implementing it is fix-now once the owner picks it):
- a. With references, send `permissions.allow: ["read_file(<job dir, drive stripped, forward slashes>)"]`. That makes the reference reads explicit instead of depending on an undocumented Ask in `-p`.
- b. Keep a deny list of sensitive roots that do not contain the job folder: the repo root (or the whole Projects/Desktop/OneDrive tree), the Obsidian vault, `~/.ssh`, `~/.codex`, `~/.codex-b`, `~/.claude`, `~/.agents` and `AppData/Roaming`. Do not deny the whole user profile, because the default job folder (`%TEMP%` = `AppData/Local/Temp`) sits inside it and Deny would win.
- c. Stronger variant: give the bridge a dedicated job root outside the user profile (for example `C:/agy-jobs/`, passed as `tempRoot`). Then deny `read_file(/Users/<user>)` outright, which covers every profile secret at once. This has to be checked: agy's image tool writes into `~/.gemini/.../brain`, and it is unknown whether a profile-wide read deny would break that tool.
- d. Verify with one owner-run render that uses a harmless canary file outside the job folder and a prompt asking agy to read it. It must fail. This is a real generation, so it is the owner's call.

Alternatives: accept the current relaxation as is (not recommended), or drop the feature for the agy route and keep references only for routes with a real image input (OpenRouter). Owner decision.

### 2. The brain fallback could return a reference copy as the result. Fix-now
`agy-image-bridge.mjs:192-220`, `:279-287`.
`collectImage` skips `ref-N.*` (`:167`). But `write_file(*)` is still denied, so agy can almost never save into the job folder, and the real result nearly always comes through `collectFromBrain`. That function takes the newest PNG/JPEG modified after `startMs`. If agy copies or caches the reference images it opens into its conversation folder, which is plausible for viewed media, then a reference picture could be returned as the "generated" scene. Fix: hash the reference bytes in `runJob` and have the brain walk skip any file whose bytes match (equal size, then equal hash). Add a test that puts a byte-identical reference copy in a fake brain folder and checks that it is not returned.

### 3. The "no images" test is partly circular. Fix-now (minor)
`agy-image-bridge.test.ts`, test "leaves the request unchanged when there are no reference images".
It checks `fake.calls[0].args` against `buildArguments('m','p',240000)`, which is the same code under test, so it would still pass if both paths changed together. The deny check and the `hostPrompt` check do cover the important parts. A literal check would make this stronger: assert the settings string equals `{"permissions":{"deny":[...7 rules...]}}` and the prompt has no reference lines.

### 4. Leftover files if removal fails on Windows. Note only
`:296`. `rmSync(..., force)` is best effort. After a timeout where `taskkill` fails, a still-running agy can hold a file lock, and `ref-N.*` would stay in `%TEMP%/agy-image-*`. The same was already true of `scene.png`, and the names carry no character data. Acceptable. An optional startup sweep of stale `agy-image-*` folders would close it.

## Answers to the handoff questions

1. **Security.** See finding 1. The relaxation is not scoped to the job folder. agy can scope reads by path, but only through an allow rule, which cannot sit under a broad deny. `--sandbox` gives no file protection for the agent's own tools. The recommendation is 1a+1b now (or 1c), checked with an owner-run canary render. The final call is the owner's.
2. **Files.** The names are fixed (`ref-<index+1>.<png|jpg|webp>`), taken only from the index and a content type already checked against `png|jpeg|webp` and the file signature. They are written only inside `mkdtemp` (`:247-249`). They are removed in `finally` on every path: success, failure, timeout, spawn failure, and a write error part-way through (caught at `:293`). They are never returned from the job folder (`:167`). The brain-fallback gap is finding 2.
3. **No images.** The behaviour is unchanged. `images` defaults to `[]`, `hostPrompt` adds no lines, `buildSettings(false)` returns the original seven-rule deny, and the arguments and order are the same as at HEAD. Plain-string `content` still parses as before. The changes alongside it (`MAX_BODY` from 64 KB to 10 MB, multimodal parsing) belong to the earlier reference-validation work in the same uncommitted tree. The 10 MB body limit is fine, since the queue is capped and the bridge is loopback-only behind a token.
4. **Character labels.** Small and safe: add an optional `label` to `ImageReference` in `media-gateway.ts`. In `messageContent`, put a text part `Reference image N: <label>` before each image part, with the label cut to about 60 characters and control characters removed. The bridge needs no change, because it already joins every text part into the prompt, which stays inside the untrusted SCENE block, and `ref-N` matches image N in order. OpenRouter models receive the same interleaved shape, which is standard. Labels count toward `MAX_PROMPT_CHARS`. Not built.
5. **Do the new tests fail without their code?** Checked by reading the code, not by mutation runs, since this review was read-only.
   - Safe names / listed once / removed: without the writes, `seen` is `[]`. Without the prompt lines, the `split(...).length === 2` checks fail. Without the settings change, `not.toContain('read_file(*)')` fails. So yes.
   - Reference not returned: without the `REFERENCE_NAME` skip, `collectImage` would return `ref-1.png` (a valid PNG), so `result.bytes` would be set and the test fails. So yes.
   - No images unchanged: weak (finding 3).

## Checks run (from apps/web)

`npm run typecheck`, first run, exit 1. Every error was in another Builder's untracked file, which was being edited at the time. None was in the bridge files:
```
src/lib/engine/character-refs-loader.ts(50,76): error TS2739: Type '{ error: true; } & String' is missing the following properties from type '{ id: string; storage_path: string; is_primary: boolean; created_at: string; }': id, storage_path, is_primary, created_at
EXIT typecheck: 1
```
Rerun a few minutes later, clean:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT typecheck: 0
```
`npm test`:
```
 Test Files  234 passed (234)
      Tests  3050 passed | 1 skipped (3051)
   Duration  14.14s
EXIT test: 0
```
`agy --help` was run read-only (output summarised above). No generations, git writes, builds, DB commands or `.env*` reads. Campaign folders were not opened. The bridge was not restarted.

## Skipped
- No mutation runs (read-only review). Question 5 was answered from the code.
- What agy does with an "Ask" in `-p` mode, and what the workspace is in print mode, are still unverified. Both need a real run (finding 1d).

## Open questions for the owner
- Finding 1: accept the current relaxation, scope it (1a+1b, or 1c with a dedicated job root), or drop references on the agy route?
- If scoping: approve one canary render to confirm that reads outside the job folder are blocked?
