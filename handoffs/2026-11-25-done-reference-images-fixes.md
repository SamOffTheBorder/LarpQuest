# Done: reference-image review fixes (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-fixes.md`. Needs review by Claude Opus.

## What changed

1. **F1 Secret filter, fail closed** (`apps/web/scripts/import-reference-images.mjs`). `stripSecretSections` no longer tracks code fences. It detects ATX headings with any leading spaces and any `>` prefixes, setext headings (text line plus `===`/`---`), `<hN>` HTML headings, Obsidian callouts whose type or title contains "secret" (dropped until the quote block ends), bold label lines such as `**Secrets:**` (dropped until the next heading), and strips a leading BOM. Sections run to the next heading of the same or higher level. New `analyzeNote(markdown)` returns `{ refs, skipped }`: if "secret" (any case) still appears in the stripped text, every image of the note is skipped, and `main` prints `- <note name>: skipped (possible Secret content)` only (no text). `extractImageRefs` now calls it. Note: any note whose non-Secret prose or an image file name contains "secret" is skipped entirely (intended fail-closed trade-off). `.d.mts` updated.
2. **F2** `isLocalUrl` uses `new URL(url).hostname` (`localhost`, `127.0.0.1`, `::1`); `main` uses it.
3. **F3** `entities/[entityId]/page.tsx`: `isCharacter = entity.type === 'character'` (exact, same as upload action and loader). The Reference images card and the "Build this character" card both use it (the latter previously used trim/lowercase).
4. **F5** `resolveImage`: a wiki embed with a slash is tried from the note folder, then from the root folder; both checked to stay inside the root.
5. **F6** `next.config.ts`: `experimental.serverActions.bodySizeLimit: '3mb'` (Next 16 docs `serverActions.md`: limit counts multipart overhead, so 2 MB file needs headroom; the action still enforces 2 MB). `listEntityImages` now filters `.eq('story_id', storyId)`; test mock updated and a "only lists rows of the given story" test added.
6. **F7** Symlink test now calls `ctx.skip()` when the link cannot be created.

Tests added (`src/lib/engine/import-reference-images.test.ts`): 11 Secret layouts (indented heading, setext, blockquote heading, nested blockquote heading, callout type, callout title, HTML heading, bold label, BOM, unclosed fence before, mismatched fence), a keeps-outside-images case, the safety-net case, `isLocalUrl` including `http://127.0.0.1:1@evil.example`, and wiki-with-slash resolution. All fixtures are made-up text. No test for the page uploader hiding (no page-render test harness; it is a one-line conditional using the same exact rule).

## Old filter fails the new tests (temporarily swapped in, then restored)

```
 ❯ src/lib/engine/import-reference-images.test.ts (22 tests | 11 failed | 1 skipped)
     × ...: indentedHeading   × setext   × blockquoteHeading   × nestedBlockquoteHeading
     × calloutType   × calloutTitle   × htmlHeading   × boldLabel   × bom
     × unclosedFenceBefore   × mismatchedFence
 Tests  11 failed | 10 passed | 1 skipped (22)
```
Restored; with the new filter: `Tests  21 passed | 1 skipped (22)`.

## Checks (apps/web)

Targeted: `import-reference-images.test.ts` + `entity-images.test.ts`: `Test Files 2 passed (2)`, `Tests 34 passed | 1 skipped (35)`. The skip is the symlink test (Windows refuses the link here, so it now reports as skipped instead of passing).

`npm run typecheck`: exit clean (`tsc --noEmit`, no output). One earlier run showed errors in `src/lib/ai/agy-image-bridge.test.ts` (the other Builder mid-edit); a later run was clean.

`npm test` (last run): `Test Files 4 failed | 230 passed (234)`, `Tests 9 failed | 3061 passed | 2 skipped (3072)`. Failures are all in the other Builder's in-flux area: `chapter-images-data.test.ts`, `illustration-actions.test.ts`, `chapter-illustration.test.ts` (and `cf-safety.test.ts` once, which passes 6/6 when run alone). Earlier full runs showed 51 failures across 5 files, so the tree was changing under me. None are in files I touched. Please rerun the full suite once the other Builder finishes.

## Not done / open

- Did not run the script against any folder or database; no `.env*`, build, supabase or git commands; no new dependency.
- Over-stripping is deliberate (fences ignored, any depth of indentation before `#`, `>`); the owner may find some notes skipped that contain the word "secret" innocently.
- Finding 4 (primary-image rule) remains an owner decision, untouched.
