# Done note: dice Phase B3d chapter roll log review

**By:** Codex, Reviewer lane (GPT-6-based runtime; the requested model override is not independently visible)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-phase-b3d-chapter-roll-log.md`

## Result

Done. **Verdict: APPROVE** for the scoped implementation. No fix-now or owner-decision findings; browser verification remains outstanding.

## What was done

What this change does: Each displayed chapter gets the stored rolls associated with its turn. The server applies the reader's membership role and builds the accepted safe view before rendering a read-only log.

- Read the Builder brief, eight binding decisions, Builder result, accepted B3a re-review, relevant dice spec/design/task, project/shared rules, scoped source/tests, callers of the chapter projection, and installed Next.js documentation.
- Reviewed authorization, query limits, projection, chapter mapping, client boundaries, and regression assertions using the ponytail-review skill. No Graphify index exists; creating one would exceed this handoff's read-only scope.
- Only this review note was written. Source, tests, specs, migrations, status board and history log were not edited. The claim is recorded here because the dispatch expressly limits writes to this review note: B3d Reviewer, read-only source review and requested local checks, completed/returned to Manager. Builder claim remains for Manager close.

## Checks

All commands below ran from `apps/web` against the existing installed dependencies. No database, build, dev-server, model or network command was run.

| Check from handoff | Result | Actual output |
|---|---|---|
| `npx vitest run "src/app/stories/[storyId]" src/components src/lib/engine/dice.test.ts src/lib/engine/chapters.test.ts --configLoader native --pool threads` | pass, exit 0 | `Test Files 29 passed (29)`; `Tests 248 passed (248)`; start `20:22:57`; duration `1.17s`. |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 159 passed (159)`; `Tests 2006 passed (2006)`; start `20:23:08`; duration `5.07s`. |
| `npm run typecheck` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics. |
| Existing functions in `dice.ts` unchanged | pass, read-only comparison | Parsed the Builder dispatch log's initial complete file read (`item_10`), removed only the current additive grouped-read block in memory, normalized line endings: `dice.ts current minus additive grouped-read block equals builder initial read: True`. This covers the adjacent export functions too. |
| Shared member-name behavior | pass, source comparison | Prior inline expression was `Object.fromEntries((args.members ?? []).map(m => [m.userId, m.username || m.role]))`; helper plus caller fallback produces the same output. |
| Constraint 1 / binding decision 8 | pass, source/search | Own `rg` search for model/check/stat/tier/grade/audience tokens found none in the new chapter files or name helper. Inspected the additive service block, chapter projection and page wiring: no such dispatch literals. Existing service/tests/turn-panel literals predate this addition; this is not a claim that those entire files contain none. |

The concurrent jobs caused no requested check failure, so no one-minute rerun was needed. Larger suite totals than the Builder's are consistent with concurrent test additions.

## Review

**Reviewer:** Codex, independent Reviewer lane; Builder author is identified by the Manager as Codex on `gpt-6.1-terra`.

No ranked fix-now or owner-decision findings. The following answers distinguish inspected behavior from tested behavior.

1. **Grouped read and authorization.** `dice.ts:144-167` creates the service client, calls `viewerRole` once, then validates/deduplicates every supplied turn UUID. There is no roll query before membership; an empty list performs only the membership read. Invalid UUIDs become typed `invalid` errors through `safely`. Every roll, event and override query includes `eq('story_id', storyId)`. Turn IDs and roll IDs are batched at 100, and each query uses `created_at`, then unique `id`, with 100-row ranges. `exportPages` stops on a short page, including an extra empty page after an exact multiple. This is stable paging for the stored published-turn data; it is not a transaction snapshot guarantee during concurrent maintenance.

   Visible override IDs use `projectRoll(r, role, [], []).kind === 'receipt'`. This is logically identical to `listDiceRolls`'s `!roll.hidden || roll.hidden_audience === 'all_members' || privileged(role)`, because that is precisely the inverse of `projectRoll`'s hidden branch. The final projection again receives the real role. Rolls remain ordered within each turn across pages/roll batches. A turn is queried in one deduplicated turn batch. The baseline comparison above establishes that existing functions were not changed.

