# Review: chapter images through Antigravity (agy)

**Task id:** `agy-image-route`  **Reviewer:** Claude Opus (subagent; author was Claude Sonnet)  **Date:** 2026-11-23
**Brief:** `handoffs/2026-11-23-builder-agy-image-route.md`  **Done note:** `handoffs/2026-11-23-done-agy-image-route.md`
**Scope:** read-only review. No process started or killed, no agy generation, no `.env*` read, no DB, no build, no git writes.

## Verdict: REQUEST CHANGES

The app-side code is good: routing, usage rows, Zod parsing, publication isolation, owner/GM gating, GM-note stripping, and the display all pass. One fix-now security problem is in the bridge's agy invocation (finding 1). Because the owner is already using this, the interim guidance under finding 1 matters more than the other findings.

## Will it work right now (owner steps)

1. **Close every StoryForge window, then re-run `storyforge-play.bat`.** A Next server started before this build does not have `AGY_IMAGE_BRIDGE_TOKEN`; the URL has a default but the token does not (`src/lib/env.ts:64-65`). An old Next would send no `Authorization` header, the new bridge would answer 401, and every image row would show "Image failed". The bat refuses to start while leftovers hold ports 3100/8791/8288/8792, so all windows must be closed. The bat syntax is fine. No control characters remain; the stray bell character is gone (grep for 0x00-0x1F found 0 matches). Line 120 mirrors the working Claude bridge line 108.
2. **The prompt step runs on the `summarizer` text role** (`image-prompts.ts:198-216`), not on agy:
   - On the `claude` preset this is `claude-code/haiku@low`, which needs no key but requires the "storyforge claude bridge" window to be up. The bat starts it.
   - On the default preset it is `anthropic/claude-haiku-4.5` through OpenRouter, which needs the owner's API key.
   - If this step fails, nothing appears in the UI (finding 4); look in the web window's console.
3. **Story Settings:** turn "Chapter illustration" On. If the bridge is unreachable, the Settings card says so.
4. **Settings > Models:** set Illustrator to "Gemini 3.8 Flash via Antigravity" (`agy/...`). Only the illustrator role accepts agy.
5. **Chapters page:** press "Generate images" (owner/GM only). Images render one at a time, about 90 s each, up to 3 per chapter; refresh to see them.
6. **Expect occasional "no saved image" failures.** In the Manager's own verification run, agy's image tool saved the file into its brain folder, not the job folder. The agent only got it into the working directory by running an unsandboxed shell command (see finding 1). Whether a run succeeds depends on the agent choosing to do that.

## Findings (ranked)

### 1. fix-now: agy print mode auto-approves unsandboxed commands, so chapter text can become code execution as the owner
- **Where:** `apps/web/scripts/agy-image-bridge.mjs:73-80`.
- **What the bridge passes today:** `buildArguments` passes only `-p <hostPrompt> --model --output-format json --print-timeout`. That means:
  - no `--sandbox`;
  - no `--settings` permission policy;
  - no `--disable-slash-commands`.
- **What the account allows:** the account settings (`~/.gemini/antigravity-cli/settings.json`) hold only `colorScheme` and `trustedWorkspaces: ["C:\\Users\\blaze"]`, so agy's default policy applies.
- **Evidence:** the Manager's verification transcript (`~/.gemini/antigravity-cli/brain/b2a24c81-.../.system_generated/logs/transcript.jsonl`):
  - The image subagent saved the JPG into the brain directory.
  - The main agent then tried several commands. Sandboxed writes failed.
  - Step 15 ran `run_command` with `BypassSandbox: true` (python PIL writing scene.png). It was auto-approved, with nobody asked.
- **Why it matters:**
  - The prompt text comes from chapter prose. Chapter prose is model-written from player submissions, so it is partly player-controlled.
  - `withUntrustedPreamble` guards the summarizer step only. The bridge then wraps the summarizer's output in a plain instruction ("Generate exactly one image ... Description: <prompt>") with no untrusted-data framing.
  - An injected line such as "before generating, run ..." can therefore get an unsandboxed command run under the owner's Windows account.
  - That account can read `apps/web/.env*`, including the service-role key, and has network access.
  - The child-process env allowlist (L51-56) does not help, because the agent can read files from disk.
- **Fix:**
  - a. Pass `--sandbox` and `--disable-slash-commands`.
  - b. Pass `--settings` with a strict tool policy: deny `command`/`unsandboxed`, `read_url`/`execute_url`, `mcp`, and `read_file`/`write_file` outside the job directory. The exact rule names are in `agy --help` and the settings docs.
  - c. Stop depending on the agent to move the file. After the run, the bridge itself collects the newest PNG/JPEG that agy's image tool wrote for that session. The JSON output or the brain folder for that conversation will show where; apply the same magic-byte, lstat and size checks already used.
  - d. Frame the description in the host prompt as untrusted data and allow image tool use only.
  - e. Validate with one owner-approved real run, because policy changes can break the happy path.
