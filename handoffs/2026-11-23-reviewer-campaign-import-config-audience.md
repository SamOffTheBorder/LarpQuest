# Handoff: review the campaign import's audience split and configured entity parser (privacy review, part 1 of 2)

**From:** Manager  **To:** Reviewer  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (the StoryForge / LarpQuest project, not MTO)  **Task id:** `campaign-import-config` review of tasks 2.1 and 3.1

**Note on access (added 01:30):** this job was first sent to Codex, which ran out of usage before starting. You have write access only so that you can write your review note and throwaway scripts in the system temporary folder. Do not edit, create or delete any other file in the project. Do not read any `.env*` file. If `npm test -- --configLoader native --pool threads ...` does not run in your sandbox, use `npx vitest run <files>` from `apps/web`.

## Goal
Two pure modules decide what players may read when a campaign folder is imported: `apps/web/src/lib/import/campaign-audience.ts` (`splitCampaignAudience`: splits every Markdown source into a public side and private pieces) and the configured mode of `apps/web/src/lib/import/entity-block-parser.ts` (`extractConfiguredEntityBlocks`: turns public text into entries). Both were built by Codex Terra and have not been reviewed. You did not write them. Find every way private text can reach the public side, every way public text is lost or corrupted, and every place the code departs from the specification. This is a read-only review of code: you may run tests and write throwaway test files in a temporary folder, but change no project file except your review note.

The rest of the import (the plan, the dry-run manifest, the write path) is still being built by other jobs and gets its own review later. Other builders are editing `campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `campaign-import-config.ts`, `scripts/dry-run-import.ts` and `HunterXHunterLarp/storyforge-import.json` right now: a failing test in those areas is theirs, mention it in one line and move on.

## The standard it is judged against
- `openspec/changes/campaign-import-config/specs/campaign-import/spec.md`: requirements "One audience partition before every sink" (all scenarios), "Private source provenance and existing entitlement" (the parts a pure module can meet), "Source-driven heading reference entities" (all scenarios)
- `openspec/changes/campaign-import-config/design.md` decisions 3 and 5
- The Manager's binding grammar decisions in `handoffs/2026-11-23-builder-campaign-import-config-2a-round2.md` (items 1 to 8). Where they differ from the design text, they win. Say so if you think one of them is unsafe.
- The builders' own claims: `handoffs/2026-11-23-done-campaign-import-config-2a.md` (both rounds) and `handoffs/2026-11-23-done-campaign-import-config-3a.md`

## The real data
`HunterXHunterLarp/` is the owner's live campaign. Its rules for who may read what are the table in its `README.md`. Private by path: `GM.md`, `threads/**`, `entities/npcs/original.md`. Private by marker inside otherwise public files: `GM-private` lines and sections, `Next, if nobody interferes` lines, and the last section of `rules/nen.md` and of `rules/progression.md`. Read the folder, never edit it. Do not quote private text in your note: cite path and line number only.

## Questions to answer
1. **Leaks.** Run the splitter over every Markdown file in the real folder with the real settings file. For each private-by-marker item you can find by reading the sources yourself (do not trust the splitter to find them), is it absent from the public side? List any that is present, by path and line.
2. **Evasions.** Try to construct Markdown that carries a marker and survives on the public side: marker split across emphasis marks, different case, a non-breaking space, a marker after a hard line break, setext headings, a marker in a link title or image alt text, an HTML block or comment, a nested list three deep, a list item continuation after a blank line, a table cell with escaped pipes, a marker in a footnote or reference definition, CRLF line endings, a heading with trailing hashes, a file with a byte order mark, front matter. Report each that leaks, with the smallest input.
3. **Over-capture and loss.** Does public text that should stay public vanish or change (the mention-without-colon rule, a public sibling after a private list item, the table header and other rows, text after a private section at the same heading depth)? For every real file, is public plus private exactly the input, line for line?
4. **Private pieces.** Are they verbatim, in order, with path, section and ordinal; can two different files or sections collide; does `section` itself ever expose a private heading to a public consumer through the types?
5. **Entity parser.** Given only public text, can an entry's name, description or provenance still carry private text (for example a private child section under a public entry, or a heading that is itself private)? Are the counts the builder reports correct for the three real entity files, and is every skipped or needs-approval item reasonable? Does the parser contain any campaign, world or genre name or branch?
6. **Tests.** Which claims in the two done notes are not actually covered by a test that would fail if the behaviour broke?

## Scope
- **Do:** read and run; write `handoffs/2026-11-23-done-campaign-import-config-audience-review.md`.
- **Do not touch:** any project file, the campaign folder, tasks, git. Checks from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/import/campaign-audience.test.ts src/lib/import/entity-block-parser.test.ts`, and your own throwaway scripts under the system temporary folder (run with `npx tsx --require ./scripts/server-only-shim.cjs <file>` from `apps/web`). No import run, database, model, network, build or git steps.

## Return format
Ranked findings, each with: severity (leak, loss, spec departure, test gap), file and line, the smallest reproducing input (never real private text), and a mark of fix-now or owner-decision. Then a verdict: APPROVE, or REQUEST CHANGES with the list a builder can act on. Paste real command output for anything you ran.

## If blocked
Write what stopped you in the note and review what you can read.

## Gate
None. This review does not clear the import to run.
