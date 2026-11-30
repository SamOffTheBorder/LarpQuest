# Done: universe-from-vault fixes, round 2 (2026-11-25)

Builder: Claude Sonnet subagent. Brief: `handoffs/2026-11-25-builder-universe-from-vault-fixes-2.md`. Needs review by Claude Opus.

## What was done

- Finding 1: `extractComments` now leaves a stub where a comment was removed: ` secret ` if the comment (whole, or any line) trips `mentionsSecret`, ` gm-private ` if it holds that marker. Newlines of the comment are kept. So `cutLine` and `stripPrivateSections` still fire. The comment text still goes to private.
- Finding 2: a `[!gm]`/`[!secret]`/`[!private]` callout runs to the next blank line (lazy continuation lines included). `QUOTE_LINE` removed.
- Finding 3 (fail closed): `[!private]` callouts; `gm notes::`, `gm-notes::`, `gm_notes::` inline fields; quoted front matter keys; indented/nested keys checked for GM flags (nested `gm: false` stays public).
- Finding 5: `parseVaultUniverseArgs` returns `unmatchedIncludes` (values matching no default exclude). `run-universe-from-vault.ts` prints `WARNING: --include value matches no default exclude: <value>` to stderr (value only, no path).

## Files changed

- `apps/web/src/lib/import/vault-universe.ts`
- `apps/web/scripts/run-universe-from-vault.ts`
- `apps/web/src/lib/import/vault-universe.test.ts` (7 new tests, all five review cases for finding 1 included)
- `vault-universe-import.ts` needed no change.

## Checks

- `npx vitest run src/lib/import/vault-universe.test.ts`: `Test Files 1 passed (1)`, `Tests 29 passed (29)`.
- `npm run typecheck`: `tsc --noEmit` printed no errors.
- The first run failed on a syntax slip of mine (a literal newline in a string); fixed before the passing runs above.

## Notes and open questions

- A nested key like `type: secret` under any parent now marks the note private (fail closed; may over-hide).
- Side effect: a comment containing the word "secret" now cuts the note at that line. That is the intended fix.
- Finding 4 (`%%` in code) is unchanged; owner decision still stands.
- Not run: build, database, git, network, model calls. `HunterXHunterLarp/` not opened.
