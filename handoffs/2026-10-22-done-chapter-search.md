# Done note: chapter-search

**By:** Codex Builder (GPT-6)  **Date:** 2026-10-22  **Handoff:** `handoffs/2026-10-22-builder-chapter-search.md`

## Result
Done in the Builder lane: all four features implemented and automated acceptance checks pass; independent Codex B review and browser walkthrough remain pending.

## What was done
- Created and validated OpenSpec change `chapter-integrated-search` before implementation: `.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md`, `specs/full-text-search/spec.md` under `openspec/changes/chapter-integrated-search/`.
- Enriched session-bound `search_story` results with actual chapter turn numbers, first Markdown headings, literal prose hit counts, and up to three contextual snippets. Only matched chapter rows are read on the server. The existing membership-checked security-definer RPC remains the FTS source (`apps/web/src/lib/engine/search.ts`, `search.test.ts`).
- Added an authenticated, private/no-store sidebar endpoint returning chapter metadata only, with separate 401, 403 and generic 500 responses (`apps/web/src/app/api/stories/[storyId]/chapter-search/route.ts`, `route.test.ts`).
- Added query normalization, positive-term/phrase matching, safe snippet tokens, grouping, narrative text extraction, and text-node range projection tests (`apps/web/src/lib/search/text.ts`, `narrative.ts`, `highlight.ts`, `text.test.ts`).
- Added a client reading wrapper over server-rendered chapter children, preserving query/anchor history and providing logical match selection across inline markup (`apps/web/src/app/stories/[storyId]/chapter-reader.tsx`). Highlighting uses `TreeWalker`, `createTextNode`, `mark.textContent`, and DOM fragments in `lib/search/highlight.ts`; cleanup unwraps only its own marks. It never string-replaces HTML or injects query/prose as markup. Existing sanitized Markdown rendering is unchanged except for a `data-search-prose` attribute on the narrative HTML leaf (`apps/web/src/components/chapter-prose.tsx`). GM-note asides are outside that search surface.
- Added desktop and mobile search boxes, 300ms debouncing, abort/stale-response protection, a 10-second request timeout, loading/error/empty states, retry/clear controls, per-chapter counts, and Enter / Shift+Enter / previous / next navigation (`apps/web/src/app/stories/[storyId]/chapter-nav.tsx`). Clearing restores the full chapter list.
- Dashboard edits are limited to query handling and the reading wrapper/navigation props (`apps/web/src/app/stories/[storyId]/page.tsx`). Chapter badges and TurnPanel wiring were not changed.
- Search cards now show one card per chapter, headings and multiple snippets, All / Chapters / Entities filters, and query-preserving `#chapter-<turnNumber>` links. Entity detail links retain their existing destinations (`apps/web/src/app/stories/[storyId]/search/page.tsx`). Snippets render only React text and explicit emphasis elements.
- Worked in the existing `docs/interview-showcase` tree, without committing. Parallel import/UI work and pre-existing documentation changes were left to their owners. No files were deleted; no `.env*`, NarutoLarp files, hosted services or database rows were edited.

### Root causes addressed
- Chapter cards already had anchors, but Search linked to the dashboard root and carried no query; the reader/nav had no shared search state or match navigation.
- The RPC exposed a single summary-preferred snippet, and no explicit turn-number field. Server enrichment now supplies the existing chapter turn number, reading-text snippets and heading without a schema change.
- The latest `search_story` SQL redefinition filters archived chapters but omits the earlier hidden filter and any rolled-back filter. The server enrichment query scopes by story and matched IDs and requires `hidden_at`, `archived_at`, and `rolled_back_at` to be null. Missing/restricted chapter rows are removed before either UI receives search output. SQL definitions themselves were not modified.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `openspec validate chapter-integrated-search` | pass, exit 0 | `Change 'chapter-integrated-search' is valid` (before implementation and after final changes) |
| `npm test` from `apps/web` | pass, exit 0 | Final run: `Test Files 109 passed (109)`; `Tests 1072 passed (1072)`; `Duration 3.53s`. The parallel job was active, so the full-tree test count grew during this run. |
| `npm run typecheck` from `apps/web` | pass, exit 0 | Final run: `> tsc --noEmit`, no diagnostics. |
| `npm run build` from `apps/web` | pass, exit 0 | Final run: `Compiled successfully in 1709ms`; `Finished TypeScript in 3.8s`; `Generating static pages ... (23/23) in 446ms`; route table includes `/api/stories/[storyId]/chapter-search`, `/stories/[storyId]`, and `/stories/[storyId]/search`. No Google Fonts failure. |
| Scoped ESLint (extra check) | pass, exit 0 | `npx eslint src/lib/search src/lib/engine/search.ts src/lib/engine/search.test.ts 'src/app/api/stories/[storyId]/chapter-search' 'src/app/stories/[storyId]/chapter-reader.tsx' 'src/app/stories/[storyId]/chapter-nav.tsx' 'src/app/stories/[storyId]/search/page.tsx'` produced no diagnostics on final run. |
| Pure-logic and endpoint coverage | pass | Full suite includes query arrays/empty/length/encoding, Unicode offsets, positive/negative/quoted terms, safe snippet delimiters, grouping, multiple passages, cross-inline text-node splitting, block boundaries, membership rejection, chapter visibility filters, database failure, and metadata-only endpoint output. |
| DOM text safety | pass (implementation evidence) | `lib/search/highlight.ts` marks text nodes; `lib/search/text.ts` returns text/highlight tokens; Search page renders those tokens as React children. No new HTML-injection path. |
| No genre/universe conditionals | pass (implementation scope) | Search dispatches only by result kind, query and chapter lifecycle/visibility; no genre/universe/media branches added. Independent review pending. |
| Migration/local application/RLS coverage/advisors/row counts | skipped, not applicable | No migration or database mutation was needed. No reset, migration command, hosted advisor call, or chapter row-count query was run. |
| Browser walkthrough | skipped | Not exercised in an authenticated browser in this dispatched run. Steps below cover desktop/mobile layout, DOM cleanup and history behavior for the next pass. |

