# Handoff: campaign import polish (turn counter, entities, rules, consistency)

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-10-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** import-polish

## Goal
The owner opened the imported NarutoLarp story (local story `67e68673-a301-4219-9b07-e7c0ddc850d5`) and found it wrong in several ways. Fix the importer and the affected pages so that a fresh re-import produces a story the owner can read and keep playing. The Manager deletes the current story and re-imports after review; you do not run the import.

## Problems found (Manager audit, verified in the local DB)
1. **Turn counter.** `stories.current_turn` stays 0 after import. The story header says "Turn 0", and the turn panel offers "Turn 1" (`app/stories/[storyId]/turn-panel.tsx:243` uses `currentTurn + 1`), which would collide with imported chapter 1. Root cause: `campaign-importer.ts` (about line 350) inserts `chapters` rows directly, bypassing the publish RPCs that run `current_turn = greatest(current_turn, turn_number)`.
2. **"State update pending" on all 46 chapters.** Imported chapters keep `extraction_status = 'pending'` (and `memory_status = 'pending'`) even though the importer itself applied every diff. No queue rows exist, so this is permanently wrong, not just slow. Set `extraction_status` to reflect that the importer already applied state. Do NOT enqueue memory/embedding work: embedding calls OpenRouter (paid) in local mode. Leave `memory_status` alone unless there is an existing non-paid way to mark it; report what you chose.
3. **Junk and missing entities** (`lib/import/entity-block-parser.ts`, source files under `NarutoLarp/entities/`):
   - `⚠ THIS CAMPAIGN DIVERGES HERE` (from `factions.md:92`, a `###` heading about roaming bijū / canon exception #8) became a faction. Headings that are notes or rulings, not named things, must not become entities. Generic fix (for example skip headings beginning with a warning marker or matching section-note patterns); no NarutoLarp-specific names in engine code.
   - Group entries: `Homura Mitokado & Koharu Utatane` (one character holding two people) and `The Sound Four / Five` (a group typed as character). Split `A & B` rows into two entities; type named groups as `faction`. Keep it generic.
   - Missed entities: bullet-list entries with bold names are skipped, for example `factions.md:43-54` (ANBU, Root, Konoha Council, Military Police, Medical Corps, Intelligence Division), `locations.md:70-83` (minor villages table: Otogakure, Amegakure ...), and the campaign's own places in `locations.md:113+` (Otafuku Gate, Daikoku Island, Kannazuki relay station, Nakano river valley farms, the NE relay station, Training Ground Nine, the sealed Uchiha district). Also the hidden villages and the Akatsuki / Seven Swordsmen sections. Capture bold-named bullets and table rows as entities of the file's type, with the bullet/row text as their description. Re-run the dry run and list what is now captured and still skipped.
4. **Entities page dumps everything together.** The owner wants places separated from characters/NPCs. In `app/stories/[storyId]/entities/page.tsx`, group entities into sections by type (Characters, Factions, Locations, then any other type), each with a heading and count. Within Characters, put player-controlled (`controlled_by` set) or PC-sheet characters before NPCs if that is cheap; otherwise alphabetical. Section labels come from the type name, not from a hardcoded Naruto list (constraint 1).
5. **Rules page is illegible.** `universe-builder.ts:123` `buildCampaignValidationRules` makes one `block` rule per whole rules file, and `app/stories/[storyId]/rules/page.tsx:175` renders `{rule.check}` as plain text, so the page shows four walls of raw markdown. Fix both:
   - Split each rules file into one rule per `##` section (fall back to whole file if it has none). Give each rule a readable id from file + heading. Keep `source: 'user'`; keep the existing severity unless the spec says otherwise.
   - Also import `NarutoLarp/canon-exceptions.md` (numbered ratified departures from canon) as rules, one per numbered exception. Do NOT write it into StoryForge's `canon_exceptions` table: that table is a different concept (per-entity validator overrides). See `C:\Users\blaze\.claude\projects\c--Users-blaze-OneDrive-Desktop-Projects-LarpQuest\memory\narutolarp-content-structure.md` if needed. Reading the file generically (any campaign's `canon-exceptions.md` at the folder root) is fine.
   - Render each rule's `check` as markdown through `renderNarrativeMarkdown` (`lib/markdown/render-narrative.ts`, uses `marked`). Rule files contain tables, headings, bold text and lists, so make sure GFM tables and lists render and are styled legibly (borders and padding on tables, list bullets, heading sizes). Show the section heading as the rule's visible title instead of only the mono id. Long rules may collapse (`<details>`) if that helps.
