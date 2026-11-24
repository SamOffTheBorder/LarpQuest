# Done note: dice Phase B3c exports review

**By:** Codex, Reviewer lane (independent of Builder)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-phase-b3c-exports.md`

## Result
Done: independent review completed; CHANGES NEEDED for incomplete large account exports and the failing export regression test after the concurrent helper rewrite.

What this change does: story exports append each exported chapter's dice log using spectator visibility, regardless of requester. Account exports add the user's requested rolls and authored overrides, reducing former-story rolls to supplied inputs.

## What was done
- Read the shared/project instructions, Builder handoff including replacement decision 2, Builder done note, design D6 and amendments, dice-resolution requirements and task 3.5.
- Traced the dice projection, both new reads, all three story renderers, account export, authentication and callers, shared text helpers, tests, account-deletion documentation and local API row limit.
- Ran the three required checks, including one full-suite/typecheck rerun for concurrent changes and a final focused run to establish the current export failure.
- Wrote only this review note. No source, tests, specs, migrations, STATUS or history log were edited. The handoff's narrower instruction to write only this note takes precedence over the template's log append instruction.

| Review claim | Scope | State |
|---|---|---|
| dice Phase B3c exports review | Read-only review and this done note; no implementation claim | Completed and returned to Manager |

## Review
**Reviewer:** Codex Reviewer, a separate run from the Builder. No implementation or self-approval performed.

### Must fix

1. **Account dice history silently stops at the API row cap** — **P2, fix-now** (`apps/web/src/lib/engine/dice.ts:151`, `:160`; `supabase/config.toml:13`).
   - **What this is:** The two new account queries read all requested rolls and authored overrides in one response each.
   - **Problem/root cause:** Neither query pages its results; the configured API maximum is 1,000 rows. A user with 1,001 rolls receives only the oldest 1,000 while the account export reports success. This is reachable within the existing limit: 20 free rolls on each of 51 turns is 1,020 rolls. The override query independently loses records above the same cap. The mock database has no response cap, so existing tests cannot detect this.
   - **Fix:** Page these new histories using stable ordering (time plus ID), preserving actor filters and the existing projection. Add a bounded-page regression proving all pages are included. Include membership reads in that completeness check if they remain a separate list.
   - **If skipped:** A self-service export silently omits the user's retained dice data. This finding is established by code/config inspection; no real database probe was authorized or run.

2. **The export safety test is red after the shared helper changed** — **P2, fix-now** (`apps/web/src/lib/engine/export.test.ts:171`; `apps/web/src/components/dice-roll-view.ts:26`; integration at `apps/web/src/lib/engine/export.ts:79`).
   - **What this is:** The export test asserts exact receipt fragments from the old shared text helper.
   - **Problem/root cause:** During this review the concurrent turn-panel rewrite added timestamps and changed override formatting. The test now expects `1d20. Faces: 4...` but gets `1d20. now. Faces: 4...`; it fails before reaching its planted-secret absence assertions at line 174. The initial focused run was green before this change; the final focused run and both full runs establish the current red state. This is an integration/test failure, not evidence of a hidden-result leak.
   - **Fix:** Coordinate with the turn-panel fix round, complete the export fixtures with real event/override times and actors, and update the expected public text while retaining whole-output secret checks and owner/player parity. Verify the helper's final audit shape rather than weakening the assertion to make it green.
   - **If skipped:** The required acceptance check remains failing and cannot provide a successful privacy regression result on the final shared tree.

### Coverage follow-up for the Manager

`apps/web/src/lib/engine/export.test.ts:200` and `:208` exercise PDF/EPUB only with no rolls and assert completion/type. No existing test fails if those renderers omit or separately format dice, or later bypass sanitization. Add content-level tests with visible, hidden, hidden-overridden and all-members-audience fixtures for these outputs when addressing the export tests. This is a real security regression coverage gap; inspection of today's shared rendering path does not replace those checks.

## Answers to the handoff questions

1. **Story visibility and authorization.** `listDiceRollsForStoryExport` queries rolls by both story and turn (dice.ts:138), events/overrides by story and roll IDs (:140-142), and calls the existing `projectRoll` with literal spectator role (:143). It fetches overrides only for rolls visible to ordinary members. The projection's hidden branch (:67) returns only ID, creation time and public events. A hidden GM-only roll renders `Hidden roll` plus its public audit; an override reason is public, its replacement grade is absent. Hidden `all_members` rolls receive full receipts, including their grades/override chain. The text helper renders notation, ordered faces, modifier source/contribution, total, optional hits/target/difficulty and original/effective grades.

   `readExportableChapters` appends that same text once before any format branching (export.ts:77-80). Markdown uses those chapters at :216, PDF consumes `chapter.prose` at :109, EPUB escapes it as XHTML at :152. Neither PDF nor EPUB reads dice independently. `requestExport` checks membership at :184, before creating the job or reading chapters. The server action derives user ID from `requireUser`. All-member list/download authorization is unchanged (:262 and :300).

   Production search finds only export.ts calling the actor-less dice read. There are two internal entry paths: the checked export job and the exported `renderStoryMarkdown(storyId)` helper (:86), which itself has no membership check. The latter currently has only test callers; it is not an exposed route/action. Thus the read is not literally reachable only from the job at module level, but no current unguarded external caller was found. Preserve that caller boundary if the helper is reused.

   Existing export selects only story title and chapter turn ID/number/prose; it excludes hidden/archived/rolled-back chapters and does not read private canon, GM-only rules or notes. No new genre/model branching was added. This cannot prove arbitrary authored prose contains no secrets.

2. **Chapter matching.** Only filtered chapter rows trigger dice reads, using their exact non-null turn ID. Rolls for rolled-back, hidden or archived chapters therefore do not enter a story export. A roll with null turn ID cannot match a chapter's non-null turn ID; a null-turn chapter gets no dice section. Turns without exported chapters are never queried. No fallback matching by denormalized turn number occurs. These are code-traced results: the export mock's `is()` is a no-op and explicitly filters only rollback, so hidden/archive cases are not actually covered by that mock test.

3. **Account scope and supplied inputs.** Roll reads filter `requested_by = actorId` and authored overrides filter `created_by = actorId`. Current membership is first listed by user ID, then `projectStored` rechecks current membership/role for every current-member roll before calling the same projection. A demoted GM receives a hidden marker for a GM-only roll they previously requested; this matches `getDiceRoll`/`listDiceRolls` in the app. Another member's separate roll is absent; other members' public override events on the user's own visible receipt can legitimately remain part of that receipt.

   The no-membership branch returns exactly story ID/time and either notation or check key/objective, without faces, totals, target, grades or modifiers. Separately exported overrides retain the user's supplied replacement outcome/reason, as expressly authorized by decision 3. Existing submissions are likewise filtered by user ID independently of current story membership (account-export.ts:93-96).

   For **currently implemented writers**, a configured roll's objective is the requester's input: the action reads the form objective, `configuredDiceCheck` parses it, and passes `request.objective` to `p_objective` (dice.ts:275). It does not copy another member's submission text; `submissionId` supplies only a relationship. The RPC stores that supplied objective and requester together. Free rolls have no objective. Future automatic roll writers are not implemented here and must recheck this provenance assumption before using the former-member exception; the table alone does not establish textual authorship.

   The only production caller of `requestAccountExport` is the account GET route; route.ts:12-14 calls `requireUser()` and passes `user.id`. The route accepts no target user argument. `requireUser` validates the session through `auth.getUser()`. The engine function and additive dice read trust their internal caller's actor ID; neither is independently a public endpoint. No cross-account external caller was found.

4. **Text helpers and concurrent rewrite.** The helper's only import is `import type { DiceReceipt }`; it has no `use client`, React, hooks, DOM or runtime engine import. Importing it into the server export does not pull browser code into that module. At the start of review it dropped actor/time audit data. The concurrently rewritten version now maps event and override times/actors and formats those in `rollText`. It still uses only projected data and does not reconstruct hidden grades.

   Export currently calls `rollView(roll)` without the new name map, so actors display as generic `Member` even when the projection carries an actor ID. After the fix round, recheck actor attribution, timestamps, duplicate event/override wording, hidden-event text and absence of hidden grades across every format. If identifiable audit authors are required in exports, supply safe names or an agreed identifier rather than leaving every author as `Member`. This review does not approve the in-progress turn-panel rewrite.

5. **No dice baseline.** The exact-string test covers only Markdown, through `renderStoryMarkdown`, not all formats or byte equality of uploaded files. PDF/EPUB have smoke tests only. By inspection the refactor uses the same filtered/order-preserved chapter array and Markdown heading/join expression; when there are no rolls, `dice` is empty and prose is unchanged. It removes a redundant second chapter read from the job path. PDF metadata can itself make raw byte equality unsuitable without normalization. No prior-commit binary comparison was performed; none was supplied.

6. **Cost.** For 50 chapters whose turns each have visible dice, story export has 155 database operations: membership, job insert, story read, chapter read, 150 batched dice reads, job update. Storage upload is additional, not a database query. Empty turns need one dice query; all-hidden GM-only turns need two. There is no per-roll database query on this story path. For the handoff's 50-chapter case this is acceptable within the stated design, although it is not a measured production latency result.

   **There is a per-roll query path in the account export:** each current-member roll calls `projectStored` (membership + events + visible overrides), so the dice portion costs up to `3 + 3N` reads for N visible own rolls, in addition to the account module's existing seven reads. Promise.all starts those roll projections together. This is outside the Builder's story-specific batching acceptance and should be considered when fixing pagination; the new history read should not be treated as a handful of permanently small rows.

7. **What the tests would catch** (inferred from assertions, no Reviewer mutations):

| Fault | Existing regression | Limit |
|---|---|---|
| Story uses requester's privileged role | `renders the same safe receipts for owner and player exports` (export.test.ts:160) | Owner/player equality and planted secrets catch this once F2 is green; currently fails earlier on formatting. |
| Export read hardcodes privileged projection | `matches spectator projections for plain, overridden, hidden and hidden overridden rolls` (dice.test.ts:293) | Compares export read to spectator list; does not independently mutation-test the shared projection. |
| Account omits roll actor filter | `exports only own rolls, current role projections, left-story inputs and own overrides` (dice.test.ts:302) | Inserts another actor's roll and asserts exact returned array. |
| Former member gets result fields | Same dice.test.ts:302 | Exact former-story object detects extra stored fields; `not.toContain('faces')` adds a check. |
| Hidden projection branch bypassed | `projects hidden roll and public reason for %s`, spectator/player cases (dice.test.ts); and the story planted-secret test after F2 | Builder reports having run this mutation; Reviewer did not repeat it because source edits are forbidden. Parity-only test :293 could pass if both paths share the same broken projection. |
| PDF/EPUB formats dice differently or drops it | **None** | Existing tests check status/path/type with no dice content. |

   Additional limits: account-export.test.ts mocks the dice service and does not assert which actor argument it receives; the exact dice service test supplies the stronger isolation check. It seeds only the user's override, so removal of the override author filter is not guarded with a second author's override. Story export tests do not include a stored hidden `all_members` roll, although the existing normal-read projection test and the new read's condition support that behavior by inspection. Mock databases do not enforce the 1,000-row cap.

8. **Task 3.5.** It is ticked at tasks.md:27 and the implementation exists. It should not be treated as accepted/closed while F1/F2 and the final format-security regression evidence are outstanding. No checkmark was changed by this review. Raw Realtime publication was not independently queried: database commands are prohibited; Builder/Manager evidence is recorded, not reverified here.

## Checks
All commands ran from `apps/web`.

| Check | Result | Real output/evidence |
|---|---|---|
| Focused initial: `npx vitest run src/lib/engine/dice.test.ts src/lib/engine/export.test.ts src/lib/engine/account-export.test.ts --configLoader native --pool threads` | pass | `Test Files 3 passed (3)`; `Tests 66 passed (66)`; exit 0, start 20:08:26. |
| Full suite initial: `npm test -- --configLoader native --pool threads` | fail | `Test Files 3 failed \| 149 passed (152)`; `Tests 11 failed \| 1907 passed (1918)`; exit 1, start 20:08:43. |
| Full suite rerun, same command | fail | `Test Files 3 failed \| 149 passed (152)`; `Tests 11 failed \| 1907 passed (1918)`; exit 1, start 20:09:20. Same failure groups below. |
| Typecheck initial: `npm run typecheck` | fail | Exit 1; TS2345 in dice-controls.tsx:27 and TS2307 missing dice-settings/dice-settings-data modules in settings/page.tsx:9-10, quoted below. |
| Typecheck rerun, same command | pass | `> tsc --noEmit`; exit 0. |
| Focused final, same command as initial | fail | `Test Files 1 failed \| 2 passed (3)`; `Tests 1 failed \| 65 passed (66)`; exit 1, start 20:09:39; export safety-text assertion, F2. |
| Builds, database/RLS/Realtime, UI, network/model calls, mutations | skipped | Forbidden/outside review handoff; no new tests or source mutations performed. |

## Failed or skipped
Full-suite failures, identical on both runs:

- Export integration: `src/lib/engine/export.test.ts:171`, `AssertionError: expected '# The Long Road\n\n## Chapter 1\n\nIt…' to contain '1d20. Faces: 4. Total: 4. Target: 12.…'`. Actual receipt: `1d20. now. Faces: 4. Total: 4. Target: 12. Original grade: failure`. Actual override fragments: `Effective grade: success. Member: success: Public reason` and `Hidden roll. Member: Hidden reason`. This is F2, affected by the concurrent shared helper.
- Concurrent turn-panel work: six failures in `src/components/dice-roll-log.test.ts` (four role cases, existing-roll animation, ungraded receipt). All show `TypeError: Cannot read properties of undefined (reading 'map')` at `src/components/dice-roll-view.ts:8:30` (`roll.events.map`). Tests at lines 10, 15 and 18 supply old/incomplete receipt fixtures.
- Concurrent turn-panel work: four failures in `src/app/stories/[storyId]/dice-actions.test.ts` (player/spectator/null authorization and invalid input). Actual `pre_refused`, expected `refused`, at lines 20, 21 and 36. Left untouched as instructed.

Initial typecheck diagnostics (resolved on the required rerun):

```text
src/app/stories/[storyId]/dice-controls.tsx(27,33): error TS2345: Argument of type '"unknown" | "ok" | "refused" | "pre_refused"' is not assignable to parameter of type '"unknown" | "ok" | "refused"'.
  Type '"pre_refused"' is not assignable to type '"unknown" | "ok" | "refused"'.
