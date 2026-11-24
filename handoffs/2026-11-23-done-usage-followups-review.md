# Done note: usage follow-ups review

**By:** Codex, Reviewer  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-reviewer-usage-followups.md`

## Result

Done: the scoped behavior and tests satisfy the six Manager decisions; no blocking findings. Historical file continuity has the evidence limit described below.

What this change does: cost strings must use unsigned decimal notation, with an optional fraction and exponent. Baseline authorization failures become not-found responses. Tests cover the accounting rows, error outcomes, recorder waits, and baseline budget attribution.

## What was done

- Read both follow-up briefs, the Builder's done note, the prior gateway review including Re-review 1, and the unlogged-model-calls review.
- Read the complete gateway diff against HEAD, the relevant implementation and tests, the baseline page diff and tests, baseline generation, membership, and connected dependencies. Consulted the installed Next.js `not-found.md` documentation.
- Ran the requested tests and typecheck, plus a read-only Node probe using the regex extracted from the current source.
- Wrote only this note. No source/test edits, temporary mutations, claim-board changes, or log append: the handoff explicitly authorizes only the review note.

## Cost-string table

`gateway.ts:129-132` tests the trimmed string against `^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$`, converts it with `Number`, and then requires a finite non-negative number at line 137. Digits are ASCII `0-9`. There must be at least one integer digit; a fraction requires digits after the dot. Exponents allow `e` or `E`, an optional exponent sign, and one or more digits. Leading zeros are allowed. A leading mantissa sign is forbidden. Trimming uses JavaScript `trim()` whitespace semantics.

All rows below were run through a Node probe using that extracted regex and the same conversion/finite check. All agree with decision 1 together with its requirement to preserve existing finite-number handling.

| String input | Recorded cost | Explanation |
|---|---:|---|
| `"0.04"` | 0.04 | Decimal |
| `" 0.04 "` | 0.04 | Trimmed decimal |
| `"1e-3"` | 0.001 | Signed exponent allowed |
| `"1E3"` | 1000 | Uppercase exponent allowed |
| `".5"` | 0 | Missing integer digits |
| `"5."` | 0 | Missing fraction digits |
| `"0.04abc"` | 0 | Whole-string match fails |
| `"-1"` | 0 | Leading sign forbidden |
| `"+1"` | 0 | Leading sign forbidden |
| `"Infinity"` | 0 | Not decimal grammar |
| `"NaN"` | 0 | Not decimal grammar |
| `"0x10"` | 0 | Hexadecimal forbidden |
| `"0b11"` | 0 | Binary forbidden |
| `"0o7"` | 0 | Octal forbidden |
| `""` | 0 | No digits |
| `"   "` | 0 | Empty after trimming |
| `"1e999"` | 0 | Grammar passes; numeric result is infinite |
| `"1_000"` | 0 | Separator forbidden |
| `"１２"` | 0 | Full-width digits forbidden |
| 10,000 copies of `9` | 0 | Grammar passes; overflows to infinity |
| 9,999 zeros followed by `1` | 1 | Grammar passes; finite despite string length |

A “10,000-digit string” does not uniquely determine its numeric value: leading zeros matter. There is no string-length cap. Very small decimal exponents can underflow to zero, and normal JavaScript rounding applies, as before.

The regex has no nested ambiguous repetitions or overlapping alternatives. Integer, fraction, and exponent digit runs are separated by distinct delimiters, so hostile suffixes require linear scanning/backtracking rather than catastrophic backtracking. Probe results: 100,001-character integer-plus-junk rejected in 0.13 ms; 200,002-character fraction-plus-junk in 0.25 ms; 200,003-character exponent-plus-junk in 0.24 ms. These are local observations, not a performance guarantee.

## Gateway continuity and scope

The current file SHA-256 is `b84b383987d3ee56e35fae034b2bdc52c62a33a2796c15675df8311a8ebe6d10`. The supplied accepted SHA-256 is `5f267866f44eb7cdc796fd83781fb5e8b67cdb8df1d98b79f093c41fc60a2306`.

The full HEAD diff contains earlier accounting fixes, evaluation hooks/routing options, and per-attempt budget checking. It is not a follow-up-only diff. The current cost-string restriction is the only follow-up gateway change described by the Builder; numeric costs still pass the same `typeof`, finite, and non-negative checks. Token counts still accept only finite non-negative numbers, floor fractions, reject strings, and use the same nullish OpenRouter/Ollama field precedence. The helper still bounds failure recording to 2,000 ms, swallows recorder rejection, and clears its timer; successes and invalid-schema attempts still directly await the recorder. These match the prior review's accepted description.

I found no additional unexplained behavior change attributable to this follow-up. I cannot establish that every other byte equals the accepted file: its hash alone cannot supply the file, and HEAD is older. Two plausible old-cost-expression reconstructions were hashed only in memory; neither matched the accepted hash, so neither is treated as historical evidence. No file was edited. The baseline page diff consists solely of the error import and type-specific not-found branch. The gateway test diff also contains previously added tests; the workspace contains extensive concurrent unrelated changes, whose authorship cannot be assigned from status alone.

## Baseline page

- `page.tsx:44-46` catches errors from `generateBaseline` and maps only `instanceof InsufficientRoleError` to not-found. Every other generation error still follows the unchanged message/fallback/Back-link branch. The earlier story-lookup error behavior is unchanged.
- Non-members fail `getStory` through `StoryNotFoundError` before generation. `requireRole` also throws `InsufficientRoleError` for absent membership, covering removal between the initial story lookup and generation.
- Owners still pass the first-line `requireRole(..., ['owner'])` in `baseline.ts:46` and reach the unchanged successful comparison markup. This was checked by reading the page and the owner-success engine test; the new page test file has no successful-owner rendering test.
- The catch covers the whole generation function, so it would also map an `InsufficientRoleError` originating later inside that function. In the current call graph the authorization check is the relevant source; API-key resolution, budget/usage implementations, and turn-mode dispatch do not throw that class. No current misclassification found.
- `notFound()` throws. If called inside a protected `try`, that try's catch can intercept it. Here both not-found calls occur inside catch blocks, not their protected try bodies. Neither sibling later try/catch encloses the earlier catch, and a catch does not catch exceptions thrown from itself. The new not-found exception therefore escapes to Next.js. Async `params` are awaited correctly.

## Tests and sensitivity

T1 (`gateway.test.ts:1019-1041`): all decision-2 samples are present. Each sample runs through embedding success/error and narration success/error, asserting one request, one recorded row, role, model, both token fields, cost and success flag. Both error paths assert error class and exact message: `EmbeddingError` for embedding, the generic `Error` currently returned for narration HTTP 400. Octal, missing values, and fractional numeric tokens are extra coverage.

Actual numeric `NaN` and infinity reach `normalizeUsage` through the embedding success fixture, whose mocked `json()` returns the original object. The other three paths serialize those values to JSON null, correctly documented by the Builder. Thus actual non-finite numbers are exercised through a gateway path, although not separately transported through every JSON path. All other decision-2 values reach each of the four paths. The extra reviewer edge cases (`1E3`, `.5`, `5.`, overflow, separators, full-width digits and long strings) are probe coverage, not committed table tests.

T2: pending-recorder tests at lines 978-994 and recorder-rejection tests at 995-1010 now assert role, model, tokens, cost and failed status. Embedding rejection coverage also exists at 949-953. Midstream rows preserve 9/2/0.04; transport/malformed-body failures expect zeros. The tests do not add an assertion for `usedFallbackModel`, which was not requested by decision 3.

Sensitivity was assessed by reasoning; no temporary edits were made:

- The three success tests at 1043-1057 hold a recorder promise pending, assert that the gateway remains unsettled, then explicitly resolve or reject it. Removing the await breaks the pending assertion or rejection identity assertion. Replacing the direct await with `recordFailedUsage` swallows the deliberately rejected recorder and therefore fails the rejection identity assertion. They do not wait beyond 2,000 ms on the resolve branch, so that branch alone would not detect a timeout helper; the rejection branch detects the current helper substitution.
- The invalid-schema test at 1058-1069 keeps the recorder pending for 2,100 ms, checks the caller is still pending, then rejects the recorder and requires that exact error and only one fetch. Routing through the bounded helper allows a retry after 2,000 ms; it will violate the one-fetch assertion and/or the final error assertion. Dropping the await also permits retry and fails. Its initial `settled` flag observes rejection only, but the final assertions still detect the specified regression.
- Baseline test lines 34-35 assert both `createBudgetGuard('story', 'user')` and identity of the object passed to narration. This closes the prior missing-attribution assertion.
- The three page tests assert non-owner not-found, non-member not-found without generation, and continued rendering of an ordinary generation error.

## Checks

| Check | Result | Real output |
|---|---|---|
| Three scoped files with `npm test -- --configLoader native --pool threads` and quoted literal page path | Pass, exit 0 | `Test Files 3 passed (3)`; `Tests 90 passed (90)`; duration 2.97 s |
| Full `npm test -- --configLoader native --pool threads` | Pass, exit 0 | `Test Files 167 passed (167)`; `Tests 2121 passed (2121)`; duration 11.23 s |
| `npm run typecheck` | Pass, exit 0 | `> tsc --noEmit`; no diagnostics |
| Source-derived regex/number probe | Pass, exit 0 | Table and hostile-string outputs above |
| Read-only git diff/status and SHA-256 | Completed | Continuity limits above |

The suite totals exceed the Builder's 166 files / 2106 tests in this concurrently edited tree. I did not attribute that difference to this follow-up.

## Failed or skipped

- First scoped invocation used backslash-escaped brackets in the page filter. Vitest ran only the two engine/gateway files: `2 passed`, `87 passed`, exit 0. Corrected the filter, ran the page alone (`1 passed`, `3 passed`), then all three together with the totals above.
- One exploratory `rg` command used a nonexistent `turn-modes/` directory and an `.mdx` documentation suffix; it returned exit 1 with “The system cannot find the file specified.” Corrected both paths and read the `.ts` and `.md` files.
- Historical byte identity could not be established, as explained above. No final test or typecheck failed.
- No source mutation tests, build, dev server, database command, model call, network call, dependency change, git mutation or deployment was performed. No independent rerun of the Builder's before-fix demonstrations; they remain reported evidence from its note.

## Questions for the owner

None.

## Review

**Reviewer:** Codex, dispatched Reviewer lane, separate from the Builder session named in the handoff.

No fix-now or owner-decision code findings in this scope. The historical continuity limit is not proof of an out-of-scope edit.

## Next

Manager to record closure against the six decisions. No implementation follow-up required by this review.

**Verdict: APPROVE**
