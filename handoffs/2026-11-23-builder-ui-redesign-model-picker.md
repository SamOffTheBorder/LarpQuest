# Handoff: UI redesign, step 5 (model picker and model settings)

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `ui-redesign` tasks 5.1, 5.2  **Track:** W3 of three parallel tracks

## Approval
The owner approved the proposal and every recommended decision (D1 to D10, "all recommended", 2026-11-23). D6 is approved: new shadcn component files that wrap the already-installed `@base-ui/react` are allowed; `package.json` must not change.

The owner also asked: "cant we use free models with voice picking?" So the cost tag matters: a free OpenRouter model (id ending in `:free`) must read as free, clearly different from paid OpenRouter, the Claude subscription and local Ollama. Report in the done note which free models the picker offers today and where that list comes from.

## Read first
- `CLAUDE.md` and `apps/web/AGENTS.md` (Next.js 16 differences are real).
- `openspec/changes/ui-redesign/proposal.md`, `design.md` (the model picker part, around line 88), `specs/`, `tasks.md` section 5.
- `apps/web/src/app/stories/[storyId]/role-model-picker.tsx`, `model-settings.tsx`, and `apps/web/src/lib/ai/roles.ts` (read only: the route prefix table near lines 486-487 and 538-545).

## What to do
Tasks 5.1 and 5.2 of `openspec/changes/ui-redesign/tasks.md`: the picker shows the effective model, its route and its cost kind; model settings are grouped by tier with the per-role list visible and the presets explained. Tick the two tasks when done.

## Scope (three builders share this working tree; stay in your files)
- **Yours:**
  - `apps/web/src/app/stories/[storyId]/role-model-picker.tsx` and `model-settings.tsx`;
  - a new helper file for the cost kind (for example `apps/web/src/lib/ai/model-cost-kind.ts`) with its tests;
  - a new `apps/web/src/components/ui/tooltip.tsx` only if you need it and it does not exist yet (another track may create files in that folder; if the file already exists, use it as it is);
  - tests beside your files, and your done note.
- **Not yours (other tracks are editing these now):** `apps/web/src/lib/ai/roles.ts` (read it, import from it, do not edit it; a new `voice_caster` role is being added there by another builder, so write your code to handle roles it does not know by name), `settings-actions.ts` (read only; if you believe an action must change, describe it in the done note instead), `src/app/api/**`, `supabase/**`, any `page.tsx` or `layout.tsx`, `mobile-nav.tsx`, `experiments/**`.
- **Never:** `package.json` or the lock file, `.env*` (do not read), migrations, the vaults, campaign folders, deletes, git commands that change anything, any database command, `npm run build`, starting, stopping or killing any process. The owner's dev server is running and hot-reloads your edits, so keep every saved state compilable.
- No hardcoded model strings at call sites (rule 6). Display code may list what the configuration provides; it must not invent models.
- Engine rule: no conditionals on genre, universe or media type.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` on the tests you added or touched (including the existing `settings-actions.test.ts`, which must stay green), and `npm run typecheck`. Paste real output. If typecheck fails only in files outside your scope (another track mid-edit), report those lines and do not fix them.
- [ ] Cost-kind tests: paid OpenRouter, free OpenRouter (`:free`), Claude subscription, local Ollama, and an unknown prefix (must not be shown as free).
- [ ] Saving a model choice behaves exactly as before; say how you confirmed that.
- [ ] Anything in the design you found wrong or unbuildable is listed, not silently changed.

## Return format
Write `handoffs/2026-11-23-done-ui-redesign-model-picker.md`: what was done, files and lines, checks with real output, the free-model answer, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this.
