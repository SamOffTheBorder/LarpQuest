# Handoff: re-review chapter-search fixes

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** chapter-integrated-search, re-review 1

## Goal
Decide whether the Builder's fix round closes the three fix-now findings from your 2026-10-22 review (and one baseline test fix), with no regression, so the Manager can approve the change.

## Read first
- `handoffs/logs/20261022-200936-2026-10-22-reviewer-chapter-search-409682.last.md` (the earlier findings)
- `handoffs/2026-11-22-builder-chapter-search-fixes.md` (the fix brief: required behavior per finding)
- `handoffs/2026-11-22-done-chapter-search-fixes.md` (Builder's done note)
- `supabase/migrations/20261122000001_search_story_visibility.sql` against `20260905000003_chapter_lifecycle.sql` lines 455-507 and `20260825000001_moderation_report_queue.sql` lines 40-95
- The files the done note lists as changed, plus their callers
- `openspec/changes/chapter-integrated-search/` (new task group 4 and added scenarios)
- `CLAUDE.md` constraint 5 and the Supabase gotcha

A separate import-polish fix round is in the same tree (`apps/web/src/lib/import/`, `scripts/`); it is out of scope here.

## Manager notes since the brief was written
- **Migration verified locally by the Manager (2026-11-22).** `supabase/tests/search_story_visibility.sql` run against the old function: `ERROR: expected one visible chapter, got 3`. After `supabase migration up --include-all` (applied `20260913000001` and `20261122000001`): `all assertions passed`, rolled back, no test rows left. `supabase/tests/rls_coverage.sql`: `RLS coverage OK`, `Append-only constraints OK`. `supabase db advisors` (local): `No issues found`. You do not need Docker.
- **F3 was narrowed by the Manager.** A complete HTML named-entity table needs a library, and a new dependency was not approved. Parity is now guaranteed for literal characters, code literals, numeric references and the named set `amp, lt, gt, quot, apos, nbsp`; other named entities (for example `&copy;`) are a documented limitation in `design.md` and the spec scenario, pinned by a known-limitation test. No real chapter prose in the repo or the local database contains a named entity. Judge F3 against that scope, and say if you think the limitation is not acceptable (mark it owner-decision).

## Questions to answer
1. **F1 migration.** Is the new `search_story` identical to the previous definition apart from the two added filters (signature, return type, volatility, `security definer`, `search_path`, membership check, revoke/grant)? Could `create or replace` here change privileges or leave an older overload callable? Is any other function or view still able to return hidden, archived or rolled-back chapter text to a plain member (grep the migrations for other readers of `chapters.prose` / `search_vector`)? Would the regression test fail if a later migration dropped a filter?
2. **F2 debounce.** Is the highlight pass now debounced with no scan on an empty query, while the input stays responsive? Check arrival with `?q=` plus `#chapter-N`, popstate restore, cleanup of marks on unmount and on query change, and stale timers after unmount. Any path where the match counter shows a stale total?
3. **F3 parity.** For entities in prose, code spans, fenced blocks, link labels and table cells, does `narrativeSearchText` now match what `[data-search-prose]` exposes after `renderNarrativeMarkdown`? Try a few cases the Builder's fixtures do not cover (double-encoded `&amp;amp;`, entity inside emphasis, GM-note asides).
4. **F4 gateway test.** Is the test hermetic now, and does the suite still prove the default path reads `OLLAMA_KEEP_ALIVE`? No behavior change in `gateway.ts` or `env.ts`.
5. **Safety.** Any new HTML injection path, or any search output that renders query or prose text as markup?

## Scope
- **Do:** read; run `npm test`, `npm run typecheck` and the scoped ESLint command from the done note, from `apps/web`. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec or migration file. This is a read-only review even though the sandbox allows writes. Do not run `npm run build`, `supabase` commands, or anything that writes to a database. The Manager applies the migration locally and runs the RLS coverage and advisor checks.

## Return format
Write `handoffs/2026-11-22-done-chapter-search-fixes-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, the real output of the checks you ran, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat the verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
