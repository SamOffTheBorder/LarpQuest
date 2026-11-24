# Handoff: UI redesign, step 4 (Cast, World, Rules, Settings pages)

**From:** Manager  **To:** Builder (Claude Sonnet)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `ui-redesign` tasks 4.1 to 4.4  **Track:** W6

## Approval
The owner approved the proposal and every recommended decision (D1 to D10, "all recommended", 2026-11-23). D6: new shadcn component files wrapping the already-installed `@base-ui/react` are allowed; `package.json` must not change. Steps 1 and 2 are built and approved (`handoffs/2026-11-23-done-ui-redesign-play-chapters-review.md`).

## Read first
- `CLAUDE.md` and `apps/web/AGENTS.md` (Next.js 16; read `apps/web/node_modules/next/dist/docs/` where unsure).
- `openspec/changes/ui-redesign/proposal.md`, `design.md`, `specs/`, `tasks.md` section 4.
- The shared request-scoped helpers in `apps/web/src/lib/` that step 2 added (`story-context.ts`); use them instead of new duplicate reads.

## What to do
Tasks 4.1 (Cast: search, type filter from the schema, Mine/All, creation in a Dialog), 4.2 (World: Read and Author sections), 4.3 (Rules: table of contents and collapsible sections) and 4.4 (Settings: Play, Models, Voice, Danger zone groups with a table of contents), as the design describes. In Settings, keep the existing Danger zone and the model settings components as they are and only group them; the Voice group shows what exists today (do not build the cast picker or render-mode setting: those are a separate change).
Tick the tasks in `tasks.md` when done.

## Scope (other builders share this working tree; stay in your files)
- **Yours:** the entities list page and its files under `entities/` (not the single-entity page logic), `world/page.tsx`, `rules/page.tsx`, `settings/page.tsx`; new files they need; new files in `apps/web/src/components/ui/` (if a file you need already exists there, use it as it is); tests beside your files; your done note.
- **Not yours:** `turn-panel.tsx` and `page.tsx` (another builder); `layout.tsx` and the story nav; `src/lib/ai/**`; `src/lib/voice-lab/**`; `src/app/api/**`; `voice-lab/**`; `role-model-picker.tsx`; `model-settings.tsx`; `supabase/**`; `experiments/**`. Server actions keep their behaviour, role checks and field names exactly: you are changing layout and presentation, not what anything does. If a server action seems to need a change, describe it in the done note instead.
- **Never:** `package.json` or the lock file, `.env*` (do not read), migrations, the vaults, campaign folders, deletes, git commands that change anything, any database command, `npm run build`, starting, stopping or killing any process. The owner is playing on the live dev server, which hot-reloads your edits: keep every saved state compilable and never leave a page half-converted.
- Engine rule: no conditionals on genre, universe or media type. Filters and labels come from the story's schema and data, never from a hardcoded list of types.

## Acceptance checks
- [ ] From `apps/web`: `npx vitest run` (whole suite) and `npm run typecheck`. Paste the real tail with counts; list failures outside your files separately.
- [ ] Every control and piece of information that was on these pages before is still reachable by the same roles; give a before/after table.
- [ ] GM-only content stays GM-only; say how you confirmed it for each page you touched.
- [ ] Anything in the design you found wrong or unbuildable is listed, not silently changed.

## Return format
Write `handoffs/2026-11-23-done-ui-redesign-pages.md`: what was done, files and lines, the before/after table, checks with real output, what failed or was skipped, open questions.

## If blocked
Write what stopped you in the done note and stop.

## Gate
REVIEW GATE: a different model reviews this.
