# Done: hidden-chapter retrieval fix, round 2 (review follow-up)

Responds to `handoffs/2026-11-24-done-retrieval-hidden-chapters-review.md` (REQUEST CHANGES).

## Fixes, with root cause

- **F1a World Advisor context leak.** Root cause: `askWorldAdvisor` used `listChapters`, a reader-UI query that includes hidden chapters for GMs and never excludes rolled-back ones, and `buildAdvisorContext` sent raw prose without `stripGmNotes`. Fix: new `lib/memory/live-chapter-prose.ts` (`listLiveChapterProse`, built on `onlyLiveChapters`); `world-advisor.ts` now uses it and strips GM notes; `buildAdvisorContext` takes `{turnNumber, prose}[]`.
- **F1b Stored answers readable by every member.** Root cause: `listWorldAdvisorRequests` only called `assertMember`. Fix: after `assertMember`, `holdsRole(storyId, userId, ['owner','gm'])` is checked server-side from the caller's own membership; players get `[]` and the table is not read. The world page needs no change (it already handles an empty list).
- **F2** `turns.test.ts` fake now records and honours `is(col, null)` and serves `state.recentChapterRows`; new test "recent-chapters context excludes non-live chapters" checks the narrator prompt. Mutation check: removing `onlyLiveChapters` from the turns.ts query makes it fail.
- **F3** `memory-worker.test.ts`: new test "feeds arc compaction live chapter summaries only" captures the arc prompt. Mutation check: removing the filter makes it fail.
- **F5** `world-authoring.ts` `buildArcPlannerContext` uses `listLiveChapterProse` (live only, GM notes still stripped). Test added in `world-authoring.test.ts` (fake honours `is()`; hidden, rolled-back and archived prose absent from the prompt). Reversible by swapping the one call back.
- **F8** `retrieval.test.ts` resets state in a `beforeEach`; trailing resets removed. `live-chapters.ts` header now lists exactly which paths use it (and notes search.ts, share-links.ts, export.ts have their own filters).
- **F9** Done (small): `image-prompts.ts`, `chapter-illustration.ts`, `illustration-actions.ts` and `inngest/functions/generate-chapter-video.ts` now select `archived_at, rolled_back_at` and use `isLiveChapter`.

## Files changed this round

`lib/memory/live-chapter-prose.ts` (new), `lib/engine/world-advisor.ts`, `lib/engine/world-advisor-visibility.test.ts` (new, 4 tests), `lib/engine/world-authoring.ts` + test, `lib/engine/turns.test.ts`, `lib/engine/memory-worker.test.ts`, `lib/memory/retrieval.test.ts`, `lib/memory/live-chapters.ts`, `lib/engine/image-prompts.ts`, `lib/engine/chapter-illustration.ts`, `app/stories/[storyId]/illustration-actions.ts`, `inngest/functions/generate-chapter-video.ts` (all under `apps/web/src`).

## Checks (from apps/web)

```
npx vitest run
 Test Files  204 passed (204)
      Tests  2609 passed | 1 skipped (2610)
npm run typecheck   (tsc --noEmit)  -> no output, exit clean
```

## Owner decisions / not done this round

1. May players read World Advisor answers? Restricted to owner/GM for now. `askWorldAdvisor` still returns the new answer to the asking player (generated from live context only).
2. F4 arc taint and re-summarising of already-written arc summaries.
3. F6 entity changes and armed beats originating from a hidden chapter.
4. F7 validation report readable by any member.
5. Draft SQL migration `openspec/changes/model-call-reduction/drafts/match_summaries_live_only.sql` (not applied; reviewer suggests re-asserting the revoke lines, optionally returning `id`).
6. Already-stored advisor answers and arc summaries that quote hidden material remain in the database; access is now restricted but content is not scrubbed.