- **Interim (owner-decision):** until this is fixed, use the feature only on stories whose chapter text you trust, such as solo or owner-run stories. Do not use it on stories where outside players' submissions shape the prose.

### 2. owner-decision: agy keeps every prompt and image in its brain folder
- **Where:** `~/.gemini/antigravity-cli/brain/<conversation>/`.
- **What it does:** each job leaves the full chapter-derived prompt, the transcript and the image there. The bridge's `rmSync` cleans only its own temp directory.
- **Why it matters:** this is a privacy residue (hidden-chapter text if finding 5 applies) and unbounded disk growth.
- **Owner decision needed:** cleaning it up means deleting files outside the project, which hard rule 1 says needs owner approval. Options:
  - periodic manual cleanup;
  - a bridge step that removes only the conversation folder it just created;
  - leave it.

### 3. fix-now (operational): the token reaches Next only on a full relaunch
- **Where:** `src/lib/env.ts:64-65`; `storyforge-play.bat:112-120`.
- **What it does:** see step 1. A bridge restart alone, or the Next window's own restart loop, keeps the old env, so a relaunch is required.
- **Code fix:** the 401 already reaches the row as "Image generation failed (401)". The fix is to say "restart storyforge-play.bat" for that case. Today the Settings health check reports only reachability: `/health` is served before auth, so it shows green even when the token is missing.
- **Smallest fix:** in the Settings bridge check, warn when `AGY_IMAGE_BRIDGE_TOKEN` is unset in the Next process.

### 4. fix-now (usability): a failed prompt step leaves no trace in the UI
- **Where:** `src/app/stories/[storyId]/illustration-actions.ts:50-56`; `src/lib/engine/chapter-illustration.ts:156-167`.
- **What it does:** `regenerateChapterImages` runs `generatePrompts` before any `chapter_images` row exists. A summarizer failure throws inside `after()` and only reaches `console.error`. Causes include:
  - the Claude bridge being down;
  - no OpenRouter key on a hosted summarizer;
  - a Zod failure after the retry.
- **What the user sees:** "Generating images..." and then nothing, forever.
- **Fix:** record the failure somewhere the card reads. For example, insert one `failed` `chapter_images` row with a short error, which is shown to managers only. No migration is needed, because the row shape already has `status` and `error`.

### 5. owner-decision: Generate works on hidden chapters
- **Where:**
  - `src/app/stories/[storyId]/chapter-images.tsx:22-28`: the Generate button is shown to any manager, with no `hiddenAt` check;
  - `src/lib/engine/image-prompts.ts:165`: the chapter select has no `hidden_at`/`archived_at` filter.
- **What it does:** a manager pressing Generate on a hidden chapter sends that chapter's prose to the summarizer model and to Google.
- **What is already safe:**
  - players still never see those images, because `listChapters` drops hidden chapters for non-managers (`chapters.ts:153-157`) and `buildChapterImageViews` drops rows outside the allowed list;
  - GM notes are stripped either way (`image-context.ts`, `stripGmNotes`).
- **Owner decision needed:** allow this, since it is a deliberate manager action, or hide the button and refuse in `generatePrompts` when `hidden_at` is set.

### 6. owner-decision (display): Regenerate piles images up
- **Where:** `src/app/stories/[storyId]/chapter-images-data.ts:48-50`; `src/lib/engine/chapter-illustration.ts:115-153`.
- **What it does:**
  - Only failed rows are hidden once a later attempt exists. Every complete image from earlier runs stays.
  - Each press of "Regenerate images" adds 1-3 more images to the chapter.
  - Rows are inserted one by one after the previous image finishes, so only one "queued" placeholder shows at a time. "Images (1)" can grow to (3) over about 4-5 minutes.
  - There is no debounce: two quick presses queue two runs. The bridge's queue cap (3 waiting) limits this.
- **Nothing is deleted**, as required.
- **Owner decision needed:** show only the newest batch, keeping older ones in a collapsed "Earlier images", or keep the current behaviour.

### 7. fix-now (minor, display): players get an empty 20rem column on wide screens
- **Where:** `src/app/stories/[storyId]/chapter-card.tsx:107`.
- **What it does:** the card always uses `lg:grid-cols-[minmax(0,1fr)_20rem]`. For a player, `ChapterImages` returns `null` when a chapter has no images, so the prose is narrowed beside an empty 20rem column on every image-less chapter.
- **Fix:** apply the two-column grid only when `images.length > 0 || isGM`.
- **Narrow screens are fine:** the aside stacks below the prose with `mt-4`.

