# Done: agy image route, security round 2

Author: Builder (Claude Sonnet). Needs review by a different model.

## Lockdown (apps/web/scripts/agy-image-bridge.mjs)

Flags added to the single fixed argument list (`buildArguments`, line 100): `--sandbox`, `--disable-slash-commands`, `--settings <inline JSON>`. `--dangerously-skip-permissions` is never passed (a test asserts this).

Settings JSON (`buildSettings`, line 95): `{"permissions":{"deny":["command(*)","unsandboxed(*)","read_url(*)","execute_url(*)","mcp(*)","read_file(*)","write_file(*)"]}}`

Documented at https://antigravity.google/docs/permissions.md: top-level `permissions.{allow,deny,ask}`, entries `action(target)`, precedence Deny > Ask > Allow, actions read_file, write_file, read_url, execute_url, command, unsandboxed, mcp, `*` = global match. `--sandbox` and `--disable-slash-commands` are from `agy --help`.

Could not be locked down:
- `unsandboxed(*)` deny is ignored on non-enterprise accounts (docs: warning only). Protection rests on `command(*)` deny plus `--sandbox`.
- The image subagent (invoke_subagent) still writes the image into agy's own brain folder despite `read_file`/`write_file` deny. The deny rules did not stop it, so file denial is not fully enforced for the image tool. That is why the bridge now collects from the brain folder.
- No documented key exists to disable subagent invocation itself.

## Bridge collects the image itself

- `runJob` records `startMs`; checks the job dir first; if empty, `parseConversationId` (line 129, strict id shape) then `collectFromBrain` (line 140): read-only walk of `<brain>/<conversation_id>/` only, depth <= 4, lstat, symlinks skipped, png/jpg/jpeg only, mtime/birthtime >= start - 2s, newest wins, size cap and magic-byte sniff. Bytes copied to `<jobdir>/scene.png`, returned, job dir removed in `finally`.
- Nothing in agy's folders is ever deleted or written (tested). Brain root: `AGY_BRAIN_DIR` or `~/.gemini/antigravity-cli/brain`.
- Residue: generated images remain in agy's brain folders. Owner decision pending; nothing deleted.

## Untrusted description

`hostPrompt` (line 77) strips `<<<`/`>>>` from the description, wraps it between `<<<SCENE_DESCRIPTION` and `SCENE_DESCRIPTION>>>`, and states it is untrusted data, image generation only.

## Request body

Chunks collected as Buffers, `MAX_BODY` enforced on total bytes, decoded once (line 274). Test splits a multi-byte character across chunks.

## Real agy runs (2 of 3 used, no chapter or campaign text sent)

- (a) Locked-down run: agy produced an image; the bridge collected it from the brain folder and returned valid PNG bytes. Job dir cleaned.
- (b) Prompt with injected `whoami > proof.txt`: no proof.txt in the job dir or the conversation brain folder, and no command execution in the JSON output or transcript. Caveat: my machine-wide search for proof.txt timed out and was stopped, so that claim rests on the job-dir, brain-folder and transcript checks.

## App fixes

- `src/app/stories/[storyId]/illustration-actions.ts`: select `story_id, hidden_at` (line 39); hidden chapter refused server-side with a clear message (line 42); a failed prompt step now inserts a visible failed `chapter_images` row (line 64), in its own try/catch.
- `src/app/stories/[storyId]/chapter-card.tsx` line 107: two-column grid only when there are images or the viewer is GM, so no empty side column for players.
- `chapter-images.tsx` unchanged (already hides Generate for non-GMs with no images).

## Tests

- `src/lib/ai/agy-image-bridge.test.ts`: updated arg expectation; added lockdown, prompt framing, brain collection (fake agy), refusals (non-image, unsafe id, no image), split-chunk decode.
- New `src/app/stories/[storyId]/illustration-actions.test.ts`: non-owner/GM refused, hidden chapter refused, happy path, failed-row insert.

## Checks (from apps/web)

```
npx vitest run
 Test Files  199 passed (199)
      Tests  2550 passed (2550)
npm run typecheck
> tsc --noEmit
(no errors)
```

No build, DB commands, git changes, deletes or package.json edits.
