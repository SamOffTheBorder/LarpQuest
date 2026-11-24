# Handoff: UI redesign, step 2 (Play home, Chapters page, Tools menu) plus the shell review items

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `ui-redesign` tasks 2.1 to 2.3  **Track:** W4

## Approval
The owner approved the proposal and every recommended decision (D1 to D10, "all recommended", 2026-11-23). D10: only the latest chapter on the Play home, earlier chapters on a Chapters page. D6: new shadcn component files wrapping the already-installed `@base-ui/react` are allowed; `package.json` must not change.

## Read first
- `CLAUDE.md` and `apps/web/AGENTS.md` (Next.js 16; read `apps/web/node_modules/next/dist/docs/` where unsure).
- `openspec/changes/ui-redesign/proposal.md`, `design.md`, `specs/`, `tasks.md` section 2.
- Step 1 as built: `handoffs/2026-11-23-done-ui-redesign-shell.md` and its review `handoffs/2026-11-23-done-ui-redesign-shell-review.md` (REQUEST CHANGES for one item: the Chapters nav link is dead because the page does not exist yet).

## What to do
1. Tasks 2.1, 2.2 and 2.3 of `tasks.md`, as the design describes. Building the Chapters page (2.1) is how the dead link is fixed; do it first so the live site stops showing a 404. Tick the tasks when done.
2. From the shell review:
   - Finding 4: make the spend figure in the story layout non-fatal (a failed spend total or username lookup must not break every story page; show the bar without the figure).
   - Finding 5: cut the layout's cost. Read only the caller's role instead of listing all members, and share `requireUser` and `getStory` between layout and page with `React.cache` (or the equivalent already used in this code base). Do not weaken any page's own authorization: every page keeps gating itself.
   - Finding 7: close the mobile menu after navigating and make the icon swap work.
3. Manager decisions for the two pages that lose their buttons in 2.3 (both reversible; listed for the owner):
   - Archived Chapters: a link on the Chapters page.
   - Members: a nav section entry, visible to exactly the roles that the Members page itself already allows (read its gate; do not invent a new rule). Update `story-sections.ts` and its tests.
4. Leave spend visibility as it is (shown to all members, as before); it is an owner decision.

## Scope (another builder shares this working tree; stay in your files)
- **Yours:**
  - `apps/web/src/app/stories/[storyId]/page.tsx`, `layout.tsx` and the nav files step 1 added, `chapter-nav.tsx`;
  - new `apps/web/src/app/stories/[storyId]/chapters/page.tsx` and files it needs;
  - `apps/web/src/lib/story-sections.ts` and its test, `apps/web/src/components/mobile-nav.tsx`;
  - `apps/web/src/app/stories/[storyId]/settings/page.tsx` only for the Danger zone (Archive, Delete) of task 2.3;
  - new files in `apps/web/src/components/ui/` (dropdown-menu and what 2.3 needs);
  - tests beside your files, and your done note.
- **Not yours:** `turn-panel.tsx` beyond where it is placed on the page (its redesign is step 3), `role-model-picker.tsx`, `model-settings.tsx`, `settings-actions.ts`, `src/lib/ai/**`, `src/lib/voice-lab/**`, `src/app/api/**`, `voice-lab/**`, `supabase/**`, `experiments/**`. Another builder is mid-edit in the voice-lab server files and `roles.ts`; type errors there are not yours: report them, do not fix them.
- Archive and Delete must keep their existing server actions, confirmations and role checks exactly; you are moving the controls, not changing what they do. Do not trigger either action.
- **Never:** `package.json` or the lock file, `.env*` (do not read), migrations, the vaults, campaign folders, deletes, git commands that change anything, any database command, `npm run build`, starting, stopping or killing any process. The owner's dev server is running and hot-reloads your edits, so keep every saved state compilable.
- Engine rule: no conditionals on genre, universe or media type.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` on the tests you added or touched, and `npm run typecheck`. Paste real output; list out-of-scope errors separately.
- [ ] Every control that was on the story home before is still reachable; give a before/after table (control, old place, new place, who can see it).
- [ ] The Chapters link resolves; Add chapter lives on the Chapters page with the same role gate as before.
- [ ] Each page still gates itself; say how you confirmed the caching did not create a shared result across users (it must be per request).
- [ ] Anything in the design you found wrong or unbuildable is listed, not silently changed.

## Return format
Write `handoffs/2026-11-23-done-ui-redesign-play-chapters.md`: what was done, files and lines, the before/after table, checks with real output, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this before step 3.
