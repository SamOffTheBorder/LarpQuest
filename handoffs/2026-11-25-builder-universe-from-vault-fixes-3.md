# Handoff: universe-from-vault fixes, round 3

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.

## Read

`handoffs/2026-11-25-done-universe-from-vault-fixes-2-review.md` (the fix-now finding).

## In scope

`apps/web/src/lib/import/vault-universe.ts` and `vault-universe.test.ts` only.

At about line 106, after stripping the comment markers, also run the letter-spacing check (`bodyMentionsSecret([inner])` or equivalent) on the comment's inner text, so `<!-- S e c r e t -->` and similar spaced or entity-disguised spellings leave the secret stub. Tests: the spaced divider case, plus a multi-line spaced comment. Optional: collapse extra blank lines left by removed marker paragraphs, only if trivial.

## Out of scope

No build, database, git (including stash), model or network calls. Never open `HunterXHunterLarp/`; synthetic fixtures only. Don't edit `scripts/` (another review in progress).

## Acceptance checks

In PowerShell from `apps/web`: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-universe-from-vault-fixes-3.md`.
