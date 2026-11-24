# Handoff: chapter images through Antigravity (agy) Gemini, shown beside the chapter

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `agy-image-route`

## Owner request (verbatim, 2026-11-23)
"dont do local generation, just to agy gemini generation for the image. instead of codex use agy gemini. and where will the images be? Just in the voice section? They should appear on the right of the chapter as well on the chapter page or just archive the old chapter images that aren't the newest ones. do this all quick"

This replaces decision D5 (Codex for images). The design in `openspec/changes/codex-image-route/` (a localhost bridge that drives a subscription CLI and picks up the image file it saves) is the approved shape; build it with the Antigravity CLI instead of Codex.

## Verified by the Manager (2026-11-23, about 9:32 PM)
From an empty working directory:

```
agy -p "<prompt asking for one image saved as scene.png in the current working directory, reply with only the absolute path>" --model gemini-3.8-flash-medium --output-format json --print-timeout 200s
```

returned `{"status":"SUCCESS", ... "duration_seconds":93.26 ...}` and wrote a valid 1376x768 PNG of 1.77 MB. Notes: `--mode auto` is "not available for this account" (a warning, the run continued); the CLI is at `C:\Users\blaze\AppData\Local\agy\bin\agy.exe`; the account is signed in (`agy models` lists `gemini-3.8-flash-medium`). One image took about 93 seconds. Nothing else about limits or reliability is known.

## Read first
- `CLAUDE.md` (rules 2, 5, 6, 7, 8 apply) and `apps/web/AGENTS.md`.
- `openspec/changes/codex-image-route/proposal.md`, `design.md`, `tasks.md`.
- The existing subscription bridge: `apps/web/scripts/claude-bridge.mjs`, how the app calls it, how its token and URL env vars are set in `storyforge-play.bat`, and how its calls write `usage_log`.
- The existing illustration path: `apps/web/src/lib/engine/chapter-illustration.ts`, `image-prompts.ts`, `apps/web/src/lib/ai/media-gateway.ts`, the `illustrator` role in `apps/web/src/lib/ai/roles.ts`, the `chapter_images` table and its storage bucket, and where chapter images are displayed today (`apps/web/src/app/share/[token]/page.tsx`).

## What to build
1. **Bridge.** `apps/web/scripts/agy-image-bridge.mjs`: listens on loopback only, requires a per-session bearer token (same pattern as the Claude bridge), accepts a prompt, runs `agy` in a fresh temporary directory with a fixed argument list (never a shell string; the prompt is passed as one argument or on stdin, never interpolated into a command line), waits with a timeout, validates that the result is a real PNG or JPEG under a size cap, returns the bytes, and removes its temporary directory. One request at a time, others queue; a small queue cap with a clear error. The binary path comes from an env var with a sensible default lookup; no hardcoded user path.
2. **Route in the app.** A new image route for the `illustrator` role, selected by a model id with its own prefix in `stories.model_config` (follow how `claude-code/` and `ollama/` prefixes are declared in `roles.ts`; no model string hardcoded at a call site). `media-gateway.ts` dispatches on the prefix through its table, not a branch on universe or genre. Every call writes a `usage_log` row (cost 0, the real duration, success or failure). A failure marks only its own `chapter_images` row failed; it never blocks or reverses publication (rule 2).
3. **Turning it on.** A per-story switch for chapter illustration in Settings (it is stored at `stories.turn_config.media.illustration` today and has no control on any page), and the illustrator model shown in the model settings with the new route offered. When the bridge is not running, the page says so plainly.
4. **Where images appear.** On the Play page's latest chapter and on the Chapters page, a chapter's images sit to the right of the chapter text on wide screens and below it on narrow ones. The newest chapter shows its images open. Older chapters keep their images but collapsed behind an "Images (n)" control: nothing is deleted. Queued and failed states are visible, with a Retry for owner and GM. Images are served the way the existing code serves them (signed URLs or the existing accessor); keep the existing access rules: a member who cannot read a chapter must not get its images.
5. **Generate now.** A "Generate images" button on a chapter card for owner and GM, so an existing chapter (such as an imported chapter 1 with no `image_prompts`) can be illustrated without playing a new turn. If the chapter has no image prompts, it runs the existing prompt step first.
6. **Launcher.** `storyforge-play.bat` starts the bridge window with its token, the same way it starts the Claude bridge, and includes its port in the leftover check.
7. **Spec.** Add a short note at the top of `openspec/changes/codex-image-route/proposal.md` that the owner replaced Codex with Antigravity Gemini on 2026-11-23, and what is verified. Do not rewrite the rest.

## Privacy and safety
- The image prompt leaves this PC and goes to Google through the owner's Antigravity account. Build the prompt only from what `image-prompts.ts` already produces for players; GM notes, GM-private canon and hidden chapter content must never be in it. Say in the done note how you confirmed that.
- The bridge must not let a caller run anything but the fixed `agy` command, read or write outside its own temporary directory, or reach it from another machine.
- Never pass `--dangerously-skip-permissions`. If image saving does not work without it, stop and report.

## Scope
- **Yours:** the files named above and new files they need; tests beside them; your done note.
- **Not yours:** `turn-panel.tsx`, `voice-lab/**`, `src/lib/voice-lab*`, `experiments/**`, the world/rules/entities pages, existing migrations. A new migration only if the existing `chapter_images` table truly cannot carry what you need; if so write it, do not apply it, and explain.
- **Never:** `package.json` or the lock file, `.env*` (do not read), any database or supabase command, deletes, git commands that change anything, `npm run build`, starting or killing processes, more than 2 real `agy` image calls for your own testing (each takes about 90 seconds and uses the owner's quota; unit tests use a fake bridge).
- The owner is using the live dev server: keep every saved state compilable.
- Engine rule: no conditionals on genre, universe or media type.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` (whole suite) and `npm run typecheck`; paste the real tail with counts.
- [ ] Bridge tests with a fake `agy`: success, timeout, non-image output, oversized file, missing token, wrong token, queue overflow, cleanup of the temporary directory.
- [ ] Route tests: usage_log on success and on failure; failure does not touch the chapter; model resolved from `model_config`.
- [ ] Display: a member without access to a chapter gets no image URL; older chapters collapsed, newest open.
- [ ] What you ran for real (at most 2 calls) and what happened.

## Return format
Write `handoffs/2026-11-23-done-agy-image-route.md`: what was built, files and lines, how the owner turns it on step by step, checks with real output, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this before the owner is told it is ready.
