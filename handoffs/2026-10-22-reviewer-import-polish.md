# Handoff: review import-polish

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-10-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** import-polish-review

## Goal
Independently review Codex A's import-polish work before the Manager deletes the current local NarutoLarp story and re-imports it from scratch.

## Read first
- `handoffs/2026-10-22-builder-import-polish.md` (task, scope, acceptance checks)
- `handoffs/2026-10-22-done-import-polish.md` (Builder's done note) and `handoffs/logs/2026-10-22-import-polish-{after,coverage}.log`
- `openspec/changes/campaign-import-polish/`
- Changed files listed in the done note (importer, entity-block-parser, universe-builder, campaign-folder, dry-run-report, imported-chapters, entity-groups, rule-markdown, entities/rules/consistency pages, and their tests)
- `CLAUDE.md` constraints 1, 3 and 5

A separate chapter-search change is in the same working tree (`lib/search/`, `chapter-nav.tsx`, `chapter-reader.tsx`, `search/page.tsx`, `lib/engine/search.ts`). It is out of scope here.

## Questions to answer
1. **Constraint 1:** do any parser or page changes branch on Naruto/campaign-specific names or genres?
2. **Turn counter and extraction status:** after a full import, will `current_turn` equal 46 and extraction be `complete` without enqueuing paid memory/embedding work? Is there any path where a partial failure leaves a misleading state?
3. **Entity quality:** in the coverage log, look for new junk entities, duplicates (for example `Tsunade` vs `Tsunade Senju`), or PCs duplicated as NPC entries that would clutter the Entities page. Rank anything the owner would notice.
4. **Rules:** with 42 `severity: block` rules (30 sections plus 12 canon exceptions), will the validator now hard-block chapters on reference/prose sections that aren't real rules? Flag as owner-decision if severity should differ.
5. **Safety:** is rule markdown rendered safely (no unsanitized HTML from source files)? Is GM-private material (`GM.md`, Awakening Conditions) still kept off player-visible pages?

## Scope
- **Do:** read; run `npm test` and `npm run typecheck` from `apps/web` if the sandbox allows.
- **Do not touch:** any source file. Read-only review.

## Return format
Your sandbox is read-only, so put ranked findings in your final message (file:line, each marked fix-now or owner-decision), ending with a one-line verdict: APPROVE or CHANGES NEEDED.

## Gate
None.
