# Handoff: review universe-from-vault import

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## What to review

New files, all under `apps/web`:
- `src/lib/import/vault-universe.ts`
- `src/lib/import/vault-universe-import.ts`
- `scripts/run-universe-from-vault.ts`
- `src/lib/import/vault-universe.test.ts`

The exports it added to `scripts/import-reference-images.mjs` and `.d.mts`. Round 5 also edited that file; review only the exports used here.

## Standard

Read the brief at `handoffs/2026-11-25-builder-universe-from-vault.md` and the done note at `handoffs/2026-11-25-done-universe-from-vault.md`.

Rules that apply:
- project rules 1-8 in `CLAUDE.md`: no genre or universe conditionals, roles and model config, Zod, and `usage_log` (run through `compressCanonBible`);
- the import must create only a universe: no story, entity or chapter rows.

## Questions to answer

1. Can player-character notes or GM-private text reach public canon?
   - Check the exclusions, the secret-line split, GM front matter and unclosed fences.
   - Look at text stripped by the `gm-private` marker: it is dropped from public canon and not copied into private canon. Is that acceptable?
2. Does the dry run print only paths and counts, never note text? Does it make zero model, network and database calls?
3. Is the real-run path correct?
   - It calls `createUniverse` only.
   - `--schema-from-universe` must handle a bad id.
   - Model calls must log usage.
   - A failure partway through must not leave a half-built universe silently.
4. Are the tests adequate?

## Rules

- No build, no database, no git, no real model calls.
- Never open `HunterXHunterLarp/`. Use synthetic fixtures under the temp directory only.
- Run vitest in PowerShell.
- A failure in `turns.test.ts` belongs to another in-progress build. Ignore it.

## Return

Write `handoffs/2026-11-25-done-universe-from-vault-review.md` with:
- findings ranked, each with file and line;
- each finding marked fix-now or owner-decision;
- a verdict of APPROVE or REQUEST CHANGES.