2. **Foreign turns.** The loader is an ordinary server-only function, not a server action. The page supplies turn IDs from its member-gated `listChapters` result; URL/search inputs do not choose them. A server caller can supply another story's valid turn UUID, but the conjunction of the story filter and requested turn filter returns no rolls for it. There is no additional turn lookup, and no authority is inferred from possession of the ID. Events and overrides have their own story filters as well.

3. **Additive Chapter field.** `chapters.ts:8,44,61` adds nullable `turnId` from `chapters.turn_id`, selected explicitly; missing/null legacy values normalize to null. The diff changes no chapter visibility, ordering or other projected field. `listChapters` already returns all nonarchived rows allowed to that member (including hidden rows for owner/GM), with no application pagination; the existing database response cap is unchanged. `toChapter` also serves archive and hide/unhide results, which now have the additive field. Inspected callers do not serialize whole Chapter objects into browser props or exports: story/archive pages select UI fields, consistency uses chapter IDs to load reports, advisor/arc-planner contexts select turn number and prose, and moderation actions discard the service result. Story exports use their separate database projection; account export does not export Chapter objects. A visible chapter's turn identifier does not grant additional access.

4. **Safe browser projection and names.** `chapter-dice-data.ts:7-15` invokes the grouped service once, then maps each nonempty chapter result through the accepted `rollView`. `dice-roll-view.ts` constructs hidden/full values and nested audit records field by field; no service receipt/event/override is spread into output. Full authorized mechanics are intentionally displayed; hidden mechanics/config/objective and arbitrary extra service fields are excluded. `dice-member-names.ts:3-4` uses username or membership role, and the view falls back to `Member` for absent actors. Raw actor IDs are not used as display fallbacks. The turn panel retains its previous names and default empty-log behavior.

5. **Read-only log and empty chapters.** `page.tsx:312` passes only `rolls` to `DiceRollLog`, with no override renderer or reveal ID. The log has no roll request, action import, form or button of its own. A full receipt can display the historical words `Override to ...`; that text is audit, not a control. Its face paragraph gets no animation class without a matching reveal ID. The stylesheet still contains the reveal definition, which does not animate any element by itself. The loader omits empty results and null-turn chapters; the page's `chapterDice.has(chapter.id)` guard suppresses the entire section and heading. No optional log prop was needed.

6. **Chapter association.** Every chapter already returned by the page's chapter read is passed to the loader, including a GM-visible hidden/rolled-back chapter, without a second visibility rule. Results are looked up by that chapter's turn ID and then stored by chapter ID. Null-turn chapters supply no query ID. `getLiveTurn` excludes published turns (`turns.ts:285-300`); publication writes the chapter and published status in the publication operation. Under that normal invariant the current turn panel's rolls cannot also belong to a displayed chapter. Rolled-back entity effects do not reopen that published turn. No new archive behavior is introduced.

7. **Server/client boundary.** The loader and name helper import `server-only`. `chapter-reader.tsx` is a client component with no import of either or of the service. The page creates the log inside server-rendered children of `ChapterReader`. `DiceRollLog` has no client directive; its service type import is erased. This nesting is explicitly supported by installed Next.js **16.4.6**, `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`, especially “Interleaving Server and Client Components” and the module-graph explanation. Its existing use from DiceControls also remains valid as client-rendered code. No callback is sent from the server chapter log across that boundary.

8. **Read cost.** These counts are for the new grouped dice read, not the whole story page. Fifty chapter turns with fifty rolls, fewer than 100 events and fewer than 100 visible overrides use four reads: membership, rolls, events, overrides. All-hidden player rolls skip the override read, giving three. The service does not issue one query per chapter.

   “300 chapters and 2,000 rolls” alone does not determine an exact count: distribution among the three 100-turn groups, visible rolls and audit-chain lengths matter. Define `P(n) = floor(n / 100) + 1`. The exact count is one membership read, plus `P(roll_count)` for each turn batch, plus `P(event_count)` for each nonempty roll batch, plus `P(override_count)` for each roll batch containing any visible roll. For example, 700/700/600 rolls across the three turn groups, all visible, one event per roll and no overrides give **84 reads**: 1 membership + 23 roll pages + 40 event pages + 20 empty override reads. A 667/667/666 split under the same assumptions gives **82**: 1 + 21 + 39 + 21. More override events/chains add pages. Queries grow by bounded batches and audit volume, not an unqualified constant independent of story size. The page already loads the complete chapter list at once.

