# Done: universe-from-vault fixes (2026-11-25)

Builder: Claude Sonnet subagent. Needs review by a different model.

## What was done

1. Comments: `%% %%` and `<!-- -->` (inline, multi-line, unclosed to end of note) are removed before classification and appended to private text. Whole-note-private notes keep the original text including comments.
2. Front matter keys normalised (lower-case, spaces/underscores/hyphens removed) before lookup, so `GM Only: yes` is private.
3. Fail closed: `publish: false`, `player-facing: false` (false/no/off/0), `privacy: gm|private|secret`, `visibility: gm|private` (already covered, now with `privacy` added), `[!gm]`/`[!secret]` callout blocks (block goes private), `gm::` lines (line goes private).
4. Compression: `importVaultUniverse` now returns `compression: {summary, rules}` (non-null check on `canonBibleSummary` / `canonBibleRulesOnly` from the created version). The script prints `WARNING: Canon compression failed for: <parts>` and sets exit code 1. `universes.ts` was not touched.
5. Errors: the script prints the message only for known-safe errors (`UniverseNotFoundError`, `UniverseVersionNotFoundError`, `SpendCapExceededError`, `ProviderRateLimitError`, "No public canon found..."); everything else still prints `failed`.
6. `--schema-from-universe` is required unless `--dry-run`.
7. Tests added for all of the above plus a `gm-private` section case.

## Files changed

- `apps/web/src/lib/import/vault-universe.ts`
- `apps/web/src/lib/import/vault-universe-import.ts`
- `apps/web/scripts/run-universe-from-vault.ts`
- `apps/web/src/lib/import/vault-universe.test.ts`

## Checks

`npx vitest run src/lib/import/vault-universe.test.ts`: Test Files 1 passed (1); Tests 22 passed (22).
`npm run typecheck` (`tsc --noEmit`): no errors.

## Notes / skipped

- The existing exclude/include test now passes `--dry-run`; the mock `createUniverse` now returns compression fields.
- Comment removal can join text across a comment (`sec<!-- -->ret`), which then trips the secret cut: deliberate fail-closed.
- `gm-private` stripped text is still dropped, not copied to private canon (review item 5, left as is).
- Callout/`gm::` detection runs only on the public region (before any secret cut); a comment-hidden front matter fence is not treated as front matter.
- No build, DB, git, network or model calls; synthetic temp fixtures only.

## Questions for owner

- Should the `gm-private` stripped sections also be copied to private canon?
