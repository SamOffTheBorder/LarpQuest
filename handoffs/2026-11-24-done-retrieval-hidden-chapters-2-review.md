# Review: hidden-chapter retrieval fix, round 2

Reviewer: Claude Opus (author: Claude Sonnet). Reviewed against `handoffs/2026-11-24-done-retrieval-hidden-chapters-2.md` and round 1 findings in `handoffs/2026-11-24-done-retrieval-hidden-chapters-review.md`. Read-only; no code edited, nothing run apart from the two checks below. Paths are under `apps/web/src`.

## Verdict: APPROVE

All fix-now findings (F1 both ends, F2, F3) are resolved, F5/F8/F9 are done, and both checks pass. Remaining items are low-severity hardening or owner decisions, listed below.

## Re-check per finding

### F1a: advisor context (RESOLVED)

- `lib/memory/live-chapter-prose.ts` (new): `listLiveChapterProse` is `onlyLiveChapters(select turn_number, prose .eq story_id).order(turn_number asc)`; throws on error.
- `lib/engine/world-advisor.ts` `askWorldAdvisor` (l.157-217) uses `listLiveChapterProse` for every caller. There is no role branch, so a GM asking gets the same live-only set. `buildAdvisorContext` (l.113-137) applies `stripGmNotes(prose).slice(-12_000)` to the last 5 chapters.
- The context has no other chapter-derived input: canon, validation rules, entities, world ledger and recent chapters only. It does not read arc summaries or stored advisor answers.
- Test: `world-advisor-visibility.test.ts` l.104-118, with the caller as a GM. The fake's `order()` filters rows by the recorded `is()` columns, so removing `onlyLiveChapters` would let the HIDDEN, ROLLED-BACK and ARCHIVED rows through and fail the test. A positive control is present ("The hall was quiet.").

### F1b: stored answers (RESOLVED)

- `world-advisor.ts` `listWorldAdvisorRequests` l.90-111 calls `assertMember`, then `if (!(await holdsRole(storyId, userId, ['owner','gm']))) return [];` before any read of `world_advisor_requests`.
- `holdsRole` looks up the caller's own `story_members` row on the server. It uses the `userId` from the session and takes no client-supplied role.
- Test l.122-133: a player gets `[]` and `requestSelects === 0`, so the table is never read. Owner and gm get the row.

### F1: remaining player-facing path (`askWorldAdvisor` returns the fresh answer)

**Can a player ask? Yes.**
- `app/stories/[storyId]/world/page.tsx` l.62 renders `WorldAdvisorPanel` for every member.
- `world/actions.ts` `askWorldAdvisorAction` has no role check.
- `askWorldAdvisor` calls only `assertMember`.

**Is the answer built only from material that player may read? Yes, as far as the code shows.**

| Context input | Source | Player-readable? |
|---|---|---|
| Chapters | `listLiveChapterProse`, GM notes stripped | Yes: live chapters with GM notes stripped are what the reader shows players. |
| Canon | `universeVersion.canonBibleSummary ?? canonBibleRulesOnly` | Yes: comes from the public `universe_versions` row via `toUniverseVersion` (`universes.ts` l.93-111). Private canon lives in `universe_version_private` (migration 20261122000002; RLS `can_read_private_universe`, which allows only the universe owner or a story owner/GM). The advisor never reads that table. |
| Validation rules | `universeVersion.validationRules` | Yes in practice: also from the public row. `splitValidationRules` sends `visibility==='gm'` rules to `p_private_data` on create/publish (`universes.ts` l.309-336, l.363-388). `schema-editing.ts` l.205 copies the already-public `previous.validationRules`. |
| Entities | `listEntities` | Yes: any member can already read all entities, and the rows carry no GM-only fields. |
| World ledger | `stories.world_ledger` | Readable under RLS (`stories_select using (is_story_member(id))`), though no UI shows it to players. |

Notes on this path:
- **N1 (low, fix-later):** `askWorldAdvisor` passes public `validationRules` into the prompt with no defensive `visibility !== 'gm'` filter. `buildRulesReference` has that filter for non-GMs. App writes never put GM rules in the public row, but nothing in the database enforces it: no migration scrubs `visibility` from public rows, and an older or hand-edited row could carry one. A one-line filter would bring this path in line with `buildRulesReference`.
- **N2 (low, fix-later):** the visibility test mocks `getUniverseVersion` to `null` and `listEntities` to `[]`. Canon, rule and entity leakage is therefore untested. Suggested test: a public row carrying a rule with `visibility:'gm'`, plus an assertion that it does not reach a player's prompt; and an assertion that `universe_version_private` is never queried.
- **N3 (owner decision):** players can ask, which spends the story's budget, but after a reload they cannot see their own past answers (the list is owner/GM-only). The owner should either confirm that players may ask, which might then mean showing players their own requests (`requester_id = userId`), or restrict asking to owner/GM in both `askWorldAdvisorAction` and the panel.

