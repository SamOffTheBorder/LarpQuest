# Review: hidden/rolled-back chapters in retrieval

Reviewer: Claude Opus (Reviewer lane; author was Claude Sonnet). Read-only review; no code edited, no DB, no model calls, draft SQL not run.
Reviewed: `handoffs/2026-11-24-done-retrieval-hidden-chapters.md`, `apps/web/src/lib/memory/live-chapters.ts`, `retrieval.ts`, `engine/turns.ts`, `engine/chapter-revision.ts`, `engine/memory-worker.ts`, `memory/context.ts`, their tests, migration `20260819000006_similarity_search.sql`, `openspec/changes/model-call-reduction/drafts/match_summaries_live_only.sql`, plus every other path that puts chapter content into a prompt or a player-visible result.

## Verdict: REQUEST CHANGES

The narrator retrieval change is correct and fails safe: no hidden, archived or rolled-back chapter summary can reach the turn prompt through `retrieval.ts`, the recent-chapters window, revision context or new arc summaries. Rules 1 and 2 hold. The changes requested are (a) the privacy fix is incomplete: the World Advisor still sends hidden chapters and GM notes to a model whose answers every member can read, and (b) two claimed protections have no test (the `turns.ts` live filter and arc-compaction input). (a) could be its own handoff if the Manager prefers to approve this round as is and track it separately.

## Findings (ranked)

### F1 [fix-now] World Advisor sends hidden chapters and GM notes to a player-visible answer
- `apps/web/src/lib/engine/world-advisor.ts:150` `askWorldAdvisor` gates on `assertMember` and builds its context from `listChapters` (l.160). For a GM caller `listChapters` includes hidden chapters, and for any caller it includes rolled-back ones (`chapters.ts:140-167` never excludes `rolled_back_at`).
- `world-advisor.ts:114-117` `buildAdvisorContext` sends raw `chapter.prose.slice(-12_000)` and does **not** call `stripGmNotes`.
- `world-advisor.ts:89-97` `listWorldAdvisorRequests` gates on `assertMember`, has no requester filter, limit 20. `app/stories/[storyId]/world/page.tsx:62` renders `WorldAdvisorPanel`, which shows every request's answer to all members (`world-advisor-panel.tsx:41`, `:107-110`).
- Result: a GM question answered from a hidden chapter or a GM note is readable by players. Ledger patches the advisor proposes, once a GM applies them, go into `world_ledger`, which feeds the narrator.
- Fix: build advisor context with `onlyLiveChapters` (or filter `listChapters` output with `isLiveChapter`, which gives that helper its first production use) and `stripGmNotes`. Separately, decide whether advisor requests should be visible only to the requester and managers.

### F2 [fix-now] No test asserts that the `turns.ts` recent-chapters query excludes non-live chapters
- `engine/turns.ts:1333-1337` adds `onlyLiveChapters`. The only test change is `turns.test.ts` gaining `is(){return builder;}`, a no-op that ignores the filter. Deleting the `onlyLiveChapters` call would leave every test green. This is the path the done note lists first.
- Fix: have the turns fake record `.is(col, null)` calls and filter rows (the memory-worker fake already does this with `_nulls`), then add a case: a hidden chapter and a rolled-back chapter in the last five do not appear in the assembled context.

### F3 [fix-now] No test for the arc-compaction input filter
- `engine/memory-worker.ts:136-141` uses `onlyLiveChapters`; `memory-worker.test.ts` supports `.is` now but nothing asserts that `generateArcSummary` receives only live summaries. The done note says so (Remaining open, item 4). Add one: a hidden turn inside the arc range is absent from `chapterSummaries`.

### F4 [owner-decision] Arc taint and arc staleness
- Current behaviour: `retrieval.ts:99-106` drops any arc whose range contains a non-live turn number. Arcs built **after** this fix already exclude the hidden chapter (`memory-worker.ts:136`), yet are still dropped while that chapter stays non-live, so the narrator loses the arc for no privacy gain. In the other direction, an arc built **before** a hide is correctly dropped, but an arc built while a chapter was hidden is re-admitted on unhide without that chapter's content (stale, not a leak).
- `arc_summaries` records only `from_chapter`/`to_chapter` (`arc-compaction.ts:114-119`), so retrieval cannot tell which arcs were built from live input.
- Recommendation: keep the whole-arc drop for now (fails safe), and in the draft-SQL migration add a record of what each arc was built from (source chapter ids, or a `built_at` compared with the latest `hidden_at`/`rolled_back_at`/`archived_at` in range). Then re-summarise the arc on hide, rollback or unhide (enqueue a memory job for the range) instead of dropping it. Only one shape of this needs to land; the owner chooses whether arc regeneration is worth the extra summariser calls.

