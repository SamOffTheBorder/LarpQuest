# Handoff: chapter-search review fixes

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** chapter-integrated-search, fix round 1

## Goal
Close the three fix-now findings from the 2026-10-22 independent review of `chapter-integrated-search`, plus one unrelated baseline test that fails on this machine, so the change can be approved.

## Read first
- `CLAUDE.md` (constraints 5; Verification; the Docker/Supabase gotcha)
- `handoffs/logs/20261022-200936-2026-10-22-reviewer-chapter-search-409682.last.md` (the review; findings below are quoted from it)
- `handoffs/2026-10-22-done-chapter-search.md` (what the first round built)
- `openspec/changes/chapter-integrated-search/` (proposal, design, spec, tasks)
- `supabase/migrations/20260823000003_search_indexes.sql`, `20260825000001_moderation_report_queue.sql` (lines 40-95), `20260905000003_chapter_lifecycle.sql` (lines 455-507), `20260813000004_rollback_chapter.sql`
- `apps/web/src/lib/engine/search.ts`, `apps/web/src/lib/search/{narrative,highlight,text}.ts`, `text.test.ts`
- `apps/web/src/app/stories/[storyId]/chapter-reader.tsx`, `chapter-nav.tsx`, `apps/web/src/components/chapter-prose.tsx`
- `apps/web/src/lib/ai/gateway.ts` (lines 270-295), `gateway.test.ts` (lines 476-520), `apps/web/src/lib/env.ts` (line 60-75)

## Re-review packet: the findings to fix

### F1 (P1) `search_story` returns hidden and rolled-back chapters to direct RPC callers
`20260825000001` added `chapters.hidden_at is null` to `search_story`. `20260905000003` redefined the function from the older `20260823000003` body, added `archived_at is null`, and lost the hidden filter. No version ever excluded rolled-back chapters. The app's enrichment query in `search.ts` filters all three, but any authenticated member can call the RPC directly and read snippets of hidden and rolled-back chapters.

Required: a new migration `supabase/migrations/20261122000001_search_story_visibility.sql` that `create or replace`s `search_story(uuid, text)` with the current body plus `chapters.hidden_at is null` and `chapters.rolled_back_at is null` on the chapter branch (keep `archived_at is null`). Keep it identical otherwise: same return type, `stable`, `security definer`, `set search_path = public, pg_temp`, the `is_story_member` check, and the `revoke ... from public, anon` / `grant ... to authenticated` lines. Header comment states the root cause above. No table changes, so no RLS policy is involved.

Docker is not running on this machine and you must **not** run `supabase db reset` (it would wipe the owner's imported local story). Do not apply the migration; the Manager applies it with `supabase migration up --local` and runs the RLS coverage and advisor checks. If `supabase/tests/` already holds SQL tests for functions, add one for this in the same style; otherwise add a vitest that reads the migration files and asserts the **latest** definition of `search_story` contains all three filters (so a future redefinition that drops one fails the suite).

Keep the defensive filters in `search.ts`; update its comment to say the RPC now filters too.

### F2 (P2) Highlighting rescans all chapter prose on every keystroke
`chapter-reader.tsx` about line 78: the effect calls `highlightNarrative(root.current, searchQuery(query))` on every `query` change. Only the HTTP request in `chapter-nav.tsx` is debounced. On the imported story that is about 1.1 million characters per keystroke.

Required: debounce the highlight pass (reuse the 300 ms used by the navigator; share one constant), and do no scan at all for an empty normalized query (just clean up existing marks and zero the counter). The input itself must stay responsive: debounce the highlight, not the controlled input value. Arrival behavior must still work without a visible delay: on first mount with `?q=` and a `#chapter-N` anchor, highlight immediately, select the match in that chapter, and keep the chapter at the top. Popstate restore keeps working. Keep the `react-hooks/set-state-in-effect` lint rule satisfied without disabling it.

Tests: put the debounce decision in a small pure helper or hook where it can be tested with fake timers; cover rapid typing (one scan), empty query (no scan, cleanup runs), and immediate first pass.

### F3 (P2) Server hit counts and reader highlights disagree on HTML entities
`narrative.ts` line 31: `decodeEntities` runs over all extracted text, including code spans and code blocks, where the renderer shows the literal source. Reproduced by the reviewer: prose with a code span containing `&amp;`; searching `amp` gives zero server hits while the reader highlights it.

Required: `narrativeSearchText` must produce the same text the reader's `[data-search-prose]` DOM exposes for the same Markdown, as rendered by `renderNarrativeMarkdown` (`apps/web/src/lib/markdown/render-narrative.ts`). Decode entities only where the renderer decodes them; leave code spans and code blocks as the renderer shows them. Add a parity test: for a fixture set (entities in prose, in a code span, in a fenced block, in a link label, in a table cell, numeric and named entities, a literal `&`), the text from `narrativeSearchText` equals the text content of the rendered HTML after whitespace normalisation, and `matchRanges` counts agree.

### F4 (baseline, unrelated to search) `gateway.test.ts` depends on the machine's environment
`src/lib/ai/gateway.test.ts > callStructured > sends keep_alive on an Ollama call but not on an OpenRouter call` expects `30m` but receives `5m`, because this machine's shell exports `OLLAMA_KEEP_ALIVE=5m` and the test lets `serverEnv()` read it. Make the test hermetic (pass the existing `ollamaKeepAlive` dep, or stub the env for that test) while still proving the default path reads `OLLAMA_KEEP_ALIVE`. Do not change `gateway.ts` behavior or the default in `env.ts`.

## Scope
- **Do:** the four fixes and their tests; update the OpenSpec change: add a `## 4. Review fixes` group to `openspec/changes/chapter-integrated-search/tasks.md` with one task per search finding, add scenarios to `specs/full-text-search/spec.md` for RPC-level exclusion of hidden and rolled-back chapters and for count/highlight parity (scenarios use exactly four hashtags); if `docs/docs/architecture/search-export-sharing.md` describes which chapters search excludes, correct it.
- **Do not touch:** anything under `apps/web/src/lib/import/`, `apps/web/scripts/`, `entities/page.tsx`, `rules/page.tsx`, `consistency/page.tsx`, `openspec/changes/campaign-import-polish/` (a parallel job owns the import change); existing migration files; `.env*`; `NarutoLarp/` and the other campaign folders.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. No commits (the Manager commits). No database writes, no `supabase` commands that need Docker, no paid model calls.

## Decisions already made (do not reopen)
- Search stays on the existing security-definer RPC; hidden chapters are excluded for everyone, managers included (comment in `20260825000001`).
- Reading counts are literal positive-term matches; ranking stays English FTS.

## Acceptance checks
- [ ] `openspec validate chapter-integrated-search` exits 0.
- [ ] From `apps/web`: `npm test` passes with **zero** failures (the keep_alive test included, with `OLLAMA_KEEP_ALIVE=5m` still exported in the shell). A parallel job is editing `src/lib/import/`; a failure inside that folder is not yours, report it and move on.
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] Scoped ESLint, same file list as the first round plus any file you add, reports nothing.
- [ ] The new migration contains exactly one `create or replace function search_story` with all three chapter filters, and the revoke/grant lines.
- Do **not** run `npm run build`: a parallel job shares this tree and the Manager runs one build after both finish.

## Self-check before handing back (Builder)
Run every check above and paste the real result and exit code in the done note. Check that every `file:line` you cite exists. Recount any counts you report. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-chapter-search-fixes.md` from `~/.agents/templates/done-note.md`. For each finding give the root cause (hard rule 6), the fix, and the test that covers it. Check off the new tasks.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions.

## Gate
None.