### F2: turns recent-chapters test (RESOLVED)

- `lib/engine/turns.test.ts`: `is()` records into `_nulls` (l.244-247), `then` serves `state.recentChapterRows` filtered by `_nulls` (l.421-427), and the rows reset at l.660.
- Test l.2129-2150 checks that LIVE-PRIOR-PROSE is present and HIDDEN, ROLLED and ARCHIVED are absent from the narrator prompt. The code is `turns.ts` l.1333 `onlyLiveChapters(...)`.
- Removing the filter means no `is()` calls, so all rows are served and the test fails. Confirmed by reading.
- Caveat (cosmetic): while the rows are set, the fake serves them to any thenable chapters query, not only the recent-chapters one.

### F3: arc compaction input test (RESOLVED)

- `lib/engine/memory-worker.test.ts`: `_nulls` at l.88-90; the chapters `then` filters by `story_id` and `_nulls` at l.162-170. The fake ignores gte/lte, which is harmless here.
- Test l.316-333 seeds turns 52-55 at turn 61 and checks that LIVE-ARC-SUMMARY is in `arcPrompts[0]` and NONLIVE is absent. The code is `memory-worker.ts` l.136-141.
- Removing `onlyLiveChapters` makes the NONLIVE rows reach the prompt, so the test fails. Confirmed by reading.

### F5: arc planner (RESOLVED)

- `lib/engine/world-authoring.ts` l.507-540 `buildArcPlannerContext` uses `listLiveChapterProse`, with GM notes still stripped (`.slice(-8_000)`).
- Test in `world-authoring.test.ts` l.484-498, with a fake that honours `is()`.

### F8: test hygiene and header (RESOLVED)

- `lib/memory/retrieval.test.ts`: a `beforeEach` (l.151-155) resets `nonLiveTurns`, `chapterMatches` and `arcMatches`.
- `lib/memory/live-chapters.ts` header (l.1-13) lists every user accurately, including chapter-revision.ts and the image/video paths. It also notes that search, share-links and export have their own filters. `isLiveChapter` is now in use.

### F9: image and video paths (RESOLVED, no regression)

Each path now selects `hidden_at, archived_at, rolled_back_at` and gates on `isLiveChapter`. Hidden-chapter behaviour is unchanged for a hidden row:

| File | Select | Gate | Behaviour (same as approved yesterday for hidden) |
|---|---|---|---|
| `lib/engine/image-prompts.ts` | l.166 | l.180 | returns null (skip) |
| `lib/engine/chapter-illustration.ts` | l.205 | l.207 | throws |
| `app/stories/[storyId]/illustration-actions.ts` | l.40 | l.43 | same "This chapter is hidden..." error |
| `inngest/functions/generate-chapter-video.ts` | l.60 | l.77 | returns `{ hidden: true }` |

The existing hidden tests still pass: `image-prompts.test.ts` l.435-470, `illustration-actions.test.ts` l.29 and `generate-chapter-video.test.ts` l.18.

- **N4 (low):** no archived or rolled-back test cases were added for these four paths.
- **N5 (cosmetic):** archived and rolled-back chapters get the "hidden" message and the `hidden: true` flag.

## Owner decisions carried forward

1. N3 above: whether players may ask the World Advisor, and see their own answers.
2. F4: arc taint, and re-summarising arc summaries that are already written.
3. F6: entity changes and armed beats that come from a hidden chapter.
4. F7: the validation report is readable by any member.
5. Draft SQL `openspec/changes/model-call-reduction/drafts/match_summaries_live_only.sql`: not applied. The round 1 suggestion stands: re-assert the revoke lines and optionally return `id`. Not run.
6. Advisor answers and arc summaries already stored that quote hidden material stay in the database. Access is now owner/GM-only, but the content is not scrubbed.

## Checks (from apps/web)

```
npx vitest run src/lib/memory src/lib/engine "src/app/stories/[storyId]"
EXIT=0
 Test Files  105 passed (105)
      Tests  1295 passed (1295)
   Duration  3.25s

npm run typecheck
EXIT=0
> web@0.1.0 typecheck
> tsc --noEmit
(no errors)
```

The full-suite result in the done note (204 files, 2609 passed, 1 skipped) was not re-run by the reviewer.