6. **Consistency page empty for imported chapters.** `app/stories/[storyId]/consistency/page.tsx` shows validator reports; imported chapters have `validation_report = null`. Do not fabricate reports. Make the page say plainly, per chapter or as a banner, that these chapters were imported and never validated, so it reads as intended rather than broken. If the chapter parser already extracts each chapter's "Reality Check" section, you may show it there as the GM's original adjudication, clearly labeled. Otherwise skip it and say so.

## Read first
- `CLAUDE.md` (constraints 1, 3, 5; OpenSpec workflow; Next.js 16 notes; Verification)
- `apps/web/src/lib/import/campaign-importer.ts`, `entity-block-parser.ts`, `universe-builder.ts`, `campaign-folder.ts`, `dry-run-report.ts`, `chapter-parser.ts`
- `apps/web/src/app/stories/[storyId]/entities/page.tsx`, `rules/page.tsx`, `consistency/page.tsx`, `turn-panel.tsx`
- `apps/web/src/lib/markdown/render-narrative.ts`
- `NarutoLarp/entities/factions.md`, `locations.md`, `npcs/*.md`, `NarutoLarp/rules/*.md`, `NarutoLarp/canon-exceptions.md`
- Existing specs under `openspec/specs/` for campaign-import and the rules/entities pages

## Scope
- **Do:** first write a small OpenSpec change (`openspec new change "campaign-import-polish"`) with proposal, tasks and spec deltas covering items 1-6 (`#### Scenario:` with exactly four hashes), and run `openspec validate campaign-import-polish` until it passes. Then implement, with unit tests for each parser/builder change and the turn-counter/extraction-status behavior.
- **Do not touch:** the hosted Supabase project, `.env*`, the NarutoLarp markdown files (they are source; read only), `DEFAULT_MODELS`/`LOCAL_MODEL_PRESET`, the previous fix in `universes.ts`. Add no migrations unless one is truly required; if you add one, it needs RLS per constraint 5, and say why in the done note. Do not run the real import or modify the local DB.
- **Work in:** the current working tree on branch `docs/interview-showcase`. Do not commit.

## Decisions already made (do not reopen)
- Owner (2026-10-22): fix the importer and re-import from scratch (Manager deletes the old story after review).
- Owner (2026-10-22): places must be sectioned separately from characters/NPCs on the Entities page.
- Owner (2026-10-22): the Rules page must render as proper, readable markdown; Rules and Consistency must reflect the imported campaign.
- No paid model calls anywhere in import.

## Acceptance checks
- [ ] `openspec validate campaign-import-polish` passes
- [ ] From `apps/web`: `npm test`, `npm run typecheck` pass (exit 0). `npm run build` may fail only on Google Fonts fetches in your sandbox; say so if it does.
- [ ] `npx tsx --require ./scripts/server-only-shim.cjs scripts/dry-run-import.ts` output (saved to `handoffs/logs/`) shows: no `THIS CAMPAIGN DIVERGES HERE` entity; Homura and Koharu as separate characters; Sound Four as a faction; the campaign places and orgs listed above captured; the new rule count (per section plus canon exceptions).
- [ ] A unit test proves that after import `current_turn` equals the highest imported chapter number and imported chapters are not left `pending` for extraction.
- [ ] No genre/universe-specific conditionals added to engine or page code.

## Return format
Write `handoffs/2026-10-22-done-import-polish.md` (template: `~/.agents/templates/done-note.md`): files changed, check output, dry-run before/after entity and rule counts, anything skipped and why.

## If blocked
Stop and write the question in the done note.

## Gate
None. Codex B reviews before the Manager re-imports.
