# Handoff: vault build script, follow-up from the Manager's review

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-21
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** vault-script-followup

## Goal
The Manager reviewed the change described in `handoffs/2026-11-21-done-vault-script-fixes.md`. The 11 tests pass and the real build ran clean. Four small items remain. Fix them and add tests.

## Read first
- `HunterXHunterLarp/tools/build-vault.py` (as it is now)
- `HunterXHunterLarp/tools/test_build_vault.py`
- `handoffs/2026-11-21-builder-vault-script-fixes.md` (the decisions there still hold)

## Findings to fix

| # | Where | Finding | Required behaviour |
|---|---|---|---|
| F1 | `strip_private`, the private list item branch and the private paragraph branch | A private list item's extent ends at the first line that is not indented deeper than the marker. Markdown allows a lazy continuation line with no indent (`- **GM-private:** secret` followed directly by `more of the same secret`), and that line is published. | Fail closed. After a private list item, keep removing lines until one of: a blank line that is not followed by a deeper-indented line; a list item at the same or shallower indent; a heading (outside code). A non-blank, non-list, non-heading line at any indent is part of the item and is removed. |
| F2 | `HEADING` | `^\s*(#{1,6})\s+` accepts any amount of leading whitespace, so an indented line such as `      # note` inside a private section is read as a heading and can end the private section early. | Allow at most three leading spaces, as Markdown does. |
| F3 | `main`, stale handling | Stale notes are retired, but a stale asset (a path in the manifest's `assets` that this run did not produce, for example a chapter image whose status changed from accepted to dropped) stays in `06 Images/files/`. | Move stale assets to the same `_retired/<date>/` tree as stale notes, report each, and leave them out of the new manifest. Never touch a file that is not in the manifest. |
| F4 | module docstring | It still says the script lists stale notes for a person to decide, and that ownership is the frontmatter marker. | Update it to describe what the script now does: manifest ownership, templates without the marker, stale notes and assets moved to `obsidian/_retired/`, whole-vault validation, nothing deleted. |

## Scope
- **Do:** edit `HunterXHunterLarp/tools/build-vault.py` and `HunterXHunterLarp/tools/test_build_vault.py` only.
- **Do not touch:** anything else. Do not run the real build. No git commands. Standard library only.
- Do not change behaviour outside F1 to F4.

## Acceptance checks
- [ ] New tests: a lazy continuation line after a private bullet is removed and the next public bullet survives; a deeply indented `# note` line inside a private section does not end it; a stale asset listed in the manifest is moved to `_retired` and an unlisted file in `06 Images/files/` is untouched.
- [ ] `python -m unittest HunterXHunterLarp/tools/test_build_vault.py -v` from the project root passes. Paste the full output.
- [ ] `python -m py_compile HunterXHunterLarp/tools/build-vault.py` succeeds.
- [ ] The real build was not run. Say so.

## Return format
Done note at `handoffs/2026-11-21-done-vault-script-followup.md` (template: `~/.agents/templates/done-note.md`).

## If blocked
Stop and write the done note with what blocked you.

## Gate
None. The Manager reviews the diff and runs the real build.
