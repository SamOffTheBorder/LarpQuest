# Handoff: reference images fixes, round 7

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-25-done-reference-images-fixes-6-review.md` (findings 1-3 are fix-now; 4 is an owner decision, leave it).
- Reviewer's sketch: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r6rev\makefix6.cjs` (builds `fix6.mjs`). Use it as a guide; implement in the real file yourself.

## In scope

`apps/web/scripts/import-reference-images.mjs` (CRLF line endings: keep them), its `.d.mts` if signatures change, and `apps/web/src/lib/engine/import-reference-images.test.ts`.

1. **Finding 1:** the tag regex must allow `<` and `>` inside quoted attribute values (`"[^"]*"|'[^']*'`), and add a strip step for `<?...?>`, `<!X...>` and `<![CDATA[...]]>`. Tests for the eight leak layouts in the review.
2. **Finding 2:** map `dscy`, `varepsilon` and `straightepsilon` directly, and fix the code comment at about line 85. Test `## &dscy;&varepsilon;cret`.
3. **Finding 3:** add the common punctuation entities (`mdash`, `ndash`, `hellip`, `rarr`, `larr`, quotes, `nbsp`, `middot`, `bull`, and so on, about 30) to `NAMED_ENTITIES` so they no longer become wildcards. Test that `Close &mdash; return later` is not treated as secret.

## Out of scope

No build, database, git (including stash), model, agy or network calls. Never open `HunterXHunterLarp/` or read any Secret section. Don't edit `src/lib/import/` (another review is in progress there; its tests import this file, so keep exported signatures unchanged). No genre conditionals.

## Acceptance checks

In PowerShell from `apps/web`: `npx vitest run src/lib/engine/import-reference-images.test.ts src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Re-run the reviewer's probes in `scratchpad\r6rev\` against the real file. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-reference-images-fixes-7.md`.