### F5 [owner-decision] Arc planner context includes hidden and rolled-back chapters
- `engine/world-authoring.ts:507-540` `draftArcPlan`/`reviseArcPlan` (owner or GM only, l.588; also called from `premise.ts:603`) take context from `listChapters` in manager view, so hidden and rolled-back prose is included (with `stripGmNotes`). The plan's arcs and armed beats feed narrator context at `turns.ts:1419-1429`, so hidden content can reach the narrator indirectly. The path is GM-reviewed, so this is lower risk than F1. Recommendation: use live chapters only.

### F6 [owner-decision] Derived state persists after a hide (extraction, beat check)
- `extraction-worker.ts:98` and `beat-check.ts:146-150` read a chapter's prose by id after publish. Entity diffs and armed beats survive a later hide or rollback and keep feeding the narrator and player-visible entity pages. This is by design (`listChapters` docs say hiding "touches nothing derived"; rollback writes compensating history separately), and it is outside this fix's scope. Recorded so the owner knows that "hidden" means hidden prose, not reversed consequences.

### F7 [owner-decision, low] `consistency-report.ts:44-59` returns a chapter's `validation_report` by id with only `assertMember`
- A player who knows a hidden chapter's id can read its validation report. The consistency page lists chapters through `listChapters`, so the id is not exposed through the UI. Recommendation: apply the hidden check for non-managers.

### F8 [low] Turn-number keying (see check 2) and minor test hygiene
- `retrieval.test.ts:164,178,193` reset `state.nonLiveTurns` only at the end of each test, so a failing assertion leaks state into later tests. Move the reset to `beforeEach`.
- `live-chapters.ts:3-4` says it "Matches search.ts, share-links.ts and export.ts". True for the definition, but `listChapters` (`chapters.ts:140-167`) and the image paths use different rules (check 5). Reword to avoid implying every path uses it.
- `isLiveChapter` (`live-chapters.ts:21-27`) has no production caller yet (F1 is a natural first use).

### F9 [low] Image and video prompts check `hidden_at` only
- `image-prompts.ts:165`, `chapter-illustration.ts:204`, `illustration-actions.ts:39-44`, `generate-chapter-video.ts:59` do not check `rolled_back_at`/`archived_at`. GM-triggered, so not a player leak; noted for consistency only.

## Checks requested by the brief

**1. Completeness.** Turn narration paths are covered: `buildTurnContext` (`turns.ts:774`) is the only turn context builder, and fight continuation and retries go through it. Recent chapters (`turns.ts:1333`), retrieval (`turns.ts:1438-1453` to `retrieval.ts`), revision (`chapter-revision.ts:109-114`) and arc compaction input (`memory-worker.ts:136`) are covered. `context.ts` has no diff and is a pure assembler that dedupes by `turnNumber`. `chapter-revision.ts:98` revises the target chapter even if hidden, which is fine because its own prose is the input. `memory-worker.ts:85` summarises a chapter by id without a live check, which is fine because the summary is excluded at retrieval. Not covered: World Advisor (F1, player-visible), arc planner (F5), `baseline.ts` and `consistency-report.ts`. `baseline.ts:46,56-61` is owner-only, applies `stripGmNotes`, and returns the result to the owner without storing it, so it is not player-visible; optionally filter. `consistency-report.ts` is F7.

**2. Turn-number filter.** `turns` is `unique(story_id, turn_number)`, but `chapters` is not unique on turn number. `open_turn`, `continue_fight_turn`, `add_manual_chapter` and moderation all allocate `max+1` across turns and chapters, including rolled-back chapters; rollback only sets `rolled_back_at`, so normal play does not reuse a turn number. Collisions are possible from `campaign-importer.ts:357` and `campaign-importer-configured.ts:125` (both insert `turn_number = chapter.number`) and from legacy data. When a collision happens, the live sibling is also dropped. That can only starve the narrator of that one turn, never leak. Severity is low; the done note overstates it. Keying on chapter id is not possible with the current RPCs, which return only `turn_number, summary, similarity`. It needs `id` added to the RPC output, or the draft SQL, which filters per row in the DB and removes the issue on the chapter side.

