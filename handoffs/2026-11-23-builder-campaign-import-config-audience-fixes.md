# Handoff: campaign import, fix the audience split findings (privacy review part 1)

**From:** Manager  **To:** Builder (not Claude Opus, which reviewed this)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** `campaign-import-config` fixes to tasks 2.1 and 3.1

## Goal
A privacy review of `apps/web/src/lib/import/campaign-audience.ts` and the configured mode of `entity-block-parser.ts` found no leak in the real campaign data. It returned REQUEST CHANGES for 10 latent leaks (Markdown forms that would leak private text if the GM typed them) and 3 test gaps. Fix every item the review marks fix-now. Items it marks owner-decision are not yours: list them in your note and leave them alone.

## Read first
- `handoffs/2026-11-23-done-campaign-import-config-audience-review.md` (the findings, with the smallest inputs that reproduce them). This is the work list.
- `CLAUDE.md` at the project root. `openspec/changes/campaign-import-config/specs/campaign-import/spec.md`, requirement "One audience partition before every sink", and `design.md` decisions 3 and 5.
- `handoffs/2026-11-23-builder-campaign-import-config-2a-round2.md`, items 1 to 8 (the binding grammar). The review calls item 1 ("with or without bold marks") too narrow. For this job, widen it: the label must also be recognised inside `*`, `_` and `__` emphasis, and with spaces before the colon.

## Scope
- **Do:**
  - `campaign-audience.ts`, `entity-block-parser.ts` and their tests.
  - A test that runs the split and then the configured parser on the real entity files (spec scenario "Reference section and private child").
  - Make the real-file reconstruction tests compare the files line by line, not by counting newlines.
  - A regression test for each fixed leak, built from its smallest input.
- **Do not touch:** any other file under `src/lib/import/`; `HunterXHunterLarp/`, which is read-only; engine code; migrations; `package.json`; any `.env*` file (do not read them either); the vaults. No new dependency. No deletes. No git commands. Do not tick tasks.
- **Fail closed:** when a form is ambiguous, send the text to the private side.

## Acceptance checks
- [ ] Every fix-now leak in the review has a test that failed before the change and passes after it.
- [ ] The real-file reconstruction holds line for line, and the entity counts in the review (locations 25/1/3, factions 17/1/4, canon 37/11/9) still hold, or each change is explained.
- [ ] From `apps/web`, `npx vitest run src/lib/import` and `npm run typecheck`; output pasted as it is.
- [ ] `grep -i -n "hunter\|naruto"` over both modules prints nothing.

## Return format
Write `handoffs/2026-11-23-done-campaign-import-config-audience-fixes.md` with these sections:
- What was done, finding by finding.
- Files changed.
- Checks, with their real output.
- Failed or skipped.
- Owner-decision items left alone.

## If blocked
Write what stopped you in the note.

## Gate
None. A different model than the one that wrote the fixes re-checks them before job 6 runs.
