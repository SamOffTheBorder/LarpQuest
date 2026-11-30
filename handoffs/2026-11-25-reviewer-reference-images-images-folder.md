# Handoff: review reference images `--images <folder>` option

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Brief: `handoffs/2026-11-25-builder-reference-images-images-folder.md`.
- Done note: `handoffs/2026-11-25-done-reference-images-images-folder.md`.
- Background on the Secret checks: `handoffs/2026-11-25-done-reference-images-fixes-7-review.md`.

## Files

- `apps/web/scripts/import-reference-images.mjs` (CRLF)
- `apps/web/scripts/import-reference-images.d.mts`
- `apps/web/src/lib/engine/import-reference-images.test.ts`

## Standard

- With `--images`, no file outside the real path of the images folder can be uploaded, whether through `..`, an absolute or drive-letter path, a UNC path, a symlink or a junction.
- Nothing throws on a bad reference.
- Without `--images`, the importer behaves exactly as before.
- The Secret-section skips are unchanged and still run before resolution.

## Questions

1. Is containment sound? The builder's rule 2 resolves a reference relative to the note folder and accepts it if it lands inside the images folder; is that safe? Do the case-insensitive Windows path compare and the trailing-separator prefix check hold up? For example, `files` must not accept a sibling `files2`.
2. The symlink tests were skipped because the OS refused symlinks. Try a directory junction (`mklink /J`, which needs no admin) inside a temp images folder that points outside it, and confirm that a reference through it is skipped. Report what you could and could not test.
3. The builder chose a file-name fallback inside the images folder (its rule 4). Is the images index recursive? What happens with two files of the same name in different subfolders: which one wins, and could it silently upload the wrong image? Recommend keep, drop or skip-on-ambiguity.
4. Does `parseArgs` handle `--images` given as the last argument, a folder name containing spaces, and `--images=x` (accept or reject clearly)?
5. Is behaviour without `--images` unchanged? Diff the logic, not just the tests.

## Rules

- No build, database, git (not even read-only git) or network calls.
- No real model or agy calls. No `--apply`.
- Never open `HunterXHunterLarp/` or any vault, and never read any Secret section. Use synthetic temp fixtures only.
- Run vitest in PowerShell. Probes go in your own temp folder.

## Return

Write the review at `handoffs/2026-11-25-done-reference-images-images-folder-review.md`. It holds:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.
