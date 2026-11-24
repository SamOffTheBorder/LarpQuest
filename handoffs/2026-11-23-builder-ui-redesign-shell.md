# Handoff: UI redesign, step 1 (story shell and section navigation)

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `ui-redesign` tasks 1.1 to 1.3  **Track:** W1 of three parallel tracks

## Approval
The owner approved the proposal and every recommended decision (D1 to D10, "all recommended", 2026-11-23). D6 is approved: new shadcn component files that wrap the already-installed `@base-ui/react` are allowed; `package.json` must not change.

## Read first
- `CLAUDE.md` and `apps/web/AGENTS.md` (Next.js 16 differences are real; read `apps/web/node_modules/next/dist/docs/` for layouts before writing).
- `openspec/changes/ui-redesign/proposal.md`, `design.md`, `specs/`, and `tasks.md` section 1.

## What to do
Tasks 1.1, 1.2 and 1.3 of `openspec/changes/ui-redesign/tasks.md`, exactly as the design describes: the story layout with the story bar and section navigation (role-based visibility only), removal of the per-page "Back to story" buttons, and the mobile section row. Tick the three tasks in `tasks.md` when done.

## Scope (three builders share this working tree; stay in your files)
- **Yours:**
  - new `apps/web/src/app/stories/[storyId]/layout.tsx` and new files for the nav it needs;
  - `apps/web/src/components/mobile-nav.tsx`;
  - new files in `apps/web/src/components/ui/` (tabs, dropdown-menu, tooltip, sheet as needed);
  - the "Back to story" button lines only, in the entities, world, rules, settings and voice-lab pages (in `voice-lab/workspace.tsx` change nothing but that button);
  - tests beside your files, and your done note.
- **Not yours (other tracks are editing these now):** `role-model-picker.tsx`, `model-settings.tsx`, `src/lib/ai/**`, `src/app/api/**`, `supabase/**`, `experiments/**`, `src/lib/voice-lab-render.ts`. The story home `page.tsx` content and the turn panel belong to later steps: touch `page.tsx` only if the layout cannot work otherwise, and say exactly what you changed.
- **Never:** `package.json` or the lock file, `.env*` (do not read), migrations, the vaults, campaign folders, deletes, git commands that change anything, any database command (never `supabase db reset`), `npm run build` (the Manager runs one build at the end), starting, stopping or killing any process. The owner's dev server is running and hot-reloads your edits, so keep every saved state compilable.
- Engine rule: no conditionals on genre, universe or media type.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` on the tests you added or touched, and `npm run typecheck`. Paste real output. If typecheck fails only in files outside your scope (another track mid-edit), report those lines and do not fix them.
- [ ] Section visibility depends on the member's role only; tests cover owner, GM, player and a non-member.
- [ ] No "Back to story" button remains on the five pages; list each removal with file and line.
- [ ] `git diff --stat -- apps/web/package.json apps/web/package-lock.json` shows no change from your work (they were already modified before you started; say so if the diff is non-empty and confirm you did not touch them).
- [ ] Anything in the design you found wrong or unbuildable is listed, not silently changed.

## Return format
Write `handoffs/2026-11-23-done-ui-redesign-shell.md`: what was done, files and lines, checks with real output, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this before the next ui-redesign step starts.
