# Handoff: import-polish review fixes

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** campaign-import-polish, fix round 1

## Goal
Close the three fix-now findings from the 2026-10-22 independent review of `campaign-import-polish`, so that a fresh campaign import no longer shows GM-private text to players, cannot be left with a colliding turn counter, and does not create duplicate entities for one person.

## Read first
- `CLAUDE.md` (constraints 1, 3; Verification; Gotchas)
- `handoffs/logs/20261022-201203-2026-10-22-reviewer-import-polish-f80dc4.last.md` (the review; findings below are quoted from it)
- `handoffs/2026-10-22-done-import-polish.md` (what the first round built)
- `openspec/changes/campaign-import-polish/` (proposal, design, specs, tasks)
- `apps/web/src/lib/import/universe-builder.ts`, `campaign-importer.ts`, `entity-block-parser.ts`, `entity-sheet-parser.ts` (`stripPrivateSections`, design D1), `campaign-folder.ts`, `dry-run-report.ts`, and their `.test.ts` files
- `apps/web/src/app/stories/[storyId]/rules/page.tsx` (visible to every member)
- `NarutoLarp/canon-exceptions.md` lines 50-130 (real examples of the marker), read-only

## Re-review packet: the findings to fix

### F1 (P1) GM-private canon-exception text reaches player-visible pages
`universe-builder.ts` (`buildCampaignValidationRules`, about line 158) turns every numbered section of `canon-exceptions.md` into a rule `check`, and the Rules page renders rule checks to every story member. Passages the source explicitly marks GM-private (scheduled arcs, awakening triggers, scheduled deaths) are imported verbatim. The done note also says the raw document goes into the canon source bundle.

Required behavior:
- Explicitly marked GM-private content from **any** rules file or `canon-exceptions.md` must not reach any player-readable sink. Trace every sink of that text and cover each one: rule `check` text, the canon bible / canon source bundle (including what `rules/page.tsx` shows from `canonBibleRulesOnly` and what any universe page shows), and the dry-run report body.
- Marker: the case-insensitive token `GM-private` (the same marker `entity-sheet-parser.ts` already uses). Work at Markdown block level with the `marked` lexer, not by slicing a line at the marker:
  - a heading containing the marker removes its whole section (to the next heading of the same or higher depth);
  - a list item containing the marker is removed whole;
  - a paragraph containing the marker is removed whole; when that paragraph is a bold-led label paragraph (it starts with `**...**` and the marker is inside the bold label), the following sibling blocks are removed too, up to the next heading or the next bold-led label paragraph.
  - A label that only *contrasts* the two audiences, followed by separate `Player-facing` and `GM-private` list items (see `canon-exceptions.md` lines 112-114), keeps the player-facing item and drops the GM-private item. If you cannot make that case and the rule above agree, fail closed (drop more, not less) and say so in the done note.
- Fail closed: if a section becomes empty after removal, emit no rule for it.
- Put the stripping in one shared helper used by every sink (extract or generalise `stripPrivateSections` rather than writing a second copy). Entity-sheet behavior covered by existing tests must not change.
- Dropped content is not stored anywhere (this follows design D1 for entity sheets). The dry-run report gains a count line and the list of source file + section heading for each section that had private content removed, without quoting the removed text.
- No campaign-specific names or section titles in the code (constraint 1).

Tests: synthetic fixtures for each block shape above; a test over the real `NarutoLarp/canon-exceptions.md` asserting that no produced rule `check`, canon bible value or dry-run report line contains `GM-private` or the phrases `Scheduled arc`, `FULL LINEAGE MECHANISM`; a test that unmarked text in the same sections survives.

### F2 (P2) Turn counter is advanced in a separate step after the chapter insert
`campaign-importer.ts` about line 358: the chapter row is inserted, then `stories.current_turn` is updated. If the counter update fails, the chapter exists (so the existing-chapter guard refuses a retry) while the counter still points below it, which is the original collision.

Required behavior: no failure ordering may leave an inserted chapter above `current_turn`. Preferred fix: advance the counter to cover the chapter **before** inserting the chapter row, so a failure leaves at worst an unused turn number and the import can be retried. First read the `open_turn` / publication SQL in `supabase/migrations/` and confirm a counter ahead of the last chapter is harmless; if it is not, stop and report rather than adding a migration.

