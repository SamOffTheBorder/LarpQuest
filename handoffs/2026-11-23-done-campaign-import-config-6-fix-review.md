# Review: campaign import job 6 fix

Reviewer: Claude Opus (subagent). Author under review: Claude Sonnet builder. Date: 2026-11-23.
Reviewed against `2026-11-23-builder-campaign-import-config-6-fix.md` and the builder's note `2026-11-23-done-campaign-import-config-6-fix.md`. Read-only: no edits, no database, model, network or build step, no git writes, no `.env*` read.

## Verdict

**REQUEST CHANGES**: one small fix-now item. Acceptance item 2 is not met at `universes.ts:161`, and the builder's note says it is fixed. The fix-now item that blocked the import (contextPolicy) is correct and tested. Nothing found means the data stored by tonight's import is wrong (see "Effect on tonight's import").

## Ranked findings

| # | Location | Finding | Mark |
|---|---|---|---|
| 1 | `apps/web/src/lib/engine/universes.ts:161` | The summarizer line still differs from HEAD. The working tree has the em dash followed by a stray U+009D control character (bytes `E2 80 94 C2 9D`). HEAD (line 113) has only `E2 80 94`. So the line was only partly restored: the invisible C1 control character left over from the double encoding is still there. The builder's note reports this line as restored. This line is in `CANON_RULES_ONLY_SYSTEM_PROMPT`, so it reaches the model in every rules-only compression call. To fix it, delete the one `U+009D` character after the em dash on line 161. | fix-now (one character) |
| 2 | `apps/web/src/lib/engine/universes.ts:23,24,30,40,48,170,291,347,409` | The same defect is still present in comments only (mojibake that `grep` can see, each containing U+009D). The builder declared these out of scope, which matches the handoff ("this line only"). No runtime effect. | owner-decision (a later cleanup job) |
| 3 | `apps/web/src/lib/import/campaign-importer-configured.ts:100` | Missing space in `},createUsageRecorder(`. Cosmetic. | later |
| 4 | `campaign-importer-configured.ts:95-99` | `contextPolicy` comes after `...options`, so it overrides any policy in the config options. That matches the Manager's choice of a fixed `summary`. If a config-driven policy is wanted later, this order must change. | owner-decision (later) |

## Acceptance items

1. **contextPolicy: met.**
   - `campaign-importer-configured.ts:12` imports `DEFAULT_CONTEXT_POLICY` from `@/lib/memory/schemas`. That is the same constant `universes.ts:14` uses, so the builder's choice of source is right.
   - `:99` passes `{ ...DEFAULT_CONTEXT_POLICY, canon_compression: 'summary' }`.
   - `createUniverse` accepts it (`contextPolicySchema.optional()`, `universes.ts:46`), uses it at `:310` and writes it to `p_context_policy` at `:322`.
   - The test at `campaign-importer-configured.test.ts:157-162` asserts the exact object at the mocked `createUniverse`. Without the line, `input.contextPolicy` would be undefined and the test would fail, so it is a real guard. I did not re-run the "fails before" step (no edits allowed).
2. **Garbled characters: partly met.**
   - All 14 `campaign-importer.ts` lines the builder listed (4, 11, 18, 53, 60, 139, 146, 164, 170, 224, 230, 338, 344, 401) match a line at HEAD exactly, CR stripped.
   - The file has 0 mojibake sequences and no non-ASCII characters other than em dashes.
   - `universes.ts:161` fails (finding 1).
   - "universes.ts touched at line 161 only" cannot be shown by `git diff`, which mixes in earlier uncommitted work (164 lines changed). I found no sign that this job edited any other line of that file.
3. **Canary, private section last in its file: met.**
   - The fixture `rules/last.md` (`test.ts:93-97`) ends with `### GM-private` and then `lastSectionSecret`, with no trailing newline.
   - `lastSection` is in `SECRETS` (`:77`), so the existing loop (`:145-148`) asserts it is absent from every public sink and present in the private bible.
4. **Missing space: met.** The review's line 418 was stale. `scripts/run-import.ts:70` now reads `|| phase === 'locality'`, and no `||` without a space next to it remains in the file.

## Effect on tonight's import

- **Stored data is not wrong** on account of this job. Finding 1 is an invisible control character inside the rules-only compression prompt. It was already garbled before this job, so it has been in every rules-only compression call. It may make that compression very slightly worse, but it does not corrupt any stored field. With `summary` as the policy, the stored rules-only variant is not what prompts use.
- **I cannot tell from code whether tonight's run happened before or after the contextPolicy line landed.** The Manager should check the stored row:
  - `universe_versions.context_policy.canon_compression` must be `'summary'`. If it is `'full'`, the run predates the fix: the universe needs a new version and a repin (write review, finding 1).
  - The public and private `canon_bible_summary` must be non-null (write review, finding 4). If either is null, prompts fall back to verbatim canon.

## Command output (from `apps/web`)

`npx vitest run src/lib/import`:

```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  23 passed (23)
      Tests  286 passed (286)
   Start at  02:57:10
   Duration  5.89s (transform 1.96s, setup 0ms, import 4.77s, tests 6.94s, environment 2ms)
```

(The builder reported 263 tests. The count has grown since, presumably from other work running in parallel. All pass.)

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit

typecheck exit 0
```

`grep -i -n "hunter\|naruto" apps/web/src/lib/import/campaign-importer-configured.ts`: no output, exit 1.

Byte check of the summarizer line (`cat -A`):

```
HEAD:  113:    'bible M-bM-^@M-^T what is possible, impossible, or has a defined cost. Omit lore,',$
WORK:  161:    'bible M-bM-^@M-^TM-BM-^] what is possible, impossible, or has a defined cost. Omit lore,',$
```

Mojibake counts (`â€|Ã|Â`), working tree vs HEAD: `campaign-importer.ts` 0/0, `run-import.ts` 0/0, configured importer and its test 0/0, `universes.ts` 9/0 (comment lines from finding 2; line 161 contains only U+009D, which this pattern does not match).
