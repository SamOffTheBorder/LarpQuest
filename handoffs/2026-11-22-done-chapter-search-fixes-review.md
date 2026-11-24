# Done note: chapter-search-fixes-review

**By:** Codex B, Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-chapter-search-fixes.md`

## Result

Done: the re-review is complete; F1 and F4 close, while F2 and F3 need the corrections below. **CHANGES NEEDED**.

## What was done

- [x] Read the shared/project rules, previous review, Builder brief and done notes, relevant build-plan/spec sections, changed search files and callers, SQL definitions and regression test.
- [x] Independently ran the required web checks and additional source-level probes without modifying implementation, spec or migration files.
- [x] Reviewed migration equivalence, callable readers, debounce/counter lifecycle, entity parity, environment isolation and HTML safety.
- Wrote only this done note and evidence under `handoffs/`; appended the required history entry. No database commands, build, commits, deletes, paid calls or live writes.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test` with `OLLAMA_KEEP_ALIVE=5m` | fail, exit 1 | `failed to load config from ...apps/web/vitest.config.mts`; `[plugin externalize-deps] Error: spawn EPERM`. Full output: `handoffs/logs/2026-11-22-search-review-npm-test.log`. |
| `npm test -- --configLoader native --pool threads`, same environment | pass, exit 0 | `Test Files 112 passed (112)`; `Tests 1099 passed (1099)`; `Duration 2.88s`. Full output: `handoffs/logs/2026-11-22-search-review-tests-native.log`. |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`, no diagnostics. `handoffs/logs/2026-11-22-search-review-typecheck.log`. |
| Scoped ESLint, prior file list plus gateway test | pass, exit 0 | No diagnostics; `handoffs/logs/2026-11-22-search-review-eslint.log` is empty. Exact command below. |
| Migration comparison | pass | Programmatic comparison: `Migration identical after removing new filters: true`. Signature, return type, function attributes, body, membership guard and revoke/grant match the lifecycle definition after removing exactly the two added predicates. `handoffs/logs/2026-11-22-search-review-probes.log`. |
| Additional rendered-text parity probes | mixed | Double encoding, emphasis, escaped references, removed GM notes and inline HTML examples agree. Image alt text and mixed-case names disagree; see findings. Same probes log. Used the installed TypeScript transpiler and Next bundled HTML parser, without adding source tests. |
| Reader counter/timer probe | fail for counter; pass for cancellation | Mocked hook/effect harness executing the transpiled reader and actual scheduler: `Stable hook dependencies; initial query=harbor, current=1, total=2, scans=1, cleanups=0`; `Changed query=tide, current=1, total=2, scans=1, cleanups=1, pending timers=1`; `After simulated unmount: pending timers=0`. `handoffs/logs/2026-11-22-search-review-counter-probe.log`. This is a focused lifecycle probe, not a browser walkthrough. |
| SQL application/RLS/advisors | skipped by this reviewer | Handoff prohibits database commands. Manager supplied prior evidence: old function failed with `expected one visible chapter, got 3`; migrated function passed; RLS/append-only coverage and local advisors passed. This reviewer did not independently execute those checks. |
| Production build | skipped | Explicit handoff prohibition. |
| Authenticated browser walkthrough | skipped | No authenticated browser session exercised. Arrival scrolling, popstate and real DOM cleanup assessed statically; runtime layout/scroll behavior remains unverified. |

Scoped ESLint command, from `apps/web`:

```powershell
npx eslint src/lib/search src/lib/engine/search.ts src/lib/engine/search.test.ts 'src/app/api/stories/[storyId]/chapter-search' 'src/app/stories/[storyId]/chapter-reader.tsx' 'src/app/stories/[storyId]/chapter-nav.tsx' 'src/app/stories/[storyId]/search/page.tsx' src/lib/ai/gateway.test.ts
```

## Failed or skipped

Default Vitest startup failed with the real `spawn EPERM` output above; the native-loader full suite passed. Additional probes exposed the findings below despite the passing suite. Build, database execution and browser walkthrough were skipped as recorded above. Two exploratory `rg` calls using Windows path globs produced `The filename, directory name, or volume label syntax is incorrect. (os error 123)`; subsequent directory searches with `-g` and direct reads supplied the needed evidence. Graphify has no existing `graphify-out/graph.json`; generating a graph was outside the handoff's write scope, so review used direct source inspection.

## Questions for the owner

- None. The accepted limitation for other named entities, such as `&copy;`, does not require reopening for these fixes.

## Review

**Reviewer:** Codex B, independent reviewer of the dispatched Builder output. No implementation edits made.

**Verdict: CHANGES NEEDED**

1. **P2 — fix-now: invalidate the match counter when a new query is pending.** `apps/web/src/app/stories/[storyId]/chapter-reader.tsx:95` and `:110`. Cleanup removes the previous marks and empties `groups`, but a nonempty replacement query leaves `counter` untouched until its delayed scan. Reproduction: settle `harbor` with two matches, then type `tide`; for 300 ms (or throughout continued typing) the input shows `tide`, no marks exist, and the navigator still says `Match 1 of 2` with enabled navigation buttons. Root cause: the counter has no query identity and resets only on scan completion or the empty-query timer. Expose only a counter belonging to the current normalized query, or reset/invalidate it when input/history changes while keeping scanning debounced and lint satisfied. Add coverage of the counter during the pending interval; the pure scheduler tests do not cover this integration.

2. **P2 — fix-now: handle image tokens before recursively decoding their children.** `apps/web/src/lib/search/narrative.ts:8` (intended image exception at `:17`). Source `![alt &amp;](https://example.com/x)` extracts `alt &`, but `renderNarrativeMarkdown` emits `<p>alt &amp;amp;</p>`, whose rendered text is `alt &amp;`. The reader therefore highlights `amp` once while the server counts zero. Numeric references in alt text have the same root cause. Marked image tokens contain a `tokens` array, so the generic recursion returns before the image-specific literal-text branch. Mirror the renderer's escaped `token.text` behavior before recursion and add image-alt parity coverage for supported named/numeric references. This uses the approved six-name set and does not require a full entity library.

3. **P3 — fix-now: preserve HTML entity name case semantics.** `apps/web/src/lib/search/narrative.ts:31`–`:32`. The case-insensitive regex and lowercase lookup decode invalid spellings that HTML leaves literal. Source `Case &Amp; &Nbsp; &AMP;` extracts normalized `Case & &`, while rendered text is `Case &Amp; &Nbsp; &`. Searching `Amp` or `Nbsp` consequently yields different literal counts. Root cause: all case variants are treated as supported aliases. Match only explicitly supported HTML spellings (and any deliberately supported valid uppercase aliases); keep other spellings literal as documented. Add mixed-case preservation fixtures; numeric hex handling can remain case-insensitive independently.

### Answers to the Manager's review questions

- **F1 migration:** closed. Exactly one new definition, identical apart from `hidden_at` and `rolled_back_at` predicates. The same `(uuid, text)` signature replaces the existing function rather than creating an overload; migration history contains no other `search_story` signature. Replacement retains ownership/ACLs and the explicit revoke/grant lines retain the intended caller roles. No tables are created, so no new RLS policy is required. The SQL regression invokes whichever function is installed and would fail with two visible matches if any one visibility predicate were dropped, provided it is run after the later migration. It is a separate SQL check, not part of `npm test`.
- **Other SQL readers:** grep evidence is in `handoffs/logs/2026-11-22-search-review-sql-readers.log`. Found no additional member-callable function/view returning chapter prose/search-vector snippets. `match_chapter_summaries` returns summaries but revokes execution from public/anon/authenticated. Existing direct `chapters` SELECT remains membership-only (`supabase/migrations/20260812000004_chapters.sql:34`–`:35`), so a member can still directly read restricted rows. The moderation migration explicitly documents hiding as application display filtering (`20260825000001_moderation_report_queue.sql:41`–`:48`); F1 fixes search visibility, not database confidentiality. This is pre-existing and outside the approved F1 patch.
- **F2 debounce:** scanning is delayed by the shared 300 ms constant after initial arrival, and empty normalized input calls cleanup without scanning. The input updates immediately. First mount with a nonempty query runs synchronously, selects the anchored chapter's first match and scrolls the chapter to its top. Popstate restores query/anchor, scrolls immediately and reselects after a changed query's delayed scan; anchor-only history can select existing groups. Effect cleanup removes marks and cancels pending scans/empty-counter timers. The counter issue above remains. No browser confirmation is claimed.
- **F3 parity:** original code-literal decoding error is closed for code spans/fences. Existing fixtures cover prose, code, links and tables for the approved entity set. Additional double-encoded `&amp;amp;`, emphasized `&amp; &#65;`, escaped references and GM-note removal probes agree. GM asides lack `data-search-prose` and are excluded from highlighting. Remaining discrepancies are findings 2 and 3. The documented `&copy;` limitation is accepted within the handoff scope.
- **F4 gateway:** closed. Fixed expectation now injects `ollamaKeepAlive: '30m'`; the added test resets modules, stubs `OLLAMA_KEEP_ALIVE=17m`, omits the dependency and asserts the outgoing value, restoring the environment in `finally`. Full suite passes with the outer shell set to `5m`. `git diff` confirms no changes to `gateway.ts` or `env.ts`.
- **Safety:** no new HTML injection path found. Highlights use DOM text nodes and `mark.textContent`; Search renders snippet/query/prose fragments as React text. Existing narrative renderer still escapes raw HTML and restricts links. Entity extraction returns text and does not inject markup.

## Next

Manager should hand findings 1–3 back to the Builder with regression coverage, then request independent re-review. Keep database confidentiality outside this bounded search fix unless separately scoped. Browser walkthrough remains pending; no gate or promotion was cleared.

## Re-review 2

**By:** Codex B, Reviewer (GPT-6)  **Date:** 2026-11-22  **Brief:** Manager's re-review 2 dispatch; Builder's `Fix round 2` section in `handoffs/2026-11-22-done-chapter-search-fixes.md`.

**Verdict: APPROVE**

All three findings are closed. No new fix-now or owner-decision findings in the reviewed changes. This verdict supersedes the earlier CHANGES NEEDED verdict for those findings; it does not claim a browser walkthrough or authorize promotion.

### Finding disposition

1. **Closed — pending and returning-query counters.** `apps/web/src/app/stories/[storyId]/chapter-reader.tsx:60` resets counter ownership on input changes; `:70` applies the same reset on popstate. `apps/web/src/lib/search/debounce.ts:5` returns zero counts for a different normalized query. Persisting that zero counter under the replacement query prevents old counts reappearing when the reader returns to the earlier query before a scan. The reader exposes the guarded counter and gates keyboard navigation at `chapter-reader.tsx:113`–`:114`; navigator buttons remain disabled when the visible total is zero at `chapter-nav.tsx:204`–`:205`. Regression coverage is at `apps/web/src/lib/search/debounce.test.ts:29`. Independently reproduced using the actual transpiled reader and scheduler with mocked hooks/highlighting: arrival `harbor` has `current=2,total=2`; changing to `tide` leaves `current=0,total=0` at 299 ms with no active mocked marks; returning to `harbor` also stays `0/0` until its new scan. The canceled `tide` scan never executes. The next completed `harbor` scan restores `2/2`. Navigation during the pending interval produces no scroll.

2. **Closed — image-alt named/numeric references.** `apps/web/src/lib/search/narrative.ts:7` returns the image token's literal text before generic recursion at `:9`, matching the renderer's escaped alt text. Coverage is at `apps/web/src/lib/search/text.test.ts:106`. Independent probes confirm exact normalized rendered-text and literal-count parity for `![alt &amp;](https://example.com/x)` and alt text containing `&#65;`, `&#x4A;`, `&#X4a;`, `&amp;amp;`, emphasis syntax, `&Amp;`, `&AMP;` and `&Nbsp;`. The original named-reference reproduction now exposes `alt &amp;` on both sides with one `amp` match; the numeric reproduction preserves literal reference text and one `65` match on both sides.

3. **Closed — entity-name case semantics.** `apps/web/src/lib/search/narrative.ts:22` enumerates supported spellings, and `:32`–`:34` match names case-sensitively while allowing either hexadecimal prefix case independently. Coverage is at `apps/web/src/lib/search/text.test.ts:107`. Independent reproduction of `Case &Amp; &Nbsp; &AMP;` now yields `Case &Amp; &Nbsp; &` on both sides, with one `amp` and one `nbsp` literal match. Additional probes preserve `&APOS;`/`&NBSP;`, decode valid `LT`/`GT`/`QUOT` aliases and lowercase supported names, and decode `&#X4a;` to `J`. The accepted unsupported-name limitation remains unchanged.

### Regression assessment

- **Arrival with query and anchor:** the reader still schedules the first nonempty pass immediately (`chapter-reader.tsx:101`, `debounce.ts:15`), selects the target chapter's match (`chapter-reader.tsx:93`–`:97`) and scrolls that chapter to its top (`:98`). The lifecycle probe mounted with `?q=harbor#chapter-12`, selected logical match 2 of 2 without a timer, and recorded `{id:'chapter-12',block:'start'}`.
- **Popstate:** the probe restored `?q=tide#chapter-1`, immediately exposed zero counts, cleaned up preceding mocked highlights and scrolled to chapter 1, then selected its match after the debounced scan. An anchor-only restore to `#chapter-12` selected match 2 of 3 without another scan. The `scannedQuery.current === restored` guard at `chapter-reader.tsx:76` avoids selecting groups from a different query.
- **Cleanup and cancellation:** query changes and unmount still call cancellation and the scan's cleanup (`chapter-reader.tsx:106`–`:109`). The probe verified cleanup callbacks for all three completed scans; clearing schedules no scan; unmount removes the popstate listener and cancels a pending scan, with no subsequent scan after advancing time. A same-normalized-query whitespace edit retains existing marks and creates no timer because the effect depends on `normalizedQuery` (`:111`). The existing text-node mark creation/unwrapping in `lib/search/highlight.ts` remains intact on inspection.
- **Safety and scope:** no new markup sink or dependency is introduced. Image/entity extraction still returns text; highlighting uses DOM text nodes; navigator snippets/controls do not interpret query text as markup. Fixes remain within the identified reader/search helpers and tests; no broader review was needed.

### Independent checks and evidence

| Check | Result | Real output / evidence |
|---|---|---|
| Full suite: `npm test -- --configLoader native --pool threads`, with shell `OLLAMA_KEEP_ALIVE=5m` | pass, exit 0 | `Test Files 113 passed (113)`; `Tests 1106 passed (1106)`; `Duration 3.12s`. `handoffs/logs/2026-11-22-search-review2-tests.log`. |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`; no diagnostics. `handoffs/logs/2026-11-22-search-review2-typecheck.log`. |
| Scoped ESLint, exact command recorded earlier in this note | pass, exit 0 | No diagnostics. `handoffs/logs/2026-11-22-search-review2-eslint.log` is empty. Includes `src/lib/search`, reader/nav, endpoint, engine search files, Search page and gateway test. |
| Independent reproductions and lifecycle probes | pass, exit 0 | Nine rendered-text/count fixtures plus arrival, pending/returning query, normalized-query edit, changed-query/anchor-only popstate, clear and unmount scenarios. Output ends `ALL REVIEWER PROBES PASSED`. Script: `handoffs/logs/2026-11-22-search-review2-probes.cjs`; output: `handoffs/logs/2026-11-22-search-review2-probes.log`. Run from `apps/web`: `node ../../handoffs/logs/2026-11-22-search-review2-probes.cjs`. |

### Failed or skipped; practical limits

No executed check failed in re-review 2. No source or spec edits, build, database commands, deletes or promotion were performed. Authenticated browser walkthrough remains skipped: the lifecycle harness executes the reader and scheduler with mocked React hooks, timers, chapters and highlighting; its cleanup assertions establish callback/cancellation behavior, not real DOM mutation or layout. Entity probes use the installed Next HTML parser with the previously documented `pre` substitution, plus source inspection of renderer/highlighter behavior. These limits do not leave any of the three scoped reproductions unresolved.

### Owner questions and next step

Owner questions: none. Manager can close the three findings and continue its acceptance process; retain the browser walkthrough as the already-recorded outstanding manual verification.
