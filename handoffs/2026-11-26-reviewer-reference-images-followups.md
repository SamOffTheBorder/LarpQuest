# Handoff: review the reference images importer follow-ups

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief: `handoffs/2026-11-26-builder-reference-images-followups.md`. It holds the Manager's decisions 1-3; judge against them.
- Manager clarification sent to the builder mid-job, which overrides the brief's decision 2 wording: a Secret match on a **decoded** markdown image target must move the cut exactly like a raw-line match. The cut is the earlier of the raw-line match and the first line whose decoded target matches `mentionsSecret`; that line and everything after it are dropped, then the existing move-up and front-matter rules apply.
- Done note: `handoffs/2026-11-26-done-reference-images-followups.md`, including its "Round 2 (cut)" section.
- Your earlier round 2 review: `handoffs/2026-11-25-done-reference-images-images-folder-round2-review.md`, findings 1-3.

## Files

- `apps/web/scripts/import-reference-images.mjs`: `parseImageRefs`, `cutLine`, `analyzeNote`, `findBySuffix`, `resolveInImages`, `escapeControl`, `describeRef` and the dry-run and apply log lines.
- `apps/web/scripts/import-reference-images.d.mts`.
- `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Standard

- Decision 1: "(matched by name)" prints only when the matched suffix is shorter than the reference path. Resolution, ordering, the ambiguity rule, containment rules 1-3 and the realpath gate are unchanged.
- Decision 2 as clarified: no Secret text is reachable through an encoded target, and a decoded match cuts like a raw one in every note shape the raw rule handles (paragraph, heading section, front matter, a note whose only image is the encoded one).
- Decision 3: every log line that carries reference or `rel` text has no raw control character; stored paths are unchanged.
- Behaviour without `--images` changes only by decisions 2 and 3.

## Questions

1. Does the decoded cut handle: an encoded match on a later line than a raw match (raw wins); on an earlier line (decoded wins); double encoding such as `%2573ecret`; a target that fails to decode; an encoded match inside front matter or a fenced code block, compared with what the raw rule does there?
2. Does `cutLine` now call `parseImageRefs` on every line? Check whether a large note costs noticeably more time, and whether any shape makes the regex backtrack badly. Time a note with 5,000 lines and one with a single 50,000-character line.
3. Is "(matched by name)" correct for `Pics/Lena/face.png` matching via `Lena/face.png` (the done note flags it), and for a reference that is only a bare file name?
4. Are U+0085, U+2028 and U+2029 a log-line risk worth escaping too? Owner-decision at most.
5. Would each new test fail if its behaviour broke? Were any existing assertions weakened?
6. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/engine/import-reference-images.test.ts` and `npm run typecheck`. Confirm the line endings by byte count: `.mjs` CRLF, the other two LF.

## Probes

You may write probes as a temporary test file next to the test under review. When done, move it into your scratchpad directory rather than deleting it, and list the moved path in your review. Synthetic fixtures with invented names only.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. Do not run the importer against a real folder, and never with `--apply`.
- No build, database, SQL, `supabase` command, git (not even read-only git), network, real model or agy calls. Do not restart any process. Never read `.env` files.
- Review only; do not edit the files under review.

## Return

Write the review at `handoffs/2026-11-26-done-reference-images-followups-review.md`: ranked findings with file and line, each marked fix-now or owner-decision; the probe results; the check output; APPROVE or REQUEST CHANGES. Keep your final message to 10 lines or fewer.
