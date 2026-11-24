# Done note: vault script fixes

**By:** Builder (Codex, GPT-6)  **Date:** 2026-11-21  **Handoff:** `handoffs/2026-11-21-builder-vault-script-fixes.md`

## Result
Done in the scoped script and tests; independent review and the real build remain with the Manager.

## What was done
- `HunterXHunterLarp/tools/build-vault.py`: repaired N1, N4, N5, N6, N9 and N10. Root causes were context-blind filtering and heading splitting, substring ownership, untracked image destinations, stale notes remaining published, early writes, and incomplete autolink exclusions.
- `HunterXHunterLarp/tools/test_build_vault.py`: added 11 standard-library tests using temporary synthetic campaigns, covering the requested reproductions and idempotence.
- Section 1: `strip_private`, `private_hits`, `fence_lines`, and the publishing callers handle private sections, item extents, paragraphs, source banners and rendered-output guards.
- Section 2: `is_ours`, `render`, `write`, and `main` implement manifest ownership, exact frontmatter fallback and marker-free templates.
- Section 3: `build_images` precollects and checks image names and stages owned images; it leaves an unowned destination alone and uses a source path in the gallery.
- Section 4: `copy_whole` warns for missing sources; `main` retires stale manifest notes and scans all vault Markdown. It also checks existing human notes before writes, to avoid losing ownership state on a failed scan.
- Section 5: `main`, `create_once`, `build_images`, and `atomic_write` stage content, guard rendered notes, and use same-directory temporary files with `os.replace`.
- Section 6: `autolink` uses `fence_lines` and preserves indented code, URLs and existing protected contexts.
- Section 7: `split_on` and `build_chapters` use `fence_lines` to ignore fenced headings.
- No known section 1–7 requirement intentionally left unimplemented. This self-check is not independent code review.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `python -m unittest HunterXHunterLarp/tools/test_build_vault.py -v` | pass | Full final output below. |
| `python -m py_compile HunterXHunterLarp/tools/build-vault.py` | pass | Exit 0; no output. |
| Real build | skipped as required | Not run; no real vault writes. |
| Independent review | pending | Manager or a different model must review. |

Final unittest output:
```text
test_autolink_contexts (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_banner_stops_before_writes (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_fenced_headings (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_human_sentinel_stops (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_idempotent_build (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_images_collide_before_writes (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_ownership_and_template (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_private_forms_and_guard (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_private_structures (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_stale_moved (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok
test_unowned_attachment (HunterXHunterLarp.tools.test_build_vault.VaultTests) ... ok

----------------------------------------------------------------------
Ran 11 tests in 0.234s

OK
```

## Failed or skipped
The first unittest run failed `test_images_collide_before_writes`: Pillow raised `PIL.UnidentifiedImageError: cannot identify image file` for the synthetic first image before the second source was checked. The root cause was checking names while converting each image; the script now checks every name before converting any. That run also emitted ResourceWarnings from the original `read` helper; the helper now closes reads through `Path.read_text`. The final run above passed without those warnings. The real build and independent review were skipped as directed. Python's requested compile/test commands may create interpreter `__pycache__` files; no cleanup was attempted under the no-deletes rule. The template's optional project-log append was not done because the handoff prohibits touching other project files.

## Questions for the owner
None identified. The Manager should review before running the real build.

## Review
**Reviewer:** pending; must be a different agent than the author.

## Next
Manager: arrange independent review, then decide whether to run the real build, as specified in the handoff.
