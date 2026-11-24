# Done: hidden/rolled-back chapters in retrieval

## Root cause
Context assembly (`context.ts`) is a pure assembler and trusts its inputs. Its inputs came from queries that did not apply the "live chapter" rule: the recent-chapters query in `turns.ts` had no filter at all, the vector RPCs `match_chapter_summaries` / `match_arc_summaries` (migration `20260819000006_similarity_search.sql`) filter only by story, embedding and summary, and arc compaction fed hidden chapters' summaries into new arc summaries. Other code (`search.ts`, `share-links.ts`, `export.ts`) already used `hidden_at`/`archived_at`/`rolled_back_at` null; the engine had no shared definition.

## Per-path table
| Path | Before | After |
|---|---|---|
| Recent chapters for a turn, `turns.ts` (~l.1333) | none excluded | `onlyLiveChapters(...)`: hidden, archived, rolled back excluded |
| Recent chapters for revision, `chapter-revision.ts` (~l.109) | archived only | `onlyLiveChapters(...)` (adds hidden, rolled back) |
| Chapter summaries, RPC `match_chapter_summaries` via `retrieval.ts` | none excluded | RPC unchanged; app post-filters by non-live turn numbers, RPC over-fetched 3x. Draft SQL for in-DB fix |
| Arc summaries, RPC `match_arc_summaries` via `retrieval.ts` | none excluded | app drops any arc whose range contains a non-live turn. Draft SQL for in-DB fix |
| Arc compaction input, `memory-worker.ts` (~l.136) | none excluded | `onlyLiveChapters(...)`: new arcs no longer built from hidden/rolled-back/archived summaries |
| `context.ts` itself | n/a (no DB) | unchanged; fed only live data |
| `baseline.ts`, `consistency-report.ts`, `world-advisor`/`world-authoring` (`listChapters`) | not examined in depth | not changed; not turn-narration retrieval (see open) |

## Files changed
- New `apps/web/src/lib/memory/live-chapters.ts` (single definition: `onlyLiveChapters`, `isLiveChapter`, `NON_LIVE_CHAPTER_FILTER`, `arcTouchesNonLive`).
- `apps/web/src/lib/memory/retrieval.ts` (post-filter, over-fetch).
- `apps/web/src/lib/engine/turns.ts`, `chapter-revision.ts`, `memory-worker.ts` (use `onlyLiveChapters`).
- Tests: new `memory/live-chapters.test.ts`; `memory/retrieval.test.ts` (3 new cases); fakes updated in `engine/turns.test.ts`, `engine/memory-worker.test.ts`, `memory/exit-criterion.test.ts` to support `.is`/`.or`.
- Draft SQL: `openspec/changes/model-call-reduction/drafts/match_summaries_live_only.sql` (not applied; no migration written).

## Checks (from apps/web)
- `npm run typecheck`: clean, no errors.
- `npx vitest run`: `Test Files 203 passed (203)`, `Tests 2602 passed | 1 skipped (2603)`.

## Remaining open
- Exclusion is by turn number, so if a rolled-back and a live chapter share a turn number, both are dropped (conservative). A tainted arc is dropped whole, so hiding one chapter removes its arc from retrieval until a re-summarize (none exists yet).
- Already-stored arc summaries built before this fix may contain hidden-chapter content from non-hidden ranges (hidden later is handled; hidden-before-compaction arcs were built with it). Those are dropped only if the chapter is still non-live, which it is; un-hiding re-admits them.
- Post-filter costs one extra small query per retrieval and shrinks top-K quality slightly; the draft SQL removes both once approved.
- No test added for the memory-worker arc input filter (fake supports it now).
- Not audited: `listChapters`-fed world advisor/authoring prompts (GM-facing), `baseline.ts` (owner tool), `consistency-report.ts`. Whether the planned FTS function `match_summaries_fts` is live-only is stated in the plan; not touched.

## Open questions
1. Approve the draft SQL as a migration (needs owner OK)?
2. Should a hidden chapter taint its whole arc (current), or should arcs be regenerated from live chapters?