## Failed or skipped
- Initial typecheck found `src/lib/search/narrative.ts(8,54): error TS7006: Parameter 'item' implicitly has an 'any' type` and the same error for `cell` at `(9,90)`. Corrected by narrowing Marked token types; final typecheck/build pass.
- One typecheck was invoked from the repository root by mistake: `npm error code ENOENT` / `Could not read package.json ... LarpQuest\\package.json`. Re-ran from `apps/web` as required.
- An intermediate typecheck encountered the parallel job's `src/lib/import/campaign-folder.ts(92,3): error TS2375` concerning `canonExceptions: string | undefined`. This lane did not edit it; final full-tree typecheck and build both pass after that parallel work progressed.
- Initial scoped lint rejected `updateQuery(initialQuery)` in an effect: `react-hooks/set-state-in-effect` / `Calling setState synchronously within an effect can trigger cascading renders`. Replaced prop synchronization with a query-keyed reading wrapper; final scoped lint passes.
- Builds emitted the existing Sentry warning: `ACTION REQUIRED ... export an onRouterTransitionStart hook from your instrumentation-client.(js|ts) file`. It did not fail the build and is outside this handoff.
- Browser walkthrough and migration-only checks were skipped as described above. No independent code review was performed by the Builder.

## Manual steps for the owner/reviewer
1. Open a populated story, use **Search**, and enter a word found in several separated passages. Confirm one card per chapter, its number/heading, and multiple snippets where applicable. Toggle **All**, **Chapters**, and **Entities**; confirm entity links still open entity details.
2. Open a chapter card. Confirm the URL includes `?q=...#chapter-<n>`, that the correct chapter is scrolled into view, and that prose matches have amber marks readable in the dark theme.
3. Type into **Search chapters** in the desktop sidebar. After about 300ms, confirm the list narrows with per-chapter hit counts. Click a chapter, then clear the query and confirm the full list returns. The sidebar response should contain only `id`, `turnNumber`, `hitCount` in browser network tools.
4. Focus the search input and use Enter / Shift+Enter, or the arrow buttons. Confirm the counter advances, scrolls to the match, crosses chapter boundaries, and wraps. Try a quoted phrase crossing bold/italic text; confirm the formatting survives. Clear/change the query repeatedly and confirm marks disappear cleanly.
5. Narrow the viewport below `lg`. Confirm the search box remains above the collapsible chapter list and that filtering, jumping, counts, clearing, and match controls work there too. Use browser back/forward between chapter jumps and query-bearing pages.
6. Try a no-match query and temporarily interrupt network access to verify empty results differ from an error with **Retry**. A summary-only or English-stem-only FTS match may show **0 literal prose hits**: the UI explains that distinction, and the RPC fallback snippet remains available. Reading counts/highlights use case-insensitive positive literal words or quoted phrases, while database ranking continues to use English FTS.

## Questions for the owner
- None; no decisions were reopened.

## Review
**Reviewer:** Pending independent Codex B review (not the Builder).
- No review findings recorded by this lane.

## Next
Manager: hand the completed OpenSpec artifacts, search implementation/tests and this note to Codex B for independent review, including the browser walkthrough and query/history/DOM cleanup behavior. No archive, approval, promotion or commit was performed.
