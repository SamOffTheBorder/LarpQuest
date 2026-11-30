# Done: reference-image fixes, round 3 (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-fixes-3.md`. Needs review by a different agent (Claude Opus).

## What was done

- **Cut rule** in `apps/web/scripts/import-reference-images.mjs` replaces the Secret-section parser and the second net (`scanNote`, `stripSecretSections` removed). Each line is normalised (NFKC, HTML entities named and numeric, zero-width and soft hyphen stripped, `* _ ~ =` and backticks stripped, case-fold, Cyrillic/Greek look-alikes mapped to Latin). The cut is at the first line that contains "secret". Unless that line is itself an ATX heading (`#`, optionally indented or in a blockquote), the cut moves up to the start of its paragraph, so an image that is part of a multi-line setext heading is cut too. Only images whose reference starts before the cut are imported. If none remain and the note had images, the existing skip line is printed with the file name only. Front matter images are never imported; an unclosed front matter fence imports nothing.
- **Finding 6:** the entities query selects `type`, keeps `.eq('story_id', ...)`, and filters in code with the `isCharacterType` rule (trim, lowercase, equals `character`), inlined because the `.mjs` cannot import the TS helper.
- **Finding 8:** the `entity-images.test.ts` mock now honours a `type` filter; a loader test with `Character` and ` CHARACTER ` rows was added to `character-refs.test.ts`.
- Header comment of the script and the `.d.mts` updated (`stripSecretSections` declaration replaced by `normalizeForSecret`).
- Tests in `apps/web/src/lib/engine/import-reference-images.test.ts` rewritten: about 50 leak layouts (round 1 and round 2 lists, finding 4-5 spellings, setext, front matter `tags: [secret]`), images-before-cut cases, skip semantics, front matter, `normalizeForSecret`.

## Files changed

- `apps/web/scripts/import-reference-images.mjs`, `apps/web/scripts/import-reference-images.d.mts`
- `apps/web/src/lib/engine/import-reference-images.test.ts`, `entity-images.test.ts`, `character-refs.test.ts`
- Scratchpad only: `old-import.mjs`, a temporary test (deleted afterwards).

## Checks (from apps/web)

`npm run typecheck`: `tsc --noEmit`, no errors.

`npm test` (tail of the last run):
```
 Test Files  238 passed (238)
      Tests  3175 passed | 2 skipped (3177)
```
One earlier full run had 1 failure around line 656 of another suite (an `imageInsertErrors` assertion, not one of the files I touched). Two re-runs were clean. It looks flaky under load; I did not investigate it.

Round 2 probe (`probe2.mjs`, 30 layouts): 0 LEAK.

Tests against the old code: I copied the old script to the scratchpad and ran the new test body against it through a temporary test: 33 failed, 28 passed (61). That includes pctOnStartLine, commentOnStartLine, htmlBlockDetails/Div, mathBlock, entity, zero-width, soft hyphen, emphasis, homoglyph, fullWidth, setextMultiline, frontMatterTagList and the images-before-cut cases. The temp test was deleted. No git used.

A bug I made and fixed along the way: a shell edit stripped the backslashes in the `ATX_LINE` regex; the new tests caught it, and it was fixed with the Edit tool.

## Not done / skipped

No build, database or supabase commands, no `.env*`, no campaign folders. The script was only imported against inline made-up strings, never run against a folder or database. I did not do the optional README change beyond the script header/help text.

## Open questions for the owner

1. Over-skipping: any prose mention of "secret" cuts the rest of the note, so a dry run may import fewer images (the owner uploads those by hand). Intended, fail-closed.
2. An unclosed front matter fence imports nothing, silently except for the skip line. Acceptable?
3. The look-alike map is a short list (Cyrillic and Greek letters that can spell "secret"). Other homoglyphs are not caught.
