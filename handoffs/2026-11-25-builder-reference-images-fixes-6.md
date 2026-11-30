# Handoff: reference images round 6 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-25.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read first

- Review: `handoffs/2026-11-25-done-reference-images-fixes-5-review.md` (findings 1-4).
- The reviewer's fix sketch: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r5rev2\fix5.mjs`, plus `probe5.mjs`, `perf5.mjs`, `corpus5.mjs` and the `f5_*.mjs` probes in the same folder.

## In scope

Only `apps/web/scripts/import-reference-images.mjs`, its `.d.mts` and `apps/web/src/lib/engine/import-reference-images.test.ts`.

1. Finding 1: in `cutLine`, also run `bodyMentionsSecret(lines.slice(0, cut))` after a per-line cut is found, and cut earlier when it hits.
2. Finding 2: tag regexes match only a real tag start (CommonMark style) with no `<` inside the tag.
3. Finding 3: an unknown letter entity becomes a fail-closed wildcard rather than being dropped (cover `&varepsilon;`, `&straightepsilon;`, `&dscy;`).
4. Add a test for each of the 8 new leak layouts in the review.

Keep the exports (`mentionsSecret`, `frontMatterEndLine`, `cutLine`, `frontMatterInfo`, `bodyMentionsSecret`) and their signatures: `src/lib/import/vault-universe.ts` uses them.

## Out of scope

- The `display:none` leak (owner decision) and the `[[`/`](` performance on 100 KB notes (accepted).
- No build, database, git (including stash), real model or agy calls. Never open `HunterXHunterLarp/` or read any Secret section.

## Acceptance checks

- Re-run probe5, perf5, corpus5 and the f5 probes against the real file: all 8 leaks closed, 0 changed cuts on the corpus, `<` cases under 60 ms. Paste the output.
- In PowerShell from `apps/web`: `npx vitest run src/lib/engine/import-reference-images.test.ts src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Paste the output.

## Return

Done note at `handoffs/2026-11-25-done-reference-images-fixes-6.md`: what was done, files changed, checks with real output, anything skipped. If blocked, write the blocker and stop.
