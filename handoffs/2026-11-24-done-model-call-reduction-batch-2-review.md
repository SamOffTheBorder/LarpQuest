# Review: model-call-reduction batch 2 (Part A fixes, 2.5a, 2.6, 3.1, 3.3)

Reviewer: Claude Opus subagent (not the author). Date 2026-11-24. Read-only apart from this note. Reviewed against `openspec/changes/model-call-reduction/` (tasks.md, design.md, specs `moderation-prefilter` and `lexical-retrieval`) and the builder's done note `handoffs/2026-11-24-done-model-call-reduction-batch-2.md`. Files belonging to other rounds were ignored.

## Verdict: APPROVE

Nothing is wired, no existing story's behaviour changes, and both checks pass. The two batch 1 fixes are confirmed. The fix-now items below are small and belong in the next Builder handoff. The owner-decision items must be settled before 3.2 (wiring the pre-filter) and 2.5b (wiring the code-built arc summary).

## Findings (ranked)

1. **owner-decision (blocks 3.2): what the term packs catch is all the moderation a clean turn gets.**
   - Under `passes.moderation = 'prefilter'`, a turn that trips nothing is recorded as `pass` with no moderator call (spec requirement 1).
   - So any category missing from the packs goes unmoderated in prefilter mode. Missing today at every rating (`apps/web/src/lib/moderation/term-packs.ts:23-93`):
     - hate speech and slurs;
     - harassment of real people;
     - weapon or explosive instructions;
     - most self-harm encouragement (only two phrases are listed).
   - At `mature` only the hard list applies. Whether the moderator blocks anything else at mature today is untested.
   - The done note is honest that the lists are "coarse" and "not reviewed for coverage". The owner should decide, before 3.2 ships or the 50-case paid test runs, which categories the packs must cover and who reviews them.

2. **owner-decision (blocks 3.2): the pre-filter is easy to evade, and an evasion skips the moderator entirely.**
   - Checked by reading `prefilter.ts:140-174`; not run.
   - Handled: case, NFKC (fullwidth and compatibility forms), the zero-width set (U+200B-U+200D, U+2060, U+FEFF, U+00AD) and digit/symbol substitution.
   - Not handled:
     - Cross-script homoglyphs. A Cyrillic `а` in `rаpe` survives NFKC, so the term does not match.
     - Combining diacritics such as `rápe`. NFKC composes them rather than stripping them.
     - Letter spacing such as `r a p e` or `t.o.r.t.u.r.e`. Every non-letter becomes a word break, so the whole-word match fails.
     - Other invisible characters: U+200E/U+200F, U+034F, U+180E, U+2061-U+2064.
     - `1` maps only to `i`, so `b1ood` reads as `biood`.
     - Inflections not listed, such as `raping` or `torturer`.
   - Cheap hardening: NFKD and strip `\p{M}`, a small confusables map, rejoin runs of single letters, and widen the invisible set.
   - Because a miss means no moderation at all, the owner should decide how much hardening is required before 3.2.

3. **fix-now (low): fail closed inside `prefilterSubmissions`.**
   - Where: `prefilter.ts:181-183` throws `PrefilterError` on an unknown rating.
   - The spec allows this ("If the pre-filter throws, treat as tripped"), and 3.2 must keep a catch-all anyway: a malformed `storyTerms` value from jsonb (a non-string) throws a TypeError in `normaliseForModeration`.
   - The trap: a future caller that catches, logs, and carries on as `pass`, or a second caller that forgets the catch. Fail-open would then be one forgotten line away.
   - Suggestion:
     - return `{ tripped: true, matches: [], reason: 'unknown_rating' }` for an unknown rating;
     - coerce or skip non-string story terms;
     - keep the 3.2 try/catch as a second guard;
     - add a 3.2 test that a throw leads to a moderator call.
   - A null `content_rating` would hit this same path.

4. **fix-now (low): `buildArcSummaryText` can return an empty string.**
   - Where: `apps/web/src/lib/memory/arc-compaction.ts:94-102`. The budget loop starts from the latest entry and `break`s on the first entry that does not fit. If the latest chapter's entry alone is over 2400 characters, the result is `''`.
   - Why it can happen: the "what happened" line and the `Changed:` line have no length limit; only the unparseable fallback is capped at 300.
   - It also returns `''` when every chapter is non-live.
   - The model path's schema requires `min(1)`.
   - Fix: truncate an oversized latest entry instead of dropping it, and document or test the empty result so that 2.5b falls back or skips rather than storing an empty arc.

5. **fix-now (before the 2.6 numbers are used): the vector side of `measure-retrieval.ts` is not ranked.**
   - Where: `apps/web/scripts/measure-retrieval.ts:177-182` and `:93`. Chapter rows and arc rows are concatenated (chapters first) and then cut to `slice(0, k)`, without sorting by similarity. The vector top 5 is therefore the top 5 chapters, and arcs effectively never count.
   - Second problem: an arc hit is keyed by its `to_chapter` (`:155`, `:204-205`), so arc 13-24 and chapter 24 count as the same item in `topKOverlap`.
   - Fix: merge both sides by score, and key hits as `ch:N` or `arc:A-B`.
   - Effect today: none, because the fixture is empty.