9. **Tests that detect the requested regressions (read, not mutated by this review).**

   | Regression | Detection and limit |
   |---|---|
   | Project everyone as owner | `dice.test.ts:74`, `groups three turns in stable order and respects each member projection`: player expects `['receipt', 'hidden']` and absence of `PLANTED_SECRET`. Both fail with owner projection. |
   | Project everyone as spectator | Same test's owner case expects two receipts and the planted secret. Builder reports having run and restored this mutation; this review did not repeat it. |
   | Read overrides for all rolls | Same test inspects override query `roll_id` filters and rejects hidden roll `b`. |
   | Drop a story filter | **No direct regression fixture** for the grouped read: its rows all belong to the requested story. Inspected production filters are correct. Existing authorization tests do not substitute for a foreign-story fixture on each new query. |
   | Spread the receipt into loader props | `chapter-dice-data.test.ts:7`, `maps nonempty receipts to safe chapter views and omits empty chapters`, plants `HIDDEN_SECRET`, `FULL_SECRET` and `EVENT_SECRET` and rejects them and `actorId` in serialized output. This catches a spread carrying those fields; it is not an exact allowlist assertion for every possible future field. |
   | Show a roll under the empty neighboring chapter | `chapter-dice-page.test.ts:40`, `renders a read-only log under only its chapter`, requires the log in c1 and no heading in c2. The loader fixture separately pins its one nonempty chapter key and requested turn IDs. **Swapping two different nonempty chapter roll lists is not directly tested**, since neither fixture has two populated groups. Current mapping is correct by inspection. |
   | Chapter override control | The page test rejects `<form`, `<button` and `Override to` in its chapter markup, but supplies **only a hidden roll**. An accidental `renderOverride` callback would not execute on that fixture, so **full-receipt-only override controls are not directly covered** there. The actual page passes no callback. |

   The pagination test reads 201 rolls at a 100-row mock cap and checks ordered IDs exactly once; it does not exercise more than 100 turn IDs or paged audit chains. Membership refusal and empty-list query behavior are tested; exact membership-before-roll query ordering is confirmed in source rather than asserted as a sequence. These are stated coverage limits, not claims of demonstrated production defects.

10. **Task 3.3.** The tick accurately records implemented chapter wiring and reuse of the accepted log, provided it is not read as completed browser acceptance. This job covers chapter turn association, safe props, read-only display and retrieval of stored results on refresh. Accepted B3a covers original/effective grades, public audit, immediate accessible result text, stored-face reveal, reduced-motion CSS and uncertain-request replay/reconciliation. Static log tests assert the accessible live-region text, reduced-motion rule and absence of reveal class for old rolls. Actual animation, screen-reader announcements, hydration and reload interactions need a browser; task 3.6/browser acceptance remains separate. There is no roll-generation path in the chapter loader/render, so chapter refresh only reads stored rolls.

## Failed or skipped

- No requested test/typecheck failed. No mutation, database, build, browser, screen-reader, live-write or paid-generation check was run.
- OpenSpec validation was not rerun: it is in the Builder's checks, not the review command scope. Builder reports it passed; this review read the relevant artifacts and tick.
- One documentation lookup used a nonexistent `.mdx` path and returned `The system cannot find the file specified`; located and read the installed `.md` guide instead.
- An initial read-only log-comparison script hit `JSONDecodeError: Expecting value: line 1 column 1 (char 0)` on a non-JSON log line. Reran with non-JSON lines skipped; the comparison then passed. One exploratory migration glob returned `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; a directory-scoped `rg` search found the publication statements. None of these changed files or invalidated the requested passing checks.
- Full receipt/hidden role UI, real database paging, chapter search/navigation after hydration, rolled-back/hidden badge placement, readable audit names/times, absent chapter controls/animation, reduced motion and assistive-technology behavior remain browser/Manager verification. The tests mock ChapterReader and database boundaries.
- Shared-template history-log append and shared status-table claim update were skipped because the narrower review scope says to write only this review note. Manager can record close/claim release from this return.

## Questions for the owner

None. No gate was cleared and no promotion was performed.

## Next

Manager may accept the scoped B3d implementation and record closure. Retain browser verification as outstanding; optional follow-up tests can cover foreign-story rows, two populated chapter groups, full-receipt controls, and audit/turn-ID batch boundaries without changing the accepted behavior.

**Verdict: APPROVE.**
