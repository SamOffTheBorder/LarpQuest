# Handoff: integrate search with chapters

**From:** Manager  **To:** Builder (Codex A, second job)  **Date:** 2026-10-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** chapter-search

## Goal
Search is a separate page today, and a chapter result links to the top of the story dashboard (`app/stories/[storyId]/search/page.tsx`: "there is no dedicated per-chapter route"). The owner wants search woven into chapter reading. The NarutoLarp story has 46 long chapters (about 24k characters each), so finding a moment in them matters. Owner chose all four features below (2026-10-22).

## Features (all in scope)
1. **Jump to the exact chapter.** A chapter result deep-links to the dashboard at that chapter's existing anchor (`#chapter-<turnNumber>`; cards render `id={`chapter-${chapter.turnNumber}`}` in `app/stories/[storyId]/page.tsx`), carrying the query (for example `?q=<term>#chapter-12`). On arrival the page scrolls to the chapter and highlights the query terms in its prose.
2. **Search in the chapter sidebar.** A search box above the Chapters list (`app/stories/[storyId]/chapter-nav.tsx`, desktop sidebar and the narrow-screen collapsible bar). Typing (debounced) filters the list to matching chapters with a hit count per chapter. Clicking one jumps to it and highlights the matches. Clearing restores the full list. Results come from the server-side full-text search (`search_story` RPC via `lib/engine/search.ts`), not from shipping all chapter text to the client just to filter.
3. **Find within a chapter.** While reading, highlight every match of the active query in the chapter's rendered prose, with a "match i of n" counter and next/previous buttons (and Enter / Shift+Enter) that scroll to each match, across chapters if that falls out naturally. Highlighting must not corrupt the rendered markdown/HTML or reintroduce unescaped story text as markup. Walk text nodes in the DOM (or an equivalent safe method), never string-replace HTML. Use a `<mark>` style readable in the dark theme.
4. **Better result cards** on the Search page: group chapter results by chapter, showing chapter number (and title or first heading, if one is derivable) and several snippets per chapter instead of one. Add a filter for All / Chapters / Entities. Entity results keep linking to `/stories/<id>/entities/<entityId>`. If several snippets per chapter needs a new or changed SQL function (for example `ts_headline` with `MaxFragments`, or returning `turn_number`), add a migration that keeps the existing membership check (`is_story_member` inside a security-definer function; constraint 5) and keeps `<b>`-delimiter snippet handling safe, as `renderSnippet` does today.

## Read first
- `CLAUDE.md` (Next.js 16 notes: read `node_modules/next/dist/docs/` before app code; `proxy.ts`; async `cookies()`; Verification; local Supabase workflow and the RLS/advisor checks after any migration)
- `apps/web/src/app/stories/[storyId]/search/page.tsx`, `apps/web/src/lib/engine/search.ts`
- `supabase/migrations/20260823000003_search_indexes.sql` and the later `search_story` redefinitions in `20260825000001_moderation_report_queue.sql` and `20260905000003_chapter_lifecycle.sql` (use the latest definition; respect hidden/archived/rolled-back filtering it already does)
- `apps/web/src/app/stories/[storyId]/page.tsx` (chapter cards and how prose is rendered), `chapter-nav.tsx`
- `openspec/specs/full-text-search/`

## Scope
- **Do:** write an OpenSpec change first (`openspec new change "chapter-integrated-search"`: proposal, tasks, spec deltas against `full-text-search`, with `#### Scenario:` using exactly four hashes), run `openspec validate chapter-integrated-search` until it passes, then implement with tests for any pure logic (grouping, hit counting, highlight text-node splitting, query-param handling).
- **Do not touch:** anything under `apps/web/src/lib/import/`, `app/stories/[storyId]/entities/`, `rules/`, `consistency/`, `turn-panel.tsx`. A parallel job (`handoffs/2026-10-22-builder-import-polish.md`) owns those. In `app/stories/[storyId]/page.tsx`, keep edits to what search needs (a wrapper or props for the chapter list and highlight hook); do not touch the chapter badges or turn panel wiring. Also off limits: the hosted Supabase project, `.env*`, NarutoLarp files. If you add a migration, apply it only to the local stack (`npx supabase db reset` is NOT allowed, since it wipes the local story data; use `npx supabase migration up --local` or apply the file through `docker exec -i supabase_db_storyforge psql -U postgres -d postgres`), then run `supabase/tests/rls_coverage.sql` as `CLAUDE.md` describes.
- **Work in:** current working tree, branch `docs/interview-showcase`. Do not commit.

## Decisions already made (do not reopen)
- Owner chose all four features above (2026-10-22).
- Full-text search stays keyword (tsvector) based. No embedding or semantic search (embedding is paid via OpenRouter in local mode).

## Acceptance checks
- [ ] `openspec validate chapter-integrated-search` passes
- [ ] From `apps/web`: `npm test`, `npm run typecheck` pass (exit 0). `npm run build` may fail only on Google Fonts fetches in your sandbox; say so if it does.
- [ ] If a migration was added: applied locally without a reset; `rls_coverage.sql` output pasted; existing local story data still present (count rows in `chapters` before and after)
- [ ] Highlighting is done on DOM text nodes or an escaped token list, never by injecting the query or the prose as HTML (state where in the done note)
- [ ] No genre/universe conditionals (constraint 1)

## Return format
Write `handoffs/2026-10-22-done-chapter-search.md` (template: `~/.agents/templates/done-note.md`) with files changed, check output, and short manual steps the owner can use to try each feature.

## If blocked
Stop and write the question in the done note.

## Gate
None. Codex B reviews before the Manager reports done.
