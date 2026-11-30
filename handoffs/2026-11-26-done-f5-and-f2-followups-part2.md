# Done: F5 test gap and F2 follow-ups, part 2 (2026-11-26)

## Done
1. F5 R1: added two tests to `apps/web/src/app/stories/[storyId]/world/plan-history-page.test.ts`: success path does not contain "History unavailable."; on a rejected history read the page still contains `id="canon-plan"`, `id="author"` and the intro text, plus the fallback.
2. Citation drift fixed in `openspec/changes/database-privacy-hardening/tasks.md` and `design.md`: `premise-edit.ts:96` -> `:97` (`.from` :98, select :99, client :96); write `:134` -> `:140` (`apply_premise_edit` RPC); `world/page.tsx:76` -> `:88`; `world/page.tsx:39` -> `:41` (publicPremise).
3. Inventories: slice 8 (tasks.md 8.0) gained a bullet for `apply_premise_edit` and `apply_arc_plan_edit`; slice 10 gained note 10.0 in tasks.md and a bullet in design.md's `can_read_private_story` list for `story_plan_edits_select` (already uses `can_read_private_story(story_id)`, migration lines 29-30).

## Checks (real output)
- vitest world folder: Test Files 4 passed (4), Tests 15 passed (15).
- `npm run typecheck`: clean (tsc --noEmit, no errors).
- `openspec validate database-privacy-hardening`: Change 'database-privacy-hardening' is valid.

## Line endings (counted with python)
- tasks.md: CRLF, 101 -> 103 lines, all CRLF. design.md: LF, 459 -> 460, all LF. test file: LF, 129 -> 146, all LF. Preserved.
- Note: `grep -c $'\r$'` in git bash gave wrong counts for LF files; python counts are the truth.

## Skipped / open
- Citations `page.tsx:97` and `page.tsx:148` (stories page, not in scope) were not rechecked. No mutation run of the new tests; they assert on strings the page code emits.
