# Handoff: universe importer `--exclude-term`, round 3 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-26-done-universe-exclude-term-round2-review.md`. Read all of it, especially the probe table and "Findings (ranked)".
- Prior briefs and done notes: `handoffs/2026-11-25-builder-universe-exclude-term.md`, `handoffs/2026-11-26-builder-universe-exclude-term-fixes.md`, `handoffs/2026-11-26-done-universe-exclude-term-fixes.md`.
- Reviewer probe (read for cases, do not move it into the repo): `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r2probe\filter2.probe.test.ts`.

## Fixes

Fix findings 1-9 as the review describes them:
1. Setext underline accepted only when the previous line is a paragraph line (not after `---`, a `>` line, indented code, a list marker line or a blank line).
2. Test for a thematic break (`- - -`, `* * *`, `___` and spaced forms) before a list item.
3. ATX heading check before `opaqueEnd`; a comment opening on a heading line belongs to that heading.
4. GFM table rows without a leading pipe continue the table after a header and delimiter, until a blank line or another block.
5. Match blockquote/callout paragraphs and list lazy-continuation lines on the joined text with `>` markers stripped.
6. A third matching copy that strips the inline markup the review lists (`&nbsp;`/`&#160;` and other entities to their characters, backslash escapes, inline code ticks, wikilink brackets and aliases, HTML tags).
7. Replace the final `.trim()` with trimming blank lines only; output must stay a subsequence of the input lines.
8. Validate a term after `prep`/`termWords`; reject one with no letter or digit, with a clear error.
9. Add U+FEFF to the strip set in `prep`.

Manager decisions on the owner-decision items (the owner delegated these):
- **10:** follow CommonMark: a backtick fence's info string may not contain a backtick, and a fence's indent is 0-3 spaces.
- **11:** keep the current behaviour. An odd `%%` over-drops; privacy first. Add a test that pins it.
- **12:** the hyphen family (`-`, U+2010, U+2011, U+2012, U+2013, U+2014) counts as a separator both ways: a term with a hyphen matches spaced text, and the reverse. Map U+0130 (İ) and U+0131 (ı) to `i` in `prep`.

Each fix gets a test that fails without it. Add the reviewer's probe cases that are now expected to pass. Keep a fuzz or property test showing that no output line contains a term and that the output is a subsequence of the input.

## Out of scope

- Only `apps/web/scripts/vault-universe.ts` (or wherever the filter lives, per the prior done note) and its tests. Do not touch `scripts/import-reference-images.mjs` or its test; another review is reading them.
- No genre, universe or media conditionals (CLAUDE.md rule 1). Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. Never run the importer on a real folder. Synthetic fixtures, invented names.
- No build, database, SQL, git (including read-only), network, real model or agy calls. No restarts. Never read `.env` files.

## Acceptance

From `apps/web` in PowerShell, paste real output for the filter's test file(s) with `npx vitest run <files>`, then the full `npx vitest run`, then `npm run typecheck`. Keep each file's line endings; report CR/LF byte counts before and after.

## Return

Done note: `handoffs/2026-11-26-done-universe-exclude-term-round3.md` — each fix with file and line, check output, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
