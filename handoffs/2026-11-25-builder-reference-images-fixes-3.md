# Builder handoff: reference-image fixes, round 3 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-reference-images-fixes-3.md

## Why

The round 2 review `handoffs/2026-11-25-done-reference-images-fixes-2-review.md` found 12 more layouts where a Secret-only image is still imported (findings 1-5). This is the third round of section-end leaks. Manager decision: replace section parsing with the simpler cut rule the reviewer recommends. Missing an image costs a manual upload; leaking one cannot be undone.

## Read first

- That review, all findings, and its probe script `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\scratchpad\probe2.mjs` (may sit under a session subfolder of that scratchpad; search for `probe2.mjs`)
- `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`), `apps/web/src/lib/engine/import-reference-images.test.ts`
- `isCharacterType` and `entity-images.test.ts`

## Scope

1. **Cut rule.** Normalise each note's text first: NFKC; decode HTML entities (named and numeric); strip zero-width characters, soft hyphens and Markdown emphasis markers (`*`, `_`, `~`, `=`, backticks); case-fold; and map common Cyrillic/Greek look-alike letters to Latin (at least those that can spell "secret"). If the normalised text contains "secret" anywhere (including front matter, comments, fences, HTML), import only images whose reference starts on a line before the first line containing it. If that leaves no images, print the skip line with the note's file name only. Remove the Secret-section parser and the second net; the cut rule replaces them. Images in front matter are never imported.
2. **Finding 6.** The import script uses `isCharacterType` (or the same trim/lowercase rule) instead of `.eq('type','character')`, so the 6 `Character` entities match. Keep the story-scope filter.
3. **Finding 8.** Make the `entity-images.test.ts` mock honour the type filter (or test `isCharacterType` through the real code path) and add a loader test with a `Character` row.
4. **Tests.** Every leak layout from both reviews (round 1 list and the 12 from round 2, including findings 4-5 spellings and setext), plus front matter `tags: [secret]`, plus cases where images before the first "secret" line are still imported. Show they fail on the current code where applicable.
5. Update the script's help/README text to describe the rule in one or two plain sentences.

## Out of scope

The entity page, upload action, agy bridge, dice files, image-style code, `Character` normalisation in the database, the primary-image rule.

## Rules

Project rules 1-8. No `.env*` reads, no build, database or supabase commands, never run the script against anything but made-up fixtures, no git (including stash), no new dependency, never open campaign folders. If you need to show tests fail on old code, copy the old file to the scratchpad and point a temporary test at it; never use git.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails. The round 2 probe script reports no leaks.

## If blocked

Write the done note saying what blocked you, then stop.
