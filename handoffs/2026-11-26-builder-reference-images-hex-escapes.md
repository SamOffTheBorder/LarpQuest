# Handoff: reference images importer, hex escapes in log labels

To: Builder (Gravity via Antigravity). Review by another agent afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Finding 1 in `handoffs/2026-11-26-done-reference-images-round3-review.md`.
- `apps/web/scripts/import-reference-images.mjs` (`escapeControl`), its `.d.mts`, and `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Goal (Manager decision; the owner delegated it)

Privacy first: `escapeControl` writes every escaped character as `\xNN` (or `\uNNNN` above U+00FF), never a named escape such as `\r`, `\t` or `\n`. A named escape can add a letter that spells "secret" in a log label (`sec%0Det.png` gives `sec\ret.png`).

## Scope

- Change `escapeControl` only; the set of escaped characters and the rule that stored paths are never escaped stay the same.
- Add tests: `sec%0Det.png` and `secre%09.png` labels do not match `mentionsSecret`, and the label shows `\x0D` / `\x09`. Update existing tests that expected named escapes.
- Finding 2 (lenientDecode cost) is accepted as is; no change.

## Out of scope

Any other file or behaviour (resolution, ordering, ambiguity, containment, realpath gate, cut rules). Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. Never run the importer on a real folder or with `--apply`. No build, database, git, network or model calls. Never read `.env` files. Edit the regex by script carefully (a past Edit mangled it) and show the final regex source.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run src/lib/engine/import-reference-images.test.ts` and `npm run typecheck`. The `.mjs` stays CRLF with 0 bare LF; the test and `.d.mts` stay LF. Report counts.

## Return

Done note at handoffs/2026-11-26-done-reference-images-hex-escapes.md — changes with file and line, check output, anything skipped.
