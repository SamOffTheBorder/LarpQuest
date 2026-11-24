# Handoff: campaign import, job 2a round 2: close the audience split's stated gaps

**From:** Manager  **To:** Builder (the same Codex session that wrote `campaign-audience.ts`)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `campaign-import-config` task 2.1, round 2

## Goal
Your done note lists what the splitter does not handle yet and one conflict between the first brief and the design. This round settles the conflict and closes the gaps, so the module can go to an independent privacy review and then be wired in.

## Manager decisions (binding; where they differ from the first brief, these win)
1. **What counts as a marker.** A private label (the built-in `GM-private` or a configured `privateLabels` entry, case-insensitive, with or without bold marks) is a marker when it is followed by a colon, or when it is the start of a heading. A label with no colon in running prose is a mention and stays public. (This is what keeps `factions.md` lines 3, 11 and 189, `npcs/canon.md` lines 3 and 20 and `progression.md` line 57 public: confirm each still is, and if `progression.md` line 57 is a table cell without a colon it is a mention and the row stays.)
2. **Inline tail.** A marker that appears after public text in the same paragraph or list item makes the text from the marker to the end of that paragraph or item private; the text before it stays public. The private piece keeps the marker.
3. **Code, fail closed.** A heading typed inside a fenced block is never a section boundary. But a fenced block that contains a marker (label with colon) goes to the private side whole, and a paragraph whose inline code contains a marker is private from that inline code to the end of the paragraph. A mention with no colon inside code stays public. This replaces "text inside code is never a marker" from the first brief: the design asks that no explicit private marker in literal text reaches a public sink.
4. **Blockquotes.** A marker inside a blockquote, at any nesting depth, makes that quote's lines from the marker to the end of that quote level private; the quote's earlier lines stay public.
5. **Tables.** Also recognise tables without a leading pipe (a header line followed by a separator line of dashes and pipes). Same rules: a private data row leaves alone; a private header takes the whole table.
6. **Private pieces are whole.** Contiguous private lines from one cause are one piece, verbatim, with one ordinal, not one record per line.
7. **A file-leading banner** (the file's first non-empty block is a marker paragraph) makes the whole file private even when no `private` path names it: add the test your note says is missing.
8. **Excluded paths** reach neither side: the test asserts absence from both (your note is right that "present once on the private side" does not apply to them).

## Scope
- **Do:** `apps/web/src/lib/import/campaign-audience.ts`, `campaign-audience.test.ts`; a `## Round 2` section appended to `handoffs/2026-11-23-done-campaign-import-config-2a.md`.
- **Do not touch:** anything else. The two typecheck errors in `scripts/` belong to another builder working now: report, do not fix. No new dependency. Do not tick tasks.
- Checks from `apps/web`: your test file, all import tests (`npm test -- --configLoader native --pool threads src/lib/import`), `npm run typecheck`. No import run, database, model, network, build or git steps.

## Acceptance checks
- [ ] One test per decision 1 to 8, each with its own secret word, asserting absence from every public source and presence exactly once on the private side (decision 8: absence from both), and that the named public neighbour is still present. Shown failing before the change where the old code handled the case wrongly (paste the line).
- [ ] The real-file tests from round 1 still pass, plus: for every Markdown file under `HunterXHunterLarp/` outside the excluded paths, public lines plus private lines equal the file's lines, and no public source contains a marker (label with colon) outside the allowed mention lines. Print in the done note, per file, the number of private pieces and private lines (numbers only, no text).
- [ ] Import tests and typecheck output pasted as they are.

## Return format
The `## Round 2` section: the grammar as implemented, one line per rule; the per-file counts; any line in the real files you could not classify with certainty (path and line number only); real check output.

## If blocked
Classify the doubtful form private, list it, continue.

## Gate
None.
