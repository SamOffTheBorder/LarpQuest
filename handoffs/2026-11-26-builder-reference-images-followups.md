# Handoff: reference images importer, two small follow-ups

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The round 2 review approved `--images` with two owner-decision findings: `handoffs/2026-11-25-done-reference-images-images-folder-round2-review.md`, findings 1 and 2, plus the edge case under finding 3. Read those sections. The owner told the Manager to settle open questions; the decisions below are the Manager's.

## Files

- `apps/web/scripts/import-reference-images.mjs` (CRLF; keep it CRLF)
- `apps/web/scripts/import-reference-images.d.mts` only if a signature you export changes
- `apps/web/src/lib/engine/import-reference-images.test.ts` (keep its current line ending; report it by byte count)

## Manager decisions

1. **Finding 1: option B.** Keep the bare-name fallback for path references under `--images`. When the suffix that matched is shorter than the reference's path (the folder part did not match), the dry run and the apply log print `<reference> -> <rel> (matched by name)`. Nothing else about resolution changes. The existing tests at `:347`, `:348`, `:398-403` and `:412` keep passing unchanged.
2. **Finding 2: check the decoded target too.** After a markdown image target is decoded (`decodeURIComponent`, near `:137`), run the same Secret line rule (`mentionsSecret`) on the decoded target. If it matches, drop that reference exactly as a raw-line match does today. The raw-line check stays as it is and still runs first. A target that fails to decode keeps today's behaviour.
3. **Edge case (finding 3 note): no control characters in log lines.** Any reference text or `rel` that reaches a log line has control characters (U+0000-U+001F and U+007F, which covers a decoded `%0A`) replaced with a visible escape such as `\n` or `\x0b`. Log text only; the stored path is unchanged.

## Out of scope

- Do not change containment rules 1-3, the realpath gate, `findBySuffix`'s ordering, the ambiguity rule, or the Secret functions other than adding the decoded-target call in decision 2.
- Do not change behaviour without `--images` except decisions 2 and 3, which apply to both modes.
- No new npm dependencies.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. Use synthetic temp fixtures with invented names only (no name you have seen in a handoff or evidence file).
- No build, database, SQL, `supabase` command, git (including stash and read-only commands), network, real model or agy calls. Do not restart any process. Never read `.env` files. Never run `--apply` against a real database.

## Tests

Add tests that fail on today's code:
- a path reference whose folder does not match logs `(matched by name)`; a reference whose full path matches does not;
- `![x](Folder/%73%65%63%72%65%74.png)` and `![x](Folder/%53ecret%20plan/pic.png)` are dropped like their plain forms;
- a target containing `%0A` produces a single log line with the escape visible.

Do not weaken or delete an existing assertion.

## Acceptance checks

From `apps/web`, in PowerShell, run and paste the real output:
- `npx vitest run src/lib/engine/import-reference-images.test.ts`
- `npm run typecheck`

Report the line endings of every changed file by byte count.

## Return

Write the done note at `handoffs/2026-11-26-done-reference-images-followups.md`: each decision with file and line, the new tests, the check output, the line-ending counts, and anything skipped or unsettled. If blocked, write the blocker there and stop. Final message: 10 lines or fewer.
