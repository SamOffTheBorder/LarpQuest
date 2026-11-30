# Builder handoff: reference-image fixes, round 5 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-reference-images-fixes-5.md

## Read first

- Review: `handoffs/2026-11-25-done-reference-images-fixes-4-review.md` (findings 1, 2, 3 and 6 are fix-now; 4 is an owner decision, do not act on it; 5 is a note)
- Probes in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`: `probe4.mjs` (the 13 leaks), `fixidea4.mjs` (the reviewer's fix sketch), `overskip4.mjs`
- `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`), `apps/web/src/lib/engine/import-reference-images.test.ts`

## Scope

1. Finding 1: when no single line matches, run a whole-body check (after front matter): strip comments, `%%…%%` and tags across lines, remove newlines, look for "secret"; if found, import nothing from the note.
2. Finding 2: strip reference-link joins `\]\[[^\]]*\]` in the letters-only test.
3. Finding 3: map HTML entity names to their base letter before dropping unknown entities: `<letter>(acute|grave|circ|uml|tilde|cedil|ring|caron|macr|breve|ogon|dot|strok)`, `<letter>(fr|opf|scr)`, plus a small Greek map beside the Cyrillic entries.
4. Finding 6: add all 13 `probe4.mjs` layouts as tests (made-up strings only), each expecting `{ refs: [], skipped: true }`.

Edit only the script, its `.d.mts` and the test file. No git, build, database or supabase commands, never run the script against a real folder or database, no `.env*` reads, never open campaign folders. Another Builder is editing extraction files and another the import universe mode; do not touch those. If the universe-mode builder has extracted the secret check into a shared module, edit it there and keep both test files green; say so in the done note.

## Acceptance

All 13 probe4 layouts, all 15 probe3 layouts and all probe2 layouts are safe (except the known owner-decision `footnoteAbove`); `overskip4.mjs` shows no new skips over docs/openspec; `npm run typecheck` and `npm test` from `apps/web` (PowerShell) pass; paste real tails.

## If blocked

Write the question in the done note; do not guess on design.
