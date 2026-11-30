# Done: universe-from-vault fixes, round 3 (2026-11-25)

Builder: Claude Sonnet subagent. Brief: `handoffs/2026-11-25-builder-universe-from-vault-fixes-3.md`. Needs review by Claude Opus.

## What was done

- Review finding 1 (round 2): `extractComments` in `apps/web/src/lib/import/vault-universe.ts` now also calls new `commentInnerMentionsSecret`. It strips the comment delimiters, then tests `mentionsSecret` on the inner text, on each line, and `bodyMentionsSecret(['x', ...innerLines])` (the `x` line stops a leading `---` being read as front matter). `<!-- S e c r e t -->`, `%% S e c r e t %%`, an entity-disguised spelling and multi-line spaced comments now leave the ` secret ` stub, so the cut fires.
- Optional blank-line collapse: skipped (not needed for correctness).

## Files changed

- `apps/web/src/lib/import/vault-universe.ts`
- `apps/web/src/lib/import/vault-universe.test.ts` (one new test, 5 cases: two spaced dividers, entity, two multi-line spaced)

## Checks

- `npx vitest run src/lib/import/vault-universe.test.ts`: `Test Files 1 passed (1)`, `Tests 30 passed (30)`.
- `npm run typecheck`: `tsc --noEmit`, no errors printed.
- First attempt had a string-escaping slip in the new test (my edit script); fixed before the passing runs.

## Not done

No build, database, git, network or model calls. `scripts/` and `HunterXHunterLarp/` untouched.
