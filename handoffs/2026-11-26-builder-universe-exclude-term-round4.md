# Handoff: universe --exclude-term, round 4

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review to fix: `handoffs/2026-11-26-done-universe-exclude-term-round3-review.md` (all findings).
- Probes: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r3probe\leak.probe.test.ts` and `results.txt`.
- Round 3 brief and done note: `handoffs/2026-11-26-builder-universe-exclude-term-round3.md`, `handoffs/2026-11-26-done-universe-exclude-term-round3.md`.

## Files

`apps/web/src/lib/import/vault-universe.ts` (filter, `prep`, `stripInline`, `segment`, `isListItem`) and `vault-universe.test.ts`. Nothing else.

## Fixes (Manager decisions; the owner delegated them; privacy first)

1. Finding 1: an indented code unit ends at the first line indented less than 4 spaces; that line starts a paragraph that can take a setext underline. Change the test at VT:650 so the whole section (heading, `---`, body) is dropped.
2. Finding 2: a term split across a line that opens a `%%` or `<!--` comment must be caught in whole-private notes (match the paragraph run with comments blanked, or count the text before the opener as part of the run).
3. Finding 3: `stripInline` handles link targets with whitespace and titles, reference links `[text][ref]` and `[text][]`, and replaces HTML tags with a space (or adds a variant that does), so `Zorbex<br>Court` matches.
4. Finding 4: an ordered marker other than `1.` (or `1)`) does not interrupt a paragraph; an empty `-` or `*` after a paragraph line is a setext underline / not a list break. Follow CommonMark.
5. Finding 5: `prep` strips all `\p{Cf}`, variation selectors (U+FE00-FE0F, U+E0100-E01EF), U+034F and U+180E. Keep ZWNJ handling as it is.
6. Finding 6: add `&ZeroWidthSpace;`, `&NegativeThinSpace;` family, `&NonBreakingSpace;`, `&numsp;`, `&puncsp;`, `&thinsp;`, `&hairsp;`, `&ensp;`, `&emsp;`, `&shy;` and the `&zwj;`/`&zwnj;` entities to the table.
7. Finding 7 (decided): do not collapse blank runs inside output. Only blank lines at the two ends are trimmed. Output must be an exact ordered subsequence of input lines.
8. Finding 8 (decided): matching ignores accents. Fold both term and text with NFD and drop `\p{Mn}` (so Zörbex, José and i + combining dot match). Add U+2212 and U+2015 to the separator family alongside U+2010-2014.
9. Finding 9: if the `!isThematic` guard in `isListItem` is unreachable, remove it as dead code and say why; otherwise add a test that fails without it.
10. Extend the fuzz test generator to produce the shapes behind findings 1-6 and 8 (indented code then setext, split-term comment opener, link titles, reference links, `<br>`, non-1 ordered markers, Cf characters, named space entities, accents).

Each fix gets a test that fails without it. Run each new test before the fix where practical and say which ones failed first.

## Rules

- No genre, universe or media conditionals (rule 1). Invented names only (Zorbex etc.).
- Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`.
- No build, database, SQL, git, network, real model or agy calls. No restarts. Never read `.env` files. Do not run the importer.
- Both files are CRLF with no bare LF; keep them that way and report counts before and after.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run src/lib/import/vault-universe.test.ts`, the full `npx vitest run`, and `npm run typecheck`. Another builder may be editing profile-library files at the same time; if the full suite or typecheck fails outside your files, paste it and show none of the failures are in your files.

## Return

Done note: `handoffs/2026-11-26-done-universe-exclude-term-round4.md` — each fix with function name and line, check output, CR/LF counts, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