src/app/stories/[storyId]/settings/page.tsx(9,30): error TS2307: Cannot find module '@/app/stories/[storyId]/dice-settings' or its corresponding type declarations.
src/app/stories/[storyId]/settings/page.tsx(10,34): error TS2307: Cannot find module '@/app/stories/[storyId]/dice-settings-data' or its corresponding type declarations.
```

No source edits, database commands, builds, dev server, paid/network/model calls, deletes, git mutations or secret file reads were performed. No graph artifact exists; graph generation was not run because this handoff authorizes only the review note as a write. Build/spec validation and Builder mutation claims were read as evidence, not rerun or represented as Reviewer passes.

## Questions for the owner
- None blocking for the owner. Manager can dispatch the bounded pagination and export-test follow-up. Audit-author display should be resolved alongside the already-running helper fix, without changing export download permissions.

## Next
Manager: hand off F1 and F2, add PDF/EPUB content-level privacy assertions, then request independent re-review after the concurrent helper/test changes settle. Recheck task 3.5 acceptance and retain all existing download/membership rules. Do not promote on the earlier Builder green run alone.

**Verdict: CHANGES NEEDED.**

## Re-review 1

**By:** Codex, Reviewer lane  **Date:** 2026-11-22  **Brief:** `handoffs/2026-11-22-builder-dice-phase-b3c-round2.md`; Builder evidence: Round 2 in `handoffs/2026-11-22-done-dice-phase-b3c-exports.md`.

**Result:** Done. Both findings and the coverage follow-up are CLOSED. Task 3.5 can be accepted by the Manager under the six binding decisions. No source, tests, task checkmarks or other project files were edited; only this section was appended.

### Finding disposition

| Prior item | State | Current evidence |
|---|---|---|
| F1: account history stopped at the API cap | **CLOSED** | `apps/web/src/lib/engine/dice.ts:134` implements 100-row pages; rolls at :192, memberships at :193 and authored overrides at :201 all use it. `dice.test.ts:364` checks 201 rows across three pages, exact order and multiplicity, including memberships needed for projection. |
| F2: export safety test failed after the shared helper changed | **CLOSED** | Real actor/time fixtures at `apps/web/src/lib/engine/export.test.ts:169`, shared public/secret assertions at :180, owner/player parity at :194. The focused run passes all 72 tests. Whole-output planted-secret assertions are retained and extended. |
| PDF/EPUB content-level privacy coverage follow-up | **CLOSED** | `apps/web/src/lib/engine/export.test.ts:244` intercepts real PDFKit text calls while invoking the original writer; :255 opens the actual uploaded EPUB bytes and reads chapter XHTML. Both call the same public-content and secret-absence assertions at :180. |
| Follow-up: excluded chapters and ineffective mock `is()` | **CLOSED** | `apps/web/src/lib/engine/export.test.ts:42` now records `is` filters; :79 applies those filters to chapter rows. The case at :261 supplies dice on rolled-back, hidden and archived chapters and asserts no excluded prose, dice or dice section. |
| Follow-up: audit actor/time integration after panel fix | **CLOSED** | `apps/web/src/lib/engine/export.ts:81` reads member names in pages once per export; :87 uses username or role. :94 passes those names and an absolute UTC formatter. Assertions at `export.test.ts:186` cover named and unnamed actors and UTC conversion. |

### Binding decisions and edge cases

**1. Paging keeps the security boundary and terminates.** `dice.ts:192` retains `requested_by = actorId`; :193 retains `user_id = actorId`; :201 retains `created_by = actorId`. Current-member rolls still call `projectStored` at :199, which reads the current role and uses the same `projectRoll`. The former-member branch at :197 still emits only story/time and supplied notation or check key/objective. It does not emit result fields.

Rolls, overrides and events order by `(created_at, id)`; IDs are unique. Memberships order by `(joined_at, story_id)` with a fixed user filter; `(story_id, user_id)` is the table's primary key (`supabase/migrations/20260812000001_stories_and_members.sql:30`), so this also supplies a unique tie-breaker. Name pages order by user ID within a fixed story, likewise unique. Ordering by a column omitted from the result projection does not remove that query ordering.

`exportPages` increases the offset by 100 and returns when the response contains fewer than 100 rows (`dice.ts:136-140`). An exact multiple requires one final empty page; empty histories terminate on the first read. Errors throw instead of looping. There is no artificial history cutoff. Continuous creation fast enough to keep every requested page full could prolong the operation; finite or normally growing histories terminate. The 100-row requests are below the configured 1,000-row API limit. The fake response cap is 100, not a smaller cap than the requested page size; it nevertheless reproduces the original unpaged truncation and exercises three pages.

Story export reads also page rolls at :174 and events/visible overrides at :180 and :182, with roll-ID batches of 100. There is no demonstrated global bound on member count, so 20 rolls per actor does not prove a turn fits within 1,000 rows. `dice.test.ts:376` covers 201 rolls plus 201 events/overrides for one roll, proving the batch and audit-page paths. It remains spectator projection at :184.

**Concurrent writes: this is an ordered best-effort export, not a database snapshot.** For an unchanged result set every row is read once. Ordinary new rolls appended after the cursor do not cause an existing row to be skipped; depending on timing, newly created rows may or may not be included. Offset paging can repeat a row if an insert sorts before an already-read boundary, including a transaction that started earlier but commits late. Such a newly committed row can itself fall behind the boundary and be absent. A deletion before the boundary can skip a surviving row: after reading rows 1-100, deleting row 1 makes the next offset of 100 begin at the original row 102. Dice rows are append-only except story purge, so that skip requires a concurrent lifecycle deletion rather than an ordinary roll append. Membership removal can also shift membership pages; a skipped membership causes the corresponding retained roll to use the conservative input-only branch, rather than exposing protected data.

This limitation matters if someone expects a point-in-time archival snapshot during concurrent story deletion or membership changes. That stronger guarantee is not in the Manager's six decisions. I do not require keyset paging to close F1: there is no row-cap loss for the ordinary stable-history export, and no evidence of an existing retained row being lost by a normal forward append. The Builder explicitly reports the consistency limitation. A keyset would cost compound cursor state and `(time > lastTime OR (time = lastTime AND id > lastId))` predicates on the roll/audit queries, a separate joined-time/story-ID cursor for memberships, and tests for boundary inserts/deletes; no new dependency is needed. It prevents offset shifts from deletions and avoids repeating prior rows, but does not include late commits behind its cursor or provide cross-query snapshot consistency. A true snapshot would need a separate database read/transaction design. Neither upgrade is silently claimed here.

**2. Public output and requester parity remain tested.** `export.test.ts:180` requires visible receipts, effective grade/public reason, hidden markers, hidden override reason and a stored `all_members` receipt. It searches the entire supplied text for planted hidden faces, totals, targets, original grades, objectives and replacement grade. The owner and player Markdown files must still match byte-for-byte. `dice.test.ts:342` also retains the spectator projection comparison; the original actor-isolation/former-member test remains at :351.

**3. Times are absolute UTC; the page default is unchanged.** `export.ts:94` explicitly calls `new Date(time).toISOString()` for rendered dice timestamps. Fixtures have `-06:00` offsets and tests require their converted `...18:00:00.000Z` etc. values (`export.test.ts:186-191`), with no `now` or `minutes ago`. This covers roll creation, override and public-event times in the file. The JSON account export continues returning database timestamptz strings, not relative phrases.

The helper's optional argument defaults to identity (`components/dice-roll-view.ts:26`); only timestamp slots call it (:27-30). Omitting it preserves the strings the page already receives. `DiceRollLog` still calls `rollText(roll)` without the formatter (`components/dice-roll-log.tsx:7`) and renders its visible `<time>` values directly. There is no browser-only import. I verified default behavior by reading the identity callback and page caller, plus the passing component suite; there is no dedicated formatter unit-test file. The export integration tests exercise the non-default callback through all three formats.

**4. Member names do not fall back to raw IDs.** `export.ts:81-89` loads story members and profiles in batches, once for all chapter rolls; there is no new query per roll for names. It applies `username || role`, matching `dice-panel-data.ts:22` through `dice-member-names.ts:4`. Missing or former identities fall back to `Member` in `components/dice-roll-view.ts:7`; no branch displays the raw ID. Tests assert `Alice`, unnamed-member `player`, and absence of the planted `unnamed` ID. A user's actual chosen username is not scrubbed merely because it resembles an identifier; the fallback implementation itself never returns the ID.

**5. Format coverage reaches the real rendering paths.** The PDF test is a writer-boundary test, not a PDF parser: its spy saves `text` arguments, calls `original.apply(this, args)`, restores the spy in `finally`, requires a completed real export, and applies the shared privacy assertions to the collected text. This is the PDF boundary explicitly permitted by Manager decision 5; it does not claim to inspect compressed PDF bytes or visual layout. The EPUB test uses `JSZip.loadAsync` on uploaded bytes and reads `OEBPS/chapter-1.xhtml`, so it tests generated archive content. Both would fail if the hidden projection leaked: hidden markers are required and hidden numeric/string sentinels are forbidden. The Builder records an actual hidden-branch mutation with three failed format tests and byte-for-byte restoration. I read that evidence and confirmed the assertions; I did not mutate source in this read-only review.

The exclusion test now uses effective null filters for rollback, hidden and archived chapters. Production filtering is unchanged at `export.ts:64-66`, before dice reads at :77. The exclusion assertion is Markdown-level, but all three formats still consume this same filtered chapter array; PDF/EPUB do not independently read chapters or dice. The no-roll exact-output regression still passes for Markdown. It does not establish PDF binary identity.

**6. Visibility and downloads are unchanged.** `dice.ts:70` retains the protected hidden branch; story export projects literal spectator role at :184 and queries override payloads only for visible IDs at :181-182. The new paging queries retain story/turn or story/roll-ID bounds. `export.ts:199`, :282 and :312 still require membership for request, list and download respectively; none gates download on the requester. The actor-less read's current production caller remains the export module. The previously documented internal `renderStoryMarkdown` helper has no new public caller or route. Account export remains reached through the authenticated account-owner route (`app/settings/account/export/route.ts:12-14`).

### Checks run

All three required commands ran from `apps/web` against the current shared tree:

| Check | Result | Actual output |
|---|---|---|
| `npx vitest run src/lib/engine/dice.test.ts src/lib/engine/export.test.ts src/lib/engine/account-export.test.ts --configLoader native --pool threads` | PASS, exit 0 | `Test Files 3 passed (3)`; `Tests 72 passed (72)`; start 20:17:27. |
| `npm test -- --configLoader native --pool threads` | PASS, exit 0 | `Test Files 156 passed (156)`; `Tests 1952 passed (1952)`; start 20:17:56. |
| `npm run typecheck` | PASS, exit 0 | `> tsc --noEmit`; no diagnostics. |

No required check failed, so no failure rerun was needed. A final read observed the concurrent additive chapter read inserted ahead of the export reads, shifting their line numbers; references above reflect that insertion. Its new read is outside this review. The panel now delegates its unchanged username-or-role mapping to dice-member-names.ts, which I also read. The higher test total than the Builder's 1,945 reflects the concurrently changing shared tree; no chapter/gateway failure was encountered. Exploratory reads found no standalone `dice-roll-view.test.ts`; actual helper coverage is in `dice-roll-log.test.ts` and export tests. Two rg searches initially used unsupported literal Windows globs; the relevant searches were repeated with rg `-g` filtering. These were read-command diagnostics, not application test failures.

No database, build, dev-server, UI, network/model, deletion, source mutation or git mutation commands were run. OpenSpec validity and Builder mutation results were read from the Builder note, not rerun or presented as Reviewer passes. Existing account per-roll projection cost remains as previously reported; paging does not make it a batched or transactional export. Extremely long per-roll audit chains still use the existing app projection reads, outside the two paged top-level account histories; this review does not claim a redesign of that existing projection.

**Owner questions:** None. **Task 3.5:** Can be accepted by the Manager; this review does not authorize deployment or alter the task file.

APPROVE