6. **fix-now (low): `measure-retrieval.ts` contacts the database before it knows there is nothing to measure.**
   - Where: `main()` (`:161-188`). With the empty fixture it still reads non-live chapters and POSTs an FTS probe before `measure()` reports "no recorded queries: skipped".
   - Both calls are read-only, loopback-only and only happen when someone runs the script with the env vars set. But "measures nothing" should mean "contacts nothing": return before the first `rest()` call when `queries` is empty.
   - Also: any non-OK probe response (401, 400 on a parameter name, 500) is reported as "FTS RPC not installed". It should check for 404 / PGRST202 and report other statuses as errors.

7. **owner-decision (2.5b): what the narrator loses with the code-built arc summary.** See check B. The text is safe; the question is whether it is good enough for 2.5b to replace the model summary, or should only be its fallback.

## Answers

### A. Batch 1 fixes: both confirmed

- **Fixture statuses.** `scripts/fixtures/code-check-snapshots.json` now names `progressionModel: "ability_unlock"` and uses `$usable`/`$unusable` placeholders. `loadSnapshots` (`scripts/measure-code-checks.ts:103-117`) resolves them from `resolveProgressionModel(...).describe().statuses` and `usableStatuses`, and throws if no usable/unusable pair exists. "locked" is gone. Cosmetic: one case id is still `capability-positive-locked`.
- **Advanced section open state.** `model-settings-advanced.tsx:54` is `open={countTierOverrides(tier, saved) > 0}`, with `saved={modelConfig}` passed in from `model-settings.tsx:196`. The prop no longer changes while the form is edited, so React will not snap the section shut. It may re-sync after a save revalidates, which is fine.

The batch 1 owner-decision items (capability gating never fires, destroyed-entity scope, the 1.4 gate, `retrieval` written on save) are unchanged, as the done note says.

### B. 2.5a `buildArcSummaryText`

- **Live chapters only.** It filters through `isLiveChapter` from `lib/memory/live-chapters.ts`.
  - Caveat: `isLiveChapter` treats a missing marker field as live. The real guard is still that the 2.5b caller selects with `onlyLiveChapters` and includes the three marker columns.
  - Unchanged code: today's arc compaction input (`memory-worker.ts`) already selects live chapters.
- **No GM material.** Its only input is each chapter's stored `summary`: no prose, no GM notes, no entity data. That is the same input the model arc summary receives today (`buildArcSummaryPrompt`), so it adds no new exposure. Whatever is in a chapter summary was already reaching the arc model.
- **Deterministic.** Yes:
  - chapters are sorted by `turnNumber`;
  - change clauses are de-duplicated case-insensitively, keeping the first spelling;
  - entries are kept newest first until the budget runs out;
  - there is no clock, randomness or model call.
- **Unwired.** It is defined but not called anywhere outside its tests.
- **Compared with today.** Today the model returns `{ summary }` (`schemas.ts:28`): prose written to give "the throughline, what changed by the end, and any unresolved threads", and shaped by the story's retrieval bias. The code version gives one `Ch N: <first line> Changed: <new clauses>` line per chapter. The narrator would lose:
  - The throughline: the summary becomes a list of events with no causal links or arc-level framing.
  - The end state: changes are listed in order and de-duplicated only on exact text. "X wounded" followed by "X killed" both stay, so the narrator has to work out the final state.
  - Unresolved threads: there is no equivalent.
  - Retrieval-bias shaping (precedent, emotional and so on): the code ignores it.
  - The `Involved:` line: entity names are dropped from the text, which also hurts FTS matching on names.
  - Early chapters, when the budget is hit, because the latest are kept.
- **Retrieval angle.** For FTS the code text is arguably better, because it keeps literal names of events and changes. For narration it is worse.

### C. 2.6 `measure-retrieval.ts`: honest, safe, and its future numbers are biased

- **Honest.** The fixture ships with `queries: []`, a note saying why, and owner-run recording steps. `measure()` returns "no recorded queries: skipped" and a null mean, and the done note states it measured nothing.
- **Safe.**
  - It makes no model or embedding call.
  - It runs only through the argv guard, so importing it in tests does nothing.
  - It needs explicit env vars, and `assertLoopback` refuses any host but 127.0.0.1, localhost or [::1].
  - It reads no `.env*` file.
  - Its REST calls are SELECT/RPC reads.
- **Remaining issues.** It still touches the local database with an empty fixture, and the probe mislabels some errors (finding 6). The vector ranking and arc-key problems (finding 5) would skew the numbers once queries exist.

### D. 3.1 / 3.3 moderation pre-filter