**3. 3x over-fetch.** It under-fills when more than 2k of the top 3k chapter matches (or arc matches) are non-live. It fails safe: fewer memories, never a hidden one. Only `retrieval.ts:78-89` throws: a failed non-live query throws and fails the turn closed. The turn can be retried and submissions persist (rule 4), so this is acceptable, though it adds one more failure point. The over-fetch test is meaningful because the mock RPC honours `p_match_count` (`retrieval.test.ts:53,57`). The draft SQL removes under-fill for chapters; arcs can still under-fill until F4 is resolved.

**4. Arc taint.** See F4 (owner-decision, with recommendation).

**5. Consistency of the single definition.** Consistent with `search.ts:72`, `share-links.ts:171-176`, `export.ts:68-72` (hidden chapters included only with `includeGmContent`, a deliberate GM export) and the `search_story_visibility` migration. Inconsistent with `listChapters` (`chapters.ts:140-167`). That function excludes archived chapters for everyone and hidden ones for non-managers, and never excludes rolled-back chapters, deliberately so the reader can still read rolled-back prose. That is correct for the reader UI but wrong for prompt context (F1, F5). Image paths: F9.

**6. Rules and tests.** Rule 1 holds: no genre, universe or media conditionals anywhere in the diff, and `onlyLiveChapters` is a single generic filter. Rule 2 holds: nothing touches publication or extraction ordering; memory work still runs after publish. The `retrieval.test.ts` cases test what they claim. `turns.test.ts` does not (F2). The arc-compaction input assertion is missing (F3). `exit-criterion.test.ts` only had its fake extended.

**7. Draft SQL** (`openspec/changes/model-call-reduction/drafts/match_summaries_live_only.sql`, read only, not run).
- Signatures and return tables are identical to the original migration. The `vector(1536)` type is schema-qualified. `create or replace` is valid because the return type is unchanged.
- `security definer`, `stable` and `set search_path = public, extensions, pg_temp` are preserved.
- No grant statements. `CREATE OR REPLACE` keeps the existing ACL (execute revoked from public, anon and authenticated), so behaviour is unchanged. Recommend re-asserting the `revoke execute ... from public, anon, authenticated` lines anyway, so the migration is self-describing and safe if a function was ever dropped.
- The chapter function filters per row in the DB. This fixes both the collision and the under-fill on the chapter side.
- The arc function's `not exists` still keys on turn number (the same conservative collision behaviour) and is supported by `chapters_story_turn_idx`. Unqualified column names in the chapter function are fine under the pinned `search_path`.
- When it becomes a migration, run `rls_coverage.sql` and `supabase db advisors` per CLAUDE.md. Promoting it needs owner OK (done note Q1).
- Recommendation: approve as a migration, optionally with `id` added to the chapter RPC output. If it lands, remove the app-side post-filter or keep it as a guard (cheap).

## Check output (run from `apps/web` by the reviewer, 2026-11-24)

`npx vitest run src/lib/memory src/lib/engine`, exit 0:
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  73 passed (73)
      Tests  1059 passed (1059)
   Start at  03:10:39
   Duration  2.25s (transform 5.76s, setup 0ms, import 12.58s, tests 4.06s, environment 6ms)
```

`npm run typecheck`, exit 0:
```
> web@0.1.0 typecheck
> tsc --noEmit
```

Not run (out of scope): full `npx vitest run`, `npm run build`, any DB command, the draft SQL.

## Open questions for the owner
1. F1: fix the World Advisor in this change or in a separate handoff? Should advisor requests be visible to all members?
2. F4: keep dropping the whole arc, or track arc sources and re-summarise on hide or rollback?
3. F5, F6, F7: apply the live filter to the arc planner and the hidden check to consistency reports? Accept that derived state persists after a hide?
4. Draft SQL: approve as a migration (with revokes re-asserted, optionally returning `id`)?
