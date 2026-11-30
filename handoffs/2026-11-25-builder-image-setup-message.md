# Handoff: chapter image setup message and safer default (2026-11-25)

**To:** Builder (Claude Sonnet)  **From:** Manager  **Review:** a different model (Opus)

## Goal
On 2026-11-24 the owner switched Chapter illustration on, pressed Generate images, and got seven rows reading only "Image generation failed (402)". Cause: no illustrator model was chosen, so the role fell back to the paid OpenRouter default and OpenRouter refused for no credit. The GM must be told what to do, before and after pressing the button.

## Read first
- `apps/web/src/lib/engine/chapter-illustration.ts`, `apps/web/src/lib/ai/media-gateway.ts`
- `apps/web/src/app/stories/[storyId]/illustration-switch.tsx`, `chapter-images.tsx`, `chapter-image-buttons.tsx`, `illustration-actions.ts`, `settings/page.tsx`
- `apps/web/src/lib/ai/roles.ts` (illustrator, `isAgyModel`, `needsNoOpenRouterKey`), `apps/web/src/lib/ai/model-cost-kind.ts`
- `apps/web/AGENTS.md` (Next.js 16) and the root `CLAUDE.md` constraints

## In scope
1. Failure text a GM can act on: for 401/402/403 from the image route, store an error that says the image model needs OpenRouter credit or a key, and that Settings, Models, illustrator can be set to Antigravity on this computer. Bridge not reachable gets its own plain message. No provider response bodies, keys or tokens in stored errors.
2. Before the button: where the illustration switch and the Generate images button render for owner/GM, show one line naming the image model in use and whether it is paid (use the existing cost-kind helper), with a link to the Models setting when it is a paid route.
3. Tests for both.

## Not in scope
No change to which model is the default, no automatic model switching, no new dependency, no migration, no change to who may see failed rows, no genre/universe conditionals. Do not run a build, database commands or real model calls. Do not read `.env*`.

## Checks
From `apps/web`: `npm test` and `npm run typecheck`, real output in the done note.

## Return
Done note at `handoffs/2026-11-25-done-image-setup-message.md`: what changed, files, check output, anything skipped, questions for the owner. If blocked, stop and write the question there.