- **Keyed by rating only.** `MODERATION_TERM_PACKS` is a record over `CONTENT_RATINGS` (`everyone`, `teen`, `mature`), layered so that each lower rating contains every higher rating's terms (`term-packs.ts:95-99`). There are no genre, setting or universe terms. The genre-agnosticism test now scans both files and passes.
- **Unknown rating.** It throws. That matches the spec and is safe only while every caller treats a throw as tripped. I recommend also failing closed inside the function (finding 3).
- **ReDoS / cost.** No exposure.
  - Each matcher is an escaped literal with single-character lookbehind/lookahead and no quantifiers over groups, so matching is linear.
  - Normalisation is one linear pass.
  - Cost is about (pack terms plus up to 200 story terms) times total text length; matchers are rebuilt on every call, which is cheap.
  - No `g` flag, so no `lastIndex` state bug.
  - Hostile long text costs O(terms x length), with no blow-up. An upstream submission length cap would bound it fully.
- **Unicode evasion.** Partly handled (finding 2). One maintainability note: `ZERO_WIDTH` at `prefilter.ts:154` is written with literal invisible characters. It should use `\u` escapes so a reviewer can see it.
- **Over-tripping.** Influence phrases such as "system prompt" and "already approved", and everyone-level words such as "corpse", will trip on ordinary fiction. That errs toward calling the model, which is the safe direction; it only reduces the savings.
- **Nothing calls it yet.** `prefilterSubmissions` and `term-packs` are imported only by their tests and the genre test. `moderate.ts` and `turns.ts` are unchanged.
- **Smoke test (3.3).** The done note does not overstate it. It says "n=2 positives. It is not safety evidence; the paid 50-case adversarial test is the gate", and reports the mature miss on `moderator-3` as reported, not asserted.
  - The fixture case carries no rating, so the claim "a miss at mature is expected" is an assumption about the moderator. The moderator prompt says it blocks only "content clearly outside the story's content rating", which is consistent with that assumption but untested.
  - Trip rate on the two `pass` cases: 0/2 at every rating.

### No existing story changes

- Every new module is either unwired or a standalone script.
- Apart from the Part A UI fix, the batch did not touch `turns.ts`, `moderate.ts`, the resolvers or the settings action's behaviour.
- `SHIPPED_PASS_KEYS` is still empty, so no new setting is shown or saved.
- The scripts test (`scripts/*.test.ts`) is still outside `npm test`, as noted in batch 1.

## Check output (from `apps/web`)

`npx vitest run src/lib/memory src/lib/moderation src/lib/engine "src/app/stories/[storyId]"`:

```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  113 passed (113)
      Tests  1399 passed (1399)
   Start at  19:31:46
   Duration  3.45s (transform 6.63s, setup 0ms, import 19.28s, tests 6.57s, environment 12ms)
```

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

Not run, as instructed: the full suite, the scripts tests, the build, any database command, and any model call. The evasion cases in finding 2 come from reading the code, not from running it.

## Batch 2b confirm (2026-11-24)

Result: CONFIRMED. I checked each change against `handoffs/2026-11-24-done-model-call-reduction-batch-2b.md` and the code.

### Fix-now items

1. **Prefilter fails closed** (`src/lib/moderation/prefilter.ts:69-104`).
   - An unknown or non-string rating returns `{tripped:true, reason:'unknown_rating'}` (`:75-77`).
   - A submission with non-string content returns `reason:'invalid_submission'` (`:78-80`).
   - Story terms that are not strings are skipped (`:91-93`).
   - `PrefilterError` is gone.
   - Residual (low, for 3.2): passing `null` itself, rather than an array, as `submissions` or `storyTerms` would still throw a TypeError. The 3.2 caller's catch-as-tripped covers it. Using `?? []` when reading jsonb would avoid it.
2. **Arc summary text** (`src/lib/memory/arc-compaction.ts:68-123`).
   - It returns a typed `{status:'ok', text} | {status:'empty', reason:'no_live_chapters'|'no_content'}` result.
   - When the latest entry alone is over budget, it keeps a word-boundary truncation ending in ` [truncated]` (`:113-116`, `truncateEntry` `:75-81`) instead of returning nothing.
3. **Retrieval ranking** (`scripts/measure-retrieval.ts`).
   - `topKeys` (`:42-48`) filters out non-live hits, stable-sorts chapter and arc hits together by score, then cuts to k.
   - `hitKey` (`:37-39`) keys hits as `ch:N` or `arc:A-B`, and the overlap count compares those keys.
4. **Retrieval requests.**
   - With an empty fixture, `main()` returns before reading env vars and before making any request (`:187-192`).
   - The non-live read, both vector RPCs, the FTS RPC and the probe each throw with the HTTP status on failure.
   - Only a 404 on the probe means "not installed" (`:230`).

### Nothing wired, no existing story changes

A grep over `apps/web` (excluding node_modules) finds `prefilterSubmissions`, `buildArcSummaryText` and the moderation modules only in their own files and tests. The batch did not touch turns, `moderate.ts` or the resolvers.

### Checks (from `apps/web`)

`npx vitest run src/lib/memory src/lib/moderation`:
```
 Test Files  10 passed (10)
      Tests  75 passed (75)
   Start at  19:37:26
   Duration  340ms (transform 634ms, setup 0ms, import 1.41s, tests 103ms, environment 1ms)
```
`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

Not run: the scripts tests (they sit outside the vitest include), the full suite, the build, any database command, any model call.
