# Done note: vault script follow-up

**By:** Codex, Builder lane  **Date:** 2026-11-21  **Handoff:** `handoffs/2026-11-21-builder-vault-script-followup.md`

## Result
Done; all four scoped findings were addressed and the requested checks passed.

## What was done
- F1: The private-list parser stopped at any line no deeper than the marker, exposing lazy continuation text. It now removes continuation lines until the specified blank line, list item, or heading boundary. (`HunterXHunterLarp/tools/build-vault.py`)
- F2: The heading pattern accepted unlimited leading whitespace, allowing an indented code line to terminate a private section. It now permits at most three leading spaces. (`HunterXHunterLarp/tools/build-vault.py`)
- F3: Retirement iterated only manifest notes, leaving stale owned assets visible. It now also retires manifest assets using the same collision-safe destination and reports them. (`HunterXHunterLarp/tools/build-vault.py`)
- F4: Updated the module description for manifest ownership, templates, retirement, whole-vault validation, and no deletion. (`HunterXHunterLarp/tools/build-vault.py`)
- Added tests for the three requested regressions, including an unlisted attachment remaining untouched. (`HunterXHunterLarp/tools/test_build_vault.py`)

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Requested regression tests and complete unittest suite | pass | Full output below; exit 0. |
| `python -m py_compile HunterXHunterLarp/tools/build-vault.py` | pass | Exit 0; no output. |
| Real build | skipped | Not run, as instructed. |

```text
test_autolink_contexts (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_banner_stops_before_writes (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_fenced_headings (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_human_sentinel_stops (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_idempotent_build (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_images_collide_before_writes (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_indented_heading_does_not_end_private_section (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_ownership_and_template (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_private_forms_and_guard (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_private_lazy_continuation (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_private_structures (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_stale_asset_moved_unlisted_untouched (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_stale_moved (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_unowned_attachment (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok

----------------------------------------------------------------------
Ran 14 tests in 0.292s

OK
```

Command: `python -m unittest HunterXHunterLarp/tools/test_build_vault.py -v` from the project root.

## Failed or skipped
The real build was not run, as instructed. Independent review remains for the Manager. The template's suggested project-log append was skipped because the handoff limits edits to the two tool files and this required done note.

## Questions for the owner
None.

## Review
**Reviewer:** Pending; a different agent must review the Builder's changes.

## Next
Manager reviews the changes and runs the real build as specified in the handoff.
