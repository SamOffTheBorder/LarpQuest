# Handoff: universe-from-vault fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read first

- Review: `handoffs/2026-11-25-done-universe-from-vault-review.md`.
- Original brief and done note: `handoffs/2026-11-25-builder-universe-from-vault.md`, `handoffs/2026-11-25-done-universe-from-vault.md`.
- `CLAUDE.md` project rules 1-8.

## In scope

Files: `src/lib/import/vault-universe.ts`, `src/lib/import/vault-universe-import.ts`, `scripts/run-universe-from-vault.ts`, `src/lib/import/vault-universe.test.ts`. Touch `src/lib/engine/universes.ts` only if needed to surface the compression result; do not change its behaviour for other callers.

1. **Comments:** Obsidian `%% ... %%` and HTML `<!-- ... -->` comments (inline and multi-line, including unclosed ones, which run to end of note) are removed from public text and moved to private canon.
2. **Front matter keys:** normalise keys (lower-case, spaces/underscores/hyphens collapsed) before the GM-flag lookup, so `GM Only: yes` is private.
3. **Fail closed on more conventions** (manager decision, safer default): treat `publish: false`, `privacy: gm|private|secret`, `player-facing: false`, `visibility: gm|private`, `[!gm]` / `[!secret]` callouts (the callout block goes private) and `gm::` inline fields (the line goes private) as private.
4. **Compression failure:** if the summary or rules come back null, print a clear warning naming which part failed (no note text) and exit non-zero, or refuse to report success.
5. **Errors:** print the error message for a bad `--schema-from-universe` id, no public canon and budget refusals. Never print note text.
6. **Make `--schema-from-universe` required** for a real run (the dry run does not need it), so a new universe never silently gets the NarutoLarp schema.
7. Tests for each of the above, plus a `gm-private` section case.

## Out of scope

- Do not edit `scripts/import-reference-images.mjs` or its `.d.mts`: another builder is changing them right now. Use its exports as they are.
- No build, database, git (including stash), real model or network calls. Never open `HunterXHunterLarp/` or any campaign folder; use synthetic fixtures under the temp directory only.
- No genre or universe conditionals.

## Acceptance checks

In PowerShell from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Paste the output. If the other builder's in-progress edits cause an unrelated failure, say so and paste it.

## Return

Done note at `handoffs/2026-11-25-done-universe-from-vault-fixes.md`: what was done, files changed, checks with real output, anything skipped, questions for the owner. If blocked, write the blocker and stop.
