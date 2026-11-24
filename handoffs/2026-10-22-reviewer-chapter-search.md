# Handoff: review chapter-search

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-10-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** chapter-search-review

## Goal
Independently review Codex A's chapter-integrated search before the owner uses it.

## Read first
- `handoffs/2026-10-22-builder-chapter-search.md` (task, scope, acceptance checks)
- `handoffs/2026-10-22-done-chapter-search.md` (Builder's done note)
- `openspec/changes/chapter-integrated-search/`
- Changed files listed in the done note: `lib/engine/search.ts`, `lib/search/{text,narrative,highlight}.ts`, `app/api/stories/[storyId]/chapter-search/route.ts`, `app/stories/[storyId]/{chapter-reader,chapter-nav,page}.tsx`, `app/stories/[storyId]/search/page.tsx`, and their tests
- `CLAUDE.md`

Note: a parallel Builder job is editing `lib/import/`, `entities/`, `rules/` and `consistency/`. Those are out of scope here.

## Questions to answer
1. **XSS / markup safety:** can any story text or query reach the DOM as HTML (highlighting, snippets, headings)? Check that cleanup restores the original DOM exactly.
2. **Access control:** does the new API route enforce membership the same way `search_story` does (session client, not service role)? Can it leak hidden, archived or rolled-back chapters? The Builder says the latest `search_story` SQL dropped the hidden filter. Confirm that, and judge whether the enrichment fully covers it or whether the SQL itself needs a fix (mark fix-now or owner-decision).
3. **Correctness:** deep links (`?q=...#chapter-N`), cross-chapter next/previous, the debounce and abort race, mobile layout path, back/forward behavior.
4. **Performance:** with 46 chapters of about 24k characters each, does anything ship all prose to the client or rescan the whole DOM on every keystroke?
5. **Scope:** any edits outside the allowed files, especially chapter badges or turn panel wiring in `page.tsx`?

## Scope
- **Do:** read; run `npm test` and `npm run typecheck` from `apps/web` if the sandbox allows.
- **Do not touch:** any source file. Read-only review.

## Return format
Your sandbox is read-only, so put ranked findings in your final message (file:line, each marked fix-now or owner-decision), ending with a one-line verdict: APPROVE or CHANGES NEEDED. The Manager copies them into the done note.

## Gate
None.
