# Done: universe importer `--exclude-term`

Date: 2026-11-25. Builder: Claude Sonnet subagent. Review by another model still needed.

## What changed

- `apps/web/src/lib/import/vault-universe.ts`: `--exclude-term <text>` (repeatable) in `parseVaultUniverseArgs`; new `excludeTerms` field; error text and usage comment updated. New exported `filterExcludedTerms(text, terms)`. `scanVault` takes `excludeTerms` and records a `termFilter` report (per-term counts, per-note counts) only when terms were given. `formatVaultDryRun` appends counts and paths after the existing output.
- `apps/web/scripts/run-universe-from-vault.ts`: usage line and `excludeTerms` passed to `scanVault`.
- `apps/web/src/lib/import/vault-universe.test.ts`: 13 new tests in `--exclude-term filtering` (all synthetic, under the OS temp dir).
- Line endings: all three files stay CRLF (checked by byte count after edit).

## Filter order and why

Split first, filter last. `splitVaultNote` (secret cut, GM front matter, unclosed fence, gm:: lines, callouts, comments, `gm-private` stripping) runs unchanged, then `filterExcludedTerms` runs on `publicText` and on `privateText` separately. The filter only removes lines and never adds or moves any, so its output is always a subset of what the split produced. It cannot bring back removed text, and it cannot move text between public and private. A test checks that every surviving line was already in the same canon before filtering.

## Matching and blocks

Literal regex-escaped term, case-insensitive, with `(?<![letter/digit/_])term(?![letter/digit/_])` boundaries (apostrophes and hyphens are not word characters, so `Tolme's` matches `Tolme`; `Tolmen` does not). Blocks: heading plus section to next heading of same or higher level; list item plus deeper-indented continuation and sub-items; one table row; prose paragraph bounded by blanks and structural lines; front matter key line (a matching key also takes its indented or `- ` continuation; front matter emptied by drops removes the block). Terms are trimmed; under 3 characters (or missing) is a usage error.

Notes on choices: a block that mentions two terms counts once for each term but once toward the per-note count. Fenced code blocks are not treated specially.

## Checks (from `apps/web`, PowerShell, after restoring CRLF)

`npx vitest run src/lib/import/vault-universe.test.ts`: Test Files 1 passed, Tests 42 passed, exit 0.
`npm run typecheck` (`tsc --noEmit`): exit 0, no errors.
(One earlier run failed on a flawed assertion in my own dry-run test; fixed and re-run.)

## Skipped

No build, database, git, network or model calls. Default excludes, secret handling and `--schema-from-universe` untouched.
