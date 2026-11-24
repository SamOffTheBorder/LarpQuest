# Handoff: continuity check, <campaign> chapters <A> to <B>

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** <YYYY-MM-DD>
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** consolidation-<campaign>-ch<B>

## Goal
Check that the campaign's current-state page and character sheets agree with what actually happened in chapters <A> to <B>, and list every disagreement.

## Read first
- `gm-rules/campaign-folder.md` (sections "One home for each fact" and "Every ten chapters")
- `<campaign>/OGFile.md`, chapters <A> to <B> (lines <from> to <to>)
- `<campaign>/STATE.md`
- `<campaign>/entities/characters/*.md`
- `<campaign>/rulings-log.md`, entries from chapter <A> on

## Scope
- **Do:** read-only review. Look for:
  1. an ability, item or injury in the chapters that is missing from a sheet, or on a sheet with no chapter behind it;
  2. a number, age, date, distance or name that changes between chapters;
  3. a ruling in the log that a later chapter ignored;
  4. a thread in STATE that the chapters closed, or one the chapters opened that STATE lacks;
  5. a character acting while hurt, absent or dead;
  6. a replaced chapter whose old version is still being relied on.
- **Do not touch:** any campaign file. Write only your done note. This is a read-only job even though the sandbox allows writes.
- **Do not** read anything under `<campaign>/threads/` unless a finding needs it.

## Acceptance checks
- [ ] Every finding cites the chapter and line in `OGFile.md` and the file and line it conflicts with.
- [ ] Every finding is marked **fix-now** (a plain bookkeeping error) or **owner-decision** (the story could go either way).
- [ ] Findings are ranked, most damaging first.
- [ ] A line stating which chapters and files were read in full and which were not.

## Return format
Done note at `handoffs/<date>-done-consolidation-<campaign>-ch<B>.md`.

## If blocked
Say what could not be read. Do not guess at what a chapter says.

## Gate
None. The Manager applies fix-now items and brings owner-decision items to the table.
