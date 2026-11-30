# Handoff: universe-from-vault fixes, round 2

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-25-done-universe-from-vault-fixes-review.md` (findings 1-5).
- Previous brief and done note: `handoffs/2026-11-25-builder-universe-from-vault-fixes.md`, `handoffs/2026-11-25-done-universe-from-vault-fixes.md`.

## In scope

Files: `src/lib/import/vault-universe.ts`, `src/lib/import/vault-universe-import.ts`, `scripts/run-universe-from-vault.ts`, `src/lib/import/vault-universe.test.ts`.

1. **Finding 1 (leak):** comment removal must not erase a marker. When a removed comment contains a secret word (use the same `mentionsSecret` check) or `gm-private`, leave that marker word in its place so the secret cut and `gm-private` check still fire. Keep the comment's line breaks so line positions don't shift. Tests for all five cases in the review.
2. **Finding 2:** a `[!gm]`/`[!secret]` callout block runs until the next blank line, not the first line without `>`.
3. **Finding 3 (manager decision, fail closed):** also treat `[!private]` callouts, `gm notes::` / `gm-notes::` / `gm_notes::` inline fields, quoted front matter keys, and GM flags in nested front matter keys as private. Tests.
4. **Finding 5:** warn (path-free, just the value) when an `--include` value matches no default exclude.

## Out of scope

No build, database, git (including stash), real model or network calls. Never open `HunterXHunterLarp/`; synthetic fixtures in the temp directory only. Don't edit `scripts/import-reference-images.*`, `src/app/stories` or `premise-edit.ts` (other work in progress). No genre or universe conditionals.

## Acceptance checks

In PowerShell from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-universe-from-vault-fixes-2.md`.