Tests: fake-database regression tests for (a) counter update fails: no chapter row inserted, retry succeeds; (b) chapter insert fails after the counter advanced: retry succeeds and the final counter equals the highest imported chapter number; (c) the existing gap fixture still ends at 7.

### F3 (P2) Duplicate entities for one person
`entity-block-parser.ts` about line 182 leaves `Tsunade` and `Tsunade Senju` as two entities, and separate Obito / Tobi entries. Sources: `NarutoLarp/entities/npcs/allies.md` line 16 (`**Tsunade Senju**` row) and line 52 (`**Tsunade** | See leadership` cross-reference row); check the dry-run output for how the Obito / Tobi forms arise.

Required behavior, using structure only (constraint 1):
- Within one import, a single-token character name merges into the **unique** character whose name starts with that token followed by a space. When two or more fuller names match, do not merge.
- A name written as explicit aliases (`A / B`, `A (as "B")`, or the form the Obito / Tobi source actually uses) yields one entity under the first name, with the others kept as aliases in whatever field the parser already has for that, or in the description if there is none.
- Merges must work across source files, since the dry-run report already deduplicates across files. Keep the longer description, as the current merge does.
- List every merge (kept name, merged name, source paths) in the dry-run report so the owner can review them.
- If the Obito / Tobi forms cannot be merged by a structural rule, do not add a name-specific rule: leave them and report it as an open question.

Tests: synthetic fixtures for unique-prefix merge, ambiguous prefix (no merge), alias forms, cross-file merge; the real-source test asserts one `Tsunade Senju` entity and no bare `Tsunade`.

## Scope
- **Do:** the three fixes, their tests, and the OpenSpec change update: add a `## 4. Review fixes` group to `openspec/changes/campaign-import-polish/tasks.md` with one task per finding, add spec scenarios for private-content exclusion, counter ordering and alias merging to the matching delta specs (scenarios use exactly four hashtags), and keep `openspec validate campaign-import-polish` passing.
- **Do not touch:** anything under `apps/web/src/lib/search/`, `apps/web/src/lib/engine/search.ts`, `chapter-reader.tsx`, `chapter-nav.tsx`, `search/page.tsx`, `supabase/migrations/` (a parallel job owns the search change and adds a migration there); `NarutoLarp/`, `BlackCloverLarp/`, `HunterXHunterLarp/`, `gm-rules/`; `.env*`; model presets.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. No commits (the Manager commits). No database writes, no real import, no `supabase db reset`, no paid model calls.

## Decisions already made (do not reopen)
- Private content is dropped at import, not stored (design D1 precedent in `entity-sheet-parser.ts`).
- Rule severity (`block` for every section) and the aggregate entities (`Five Great Shinobi Villages` and similar) are owner decisions still open. Leave both exactly as they are.

## Acceptance checks
- [ ] `openspec validate campaign-import-polish` exits 0.
- [ ] From `apps/web`: `npm test` passes except the known baseline failure `src/lib/ai/gateway.test.ts > sends keep_alive on an Ollama call` (it reads `OLLAMA_KEEP_ALIVE=5m` from this machine's shell; the parallel job fixes it). Any other failure is yours to fix.
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] Dry run of `NarutoLarp` (use the cached-`tsx` invocation recorded in `handoffs/2026-10-22-done-import-polish.md`): save the output to `handoffs/logs/2026-11-22-import-polish-fixes-dryrun.log`; it shows the private-removal count, the merge list, and no `GM-private` text.
- [ ] `grep -ri "naruto\|tsunade\|obito\|sharingan"` over the non-test files you changed returns only pre-existing hits.
- Do **not** run `npm run build`: a parallel job shares this tree and the Manager runs one build after both finish.

## Self-check before handing back (Builder)
Run every check above and paste the real result and exit code in the done note. Check that every `file:line` you cite exists. Recount any counts you report. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-import-polish-fixes.md` from `~/.agents/templates/done-note.md`. For each finding give the root cause (hard rule 6), the fix, and the test that covers it. Check off the new tasks.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions.

## Gate
None.
