# Handoff: re-review universe-from-vault fixes

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- First review: `handoffs/2026-11-25-done-universe-from-vault-review.md`.
- Fix brief: `handoffs/2026-11-25-builder-universe-from-vault-fixes.md`.
- Done note: `handoffs/2026-11-25-done-universe-from-vault-fixes.md`.

## Files (under `apps/web`)

`src/lib/import/vault-universe.ts`, `src/lib/import/vault-universe-import.ts`, `scripts/run-universe-from-vault.ts`, `src/lib/import/vault-universe.test.ts`.

## Questions

1. Are the 7 fixes real and complete? Try to break comment stripping (nested, inside code fences, `%%` inside inline code, unclosed), key normalisation, the new fail-closed conventions, and callout block boundaries.
2. Can any GM-private text still reach public canon, or note text reach stdout or error output?
3. Does the compression warning exit non-zero, and does the script still never report success on a null summary or rules?
4. Is `--schema-from-universe` required on real runs only?
5. Is the comment-join side effect (`sec<!-- -->ret` trips the secret cut) acceptable fail-closed behaviour?

## Rules

- No build, database, git, real model or network calls. Never open `HunterXHunterLarp/`; synthetic fixtures in the temp directory only.
- Run vitest in PowerShell. `scripts/import-reference-images.mjs` may be mid-edit by another builder; ignore unrelated failures there.

## Return

`handoffs/2026-11-25-done-universe-from-vault-fixes-review.md`: ranked findings with file and line, each fix-now or owner-decision, and APPROVE or REQUEST CHANGES.
