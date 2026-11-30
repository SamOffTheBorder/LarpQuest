# Handoff: reference images round 8 (one leak)

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-25-done-reference-images-fixes-7-review.md` (finding 1 only).
- Reviewer's checked sketch: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r7rev\fix7.mjs`.

## In scope

1. `apps/web/scripts/import-reference-images.mjs` around lines 79-80: the tag pass runs before the declaration pass, so `## Se<!X a<b>cret` leaks. Merge the tag, PI, CDATA and declaration passes into one regex so the leftmost construct wins, as in the review:
   `/<\/?[A-Za-z][A-Za-z0-9-]*(?:[^<>"']|"[^"]*"|'[^']*')*>|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<![A-Za-z][^>]*>/g`
   Do not simply swap the pass order; the review says that opens a different leak. Keep the file's CRLF line endings.
2. Add two must-skip tests in `apps/web/src/lib/engine/import-reference-images.test.ts`: `## Se<!X a<b>cret` and `## Se<b title="<!x">cret`.

## Out of scope

- Findings 2 and 3 (owner decisions). Anything else in the importer.
- No build, database, git (including stash), network, real model or agy calls. Never open `HunterXHunterLarp/` or any Secret section.

## Acceptance checks

From `apps/web`, in PowerShell: `npx vitest run src/lib/engine/import-reference-images.test.ts` and `npm run typecheck`. Paste the real output.

## Return

Done note at `handoffs/2026-11-25-done-reference-images-fixes-8.md`: what changed, files, check output, anything skipped. If blocked, write the blocker there and stop.
