# Done: chapter images through Antigravity (agy) Gemini

**Task id:** `agy-image-route`  **Author:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Status:** built, not yet reviewed. REVIEW GATE: a different model must review before the owner is told it is ready.

## How the owner turns it on
1. Run `storyforge-play.bat`. It now opens a "storyforge agy bridge" window (port 8792, fresh token each start, restarts itself).
2. Story Settings: turn "Chapter illustration" On. If the bridge is down the card says so plainly.
3. Settings > Models: set the Illustrator model to "Gemini 3.8 Flash via Antigravity".
4. On a chapter card (Chapters page) press "Generate images" (owner/GM only). Each image takes about 90 s; refresh to see them.

Images show to the right of the chapter text on wide screens (below on narrow), on the Play latest chapter and the Chapters page. The newest chapter is open; older chapters are collapsed behind "Images (n)". Queued and failed states are shown; owner/GM get Generate/Retry/Regenerate.

## What was built
- `apps/web/scripts/agy-image-bridge.mjs` (+ `.d.mts`): loopback 127.0.0.1 only, bearer token with `timingSafeEqual`, Origin check (403), no shell, env allowlist (secrets not inherited), one prompt argument capped at 4000 chars, fresh `mkdtemp` dir removed in `finally`, PNG/JPEG sniff, size cap, timeout with taskkill, one job at a time with a queue cap (429). Never passes `--dangerously-skip-permissions`. `GET /health` for the app's check.
- `src/lib/ai/roles.ts`: `agy/` prefix, `AGY_IMAGE_MODELS`, `isAgyModel`, `parseAgyModel`; allowed only for `illustrator`.
- `src/lib/ai/media-gateway.ts`: prefix route table (`IMAGE_ROUTES`), agy endpoint, `usage_log` row on success and failure (cost 0).
- `src/lib/env.ts`: `AGY_IMAGE_BRIDGE_URL`, `AGY_IMAGE_BRIDGE_TOKEN`; documented in `docs/docs/architecture/cloudflare*.md` (required by `cf-safety.test.ts`).
- `src/lib/engine/chapter-illustration.ts`, `image-prompts.ts`: keyless skip for agy; `stories.ts`: `illustrationEnabled`.
- `src/app/stories/[storyId]/`: `chapter-images-data.ts` (views, signed URLs only for readable chapters), `chapter-images.tsx`, `chapter-image-buttons.tsx`, `illustration-actions.ts`, `illustration-switch.tsx`, `chapter-card.tsx`, `chapters/page.tsx`, `page.tsx`, `settings/page.tsx`, `role-model-picker.tsx`.
- `src/lib/ai/deployment-preflight.ts`: `checkAgyBridgeHealth`; `model-cost-kind.ts`: agy route label.
- `storyforge-play.bat`: bridge window, token, port 8792 in the leftover check.
- `openspec/changes/codex-image-route/proposal.md`: note at the top.
- Tests: `agy-image-bridge.test.ts` (9), media-gateway (2 agy tests), `chapter-images-data.test.ts` (4), preflight (1). Two existing page tests (`chapter-dice-page`, `dice-settings-page`) got mocks for the new components.

## Privacy confirmation
The prompt is built only by `generatePrompts` in `image-prompts.ts`. Its inputs are the chapter's published `prose`, and the names and types of entities the chapter touched (`entities.select('id, story_id, type, name')`). It reads no GM notes, canon bodies or hidden content. The generate action re-runs the same step; the render prompt is gated by `consumeProjectedPromptProvenance`, which only accepts prompts issued by `generatePrompts` for that chapter and story. I confirmed this by reading the code; I did not audit the full text builder `buildImagePromptUserPrompt` beyond its inputs above.

## Checks (from apps/web, real output)
```
npx vitest run
 Test Files  197 passed (197)
      Tests  2529 passed (2529)
npm run typecheck   -> tsc --noEmit, no errors
```
Bridge tests use a fake agy: success, timeout, non-image, oversized, missing/wrong token, queue overflow, temp-dir cleanup all covered. Route tests cover usage_log on success and failure.

## Skipped / not verified
- No real agy call was made by me (0 of 2). The Manager verified agy itself (93 s PNG). The app end-to-end path (button, bridge, storage, display) was NOT run for real.
- No test for `illustration-actions.ts` owner/GM gating (it uses `requireRole(['owner','gm'])`, untested).
- Visual layout was not viewed in a browser.
- `storyforge-play.bat` was edited; not executed. A bug (stray bell character in the bridge line) was found and fixed; verified by grep.

## Limitations and open questions
- Retry/Generate regenerate all of a chapter's images (needed by the prompt-provenance rule), about 90 s each, sequentially, run via `after()`.
- `usage_log` has no duration column; duration goes to `console.info` only. No migration written.
- A queued row stranded by a server restart stays queued until Retry.
- Older failed rows are hidden once a later attempt exists; nothing is deleted.
- Unknown: agy quota and reliability under repeated use.