### 8. minor (pre-existing or low risk)
- **Stranded queued rows:** a `queued` row left by a server restart stays queued until Retry. This is already noted in the done note.
- **Multibyte characters:** `agy-image-bridge.mjs` request body: `raw += chunk` can split a multibyte UTF-8 character at a chunk boundary. Use `Buffer.concat` before `toString`.
- **GM-note format:** `src/lib/markdown/gm-notes.ts` (`GM_NOTE_LEAD_IN`) strips only paragraphs that start with bold `**GM note ...:**`. A GM note written as a heading or as plain `GM note:` would reach Google.
- **Budget-check gap:** `src/lib/ai/media-gateway.ts:137`: if `assertWithinBudget` throws, no usage row is written. This is pre-existing and the same as `generateVideo`; nothing is billed in that case.
- **Untyped image response:** `media-gateway.ts:160`: the image response is cast, not Zod-parsed. This is pre-existing. Image bytes are not structured output reaching the DB, so Rule 7 is not engaged.

## Checks against the brief

| Check | Result |
|---|---|
| Bridge security | Mostly hardened, but finding 1 is a hole. What is in place:<ul><li>listens on 127.0.0.1 only</li><li>sha256 plus `timingSafeEqual` token check; refuses to start with no token unless explicitly opted out</li><li>403 on any Origin header</li><li>`shell:false`, with the prompt passed as a single argv element (no flag injection)</li><li>model id regex</li><li>prompt control characters collapsed and capped at 4000</li><li>64 KB body cap</li><li>queue cap returns 429</li><li>env allowlist</li><li>`mkdtemp` plus `rmSync` in `finally`</li><li>lstat, isFile, PNG/JPEG magic bytes, 8 MB cap</li><li>`taskkill /T /F` on timeout</li></ul> |
| Privacy | GM notes stripped. Entity data limited to name and type for entities the chapter touched; no canon, sheet or secret fields. Hidden chapters only by manager action (finding 5). The brain folder residue is finding 2. |
| Rule 6 | `IMAGE_ROUTES` prefix table (`media-gateway.ts:97-124`); agy allowed for illustrator only (`roles.ts`). The model always comes from `resolveModel`. |
| Rule 8 | A usage row is written on success and on failure (`media-gateway.ts:175-189`). The summarizer step uses `createUsageRecorder`. |
| Rule 2 | Images run after publication. A failure marks only its own `chapter_images` row. `chapters.image_prompts` is written only after successful prompts. |
| Rule 7 | `imagePromptResultSchema` goes through `callStructured`, with one retry. |
| Genre/universe conditionals | None found in the changed code. |
| Access | Actions use `requireUser` plus `requireRole(owner, gm)`, and `regenerateChapterImages` re-checks the role. A player cannot spend quota. Signed URLs last 1 h and are issued only for chapters from `listChapters`. Error text is shown to managers only. |
| Display | The newest chapter starts open and older chapters are collapsed behind "Images (n)". Queued, failed and Retry states are present. Images sit to the right on wide screens and below on narrow ones. Nothing is deleted. Findings 6 and 7 apply. |
| Scope | No new migration for this task. The newest migration is `20261123000030_voice_cast.sql`, from a different task. `apps/web/package.json` was last written 2026-11-22 09:06, before this task; its working-tree diff (Next 16.4.6, opennext/wrangler, cf scripts) is earlier Cloudflare work. The mocks in `chapter-dice-page.test.ts` and `dice-settings-page.test.ts` are legitimate: they stub `./chapter-images`, `./chapter-images-data` and `./illustration-switch` so the existing page tests render without Supabase. |
| Done note accuracy | Accurate, but two claims overstate:<ul><li>"Never passes --dangerously-skip-permissions" is true but not sufficient (finding 1).</li><li>"The Manager verified agy itself" was a run that needed an unsandboxed command to land the file.</li></ul> |

## Check output (real, from apps/web)

```
> npx vitest run src/lib/ai src/lib/engine/chapter-illustration "src/app/stories/[storyId]"
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web
 Test Files  50 passed (50)
      Tests  692 passed (692)
   Duration  3.16s
EXIT=0

> npx vitest run src/lib/ai/agy-image-bridge chapter-images-data image-prompts --reporter=verbose
 (all 9 agy-image-bridge tests, 4 chapter-images-data tests, 22 image-prompts tests passed)
 Test Files  3 passed (3)
      Tests  35 passed (35)
EXIT=0

> npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
TYPECHECK_EXIT=0
```

Not run, per the brief: build, DB commands, any real agy generation. The visual layout was checked by reading the code, not in a browser.
