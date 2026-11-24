# Handoff: UI redesign, step 3 (turn panel)

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `ui-redesign` task 3.1  **Track:** W5

## Approval
The owner approved the proposal and every recommended decision (D1 to D10, "all recommended", 2026-11-23). D6: new shadcn component files wrapping the already-installed `@base-ui/react` are allowed; `package.json` must not change. Steps 1 and 2 are built and approved (`handoffs/2026-11-23-done-ui-redesign-play-chapters-review.md`).

## Read first
- `CLAUDE.md` and `apps/web/AGENTS.md` (Next.js 16; read `apps/web/node_modules/next/dist/docs/` where unsure).
- `openspec/changes/ui-redesign/proposal.md`, `design.md`, `specs/`, `tasks.md` section 3.
- The shared request-scoped helpers in `apps/web/src/lib/` that step 2 added (`story-context.ts`); use them instead of new duplicate reads.

## What to do
Task 3.1: the three-state turn panel layout and the labelled character boxes, as the design describes. All existing turn logic stays exactly as it is (submissions, take-as-fact, generation stream, retry and delete of a failed generation, dice, Voice Lab auto-render hook); all existing tests stay green. The failed state must keep showing the error text and the Retry and Delete controls, and must never hide or clear a saved submission (project rule 4).
Tick the tasks in `tasks.md` when done.

## Scope (other builders share this working tree; stay in your files)
- **Yours:** `apps/web/src/app/stories/[storyId]/turn-panel.tsx` and components it alone uses; new files they need; new files in `apps/web/src/components/ui/` (if a file you need already exists there, use it as it is); tests beside your files; your done note.
- **Not yours:** `page.tsx` (the panel's placement is done), the entities, world, rules and settings pages (another builder); `layout.tsx` and the story nav; `src/lib/ai/**`; `src/lib/voice-lab/**`; `src/app/api/**`; `voice-lab/**`; `role-model-picker.tsx`; `model-settings.tsx`; `supabase/**`; `experiments/**`. Server actions keep their behaviour, role checks and field names exactly: you are changing layout and presentation, not what anything does. If a server action seems to need a change, describe it in the done note instead.
- **Never:** `package.json` or the lock file, `.env*` (do not read), migrations, the vaults, campaign folders, deletes, git commands that change anything, any database command, `npm run build`, starting, stopping or killing any process. The owner is playing on the live dev server, which hot-reloads your edits: keep every saved state compilable and never leave a page half-converted.
- Engine rule: no conditionals on genre, universe or media type. Filters and labels come from the story's schema and data, never from a hardcoded list of types.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` (whole suite) and `npm run typecheck`. Paste the real tail with counts; list failures outside your files separately.
- [ ] Every control and piece of information that was on these pages before is still reachable by the same roles; give a before/after table.
- [ ] GM-only content stays GM-only; say how you confirmed it for each page you touched.
- [ ] Anything in the design you found wrong or unbuildable is listed, not silently changed.

## Return format
Write `handoffs/2026-11-23-done-ui-redesign-turn-panel.md`: what was done, files and lines, the before/after table, checks with real output, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this.
