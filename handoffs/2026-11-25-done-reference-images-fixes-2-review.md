# Review: reference-image fixes, round 2 (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-fixes-2.md`.

## Verdict: REQUEST CHANGES

Every layout from the last review is now closed and tested, and so are most of the new layouts I tried. The card and type-check work is correct. Twelve fresh made-up layouts still return an image that appears only inside a Secret section, with `skipped: false`. Five of them are ordinary Obsidian writing. The "second net" does run on every path, but it reads the same `starts`/`ends` from the same scan, so it can only disagree with the stripper at a callout end. Whenever the scan ends a section too early, both nets agree and the image is returned. This is the third round of finding ways for a section to end early, so I recommend the simpler rule below rather than a fourth round of patches.

## Findings (ranked)

1. **fix-now (privacy, blocker).** `apps/web/scripts/import-reference-images.mjs:96-100`. A comment opened on the Secret heading line is never tracked. Once the start is found, `fence`, `inComment` and `inPct` are all reset, and the tokens on that same line are never processed. The comment then hides the next `## Public` line when rendered, but the scanner treats that line as a real ending heading. Leaks:
   - `pctOnStartLine`: `## Secret %%` / `## Public` / `%%` / `![[hidden.png]]`
   - `pctOnStartLineInline`: `## Secret %% GM note` / `## Public` / `end %%` / image
   - `commentOnStartLine`: `## Secret <!--` / `## Public` / `-->` / image

   Fix: after the reset, run `trackBlocks(line, body)` on the start line (the same applies to a callout start line).
2. **fix-now (privacy).** `:74-75`. HTML blocks are not tracked while skipping. In CommonMark and Obsidian, the lines after `<details>` or `<div>`, up to the next blank line, are raw HTML, so a `## Public` inside one is not a heading. Leaks:
   - `htmlBlockDetails`: `## Secret` / `<details>` / `## Public` / `![[hidden.png]]` / `</details>`
   - `htmlBlockDiv`: the same with `<div>` and `# Public`

   `<details>` is a common way to fold spoilers. Fix: while skipping, a line matching `^\s{0,3}<[A-Za-z/]` opens an ignored block that runs to the next blank line.
3. **fix-now (privacy, lower likelihood).** `:74-75`. Math blocks are not tracked: `## Secret` / `$$` / `# x` / `$$` / image leaks (`#` is a LaTeX character). Fix: treat `$$` like `%%` while skipping.
4. **owner-decision (privacy hardening).** `:20` and `:91`. The word is matched only literally, in both the start test and the first net. A heading that renders as "Secret" but is spelled otherwise is not detected, and its images leak: `## S&#101;cret`, a zero-width space (`Sec​ret`), a soft hyphen, `## Se*cr*et`, and a Cyrillic `е`. The owner writes these notes, so this only matters for pasted or odd text. Cheap hardening: before testing, apply NFKC normalisation, strip `­` and `​-‍⁠﻿`, decode numeric HTML entities and remove `*_~=` markup. Homoglyphs can't reasonably be caught.
5. **low (privacy edge).** `:84-88`. A multi-line setext heading counts only its last line as the heading: `![[hidden.png]]` / `Secret` / `---` returns `hidden.png`, even though that image is part of the Secret heading. Rare. It is closed by the rule in "Recommendation" below.
6. **fix-now (consistency, F3 incomplete).** `import-reference-images.mjs:258` still filters with `.eq('type', 'character')`. The 6 local `Character` entities will print "no matching character" and their images will be skipped. The page, upload action and loader all use `isCharacterType`; the script should select `type` and filter with the same rule (inline the trim/lowercase check, since the `.mjs` can't import the TS helper).
7. **note.** `page.tsx:55`. `listEntityImages` still runs for non-characters even though its card is hidden now. One wasted query; harmless.
8. **note (tests).** The `entity-images.test.ts:48` mock ignores the `type` filter. The `Character` upload test would therefore also pass against the old SQL `.eq`, so it doesn't prove the change (the `location` rejection test does exercise the code check). There is no loader test with a `Character` row. The `isCharacterType` unit tests (`import-reference-images.test.ts:128-138`) are good.
9. **carried owner-decisions.** Whether to normalise the `Character` rows in a later migration, and the "first image is primary only when none exists" rule, are both still open.

## Recommendation (closes 1-5 at once)

The previous review offered this as an alternative. I now recommend it: if the original note matches `/secret/i` after the normalisation in finding 4, import only the images on lines before the first line that contains the word, and skip the whole note if any image shares that line or comes from a multi-line block that touches it. Keep the current scanner as a stricter extra check if wanted. Cost: images after a Secret section aren't imported automatically, and the owner uploads them by hand on the character page.

## Answers to the questions

1. **Privacy.** Probe: `probe2.mjs` in my scratchpad, made-up inline strings only, 30 layouts. Safe: a fence opened inside Secret and closed after a real heading, nested callouts (the outer callout's later image is also dropped, which is over-skip), a Secret heading inside a fence outside any section, CRLF, BOM plus CRLF, a lone CR (the first net skips the note), a tab after `##`, a tab indent at the start or end, an unclosed `%%` before the start, a Secret heading with the image on the next line, two Secret sections, a heading inside a Secret callout, an NBSP heading as the ending, a `[[x|Secret]]` heading, and a `secret` fence info string. Leaks: the 12 in findings 1-5. The second net is reached on every path (`analyzeNote:142-150`), but it is not independent of the scan (see Verdict). A skip prints only `- <note name>: skipped (possible Secret content)` (`:269`), with no note text.
2. **Over-skipping.** Acceptable, and I recommend accepting it. A missed image costs one manual upload; a leaked Secret image can't be taken back once it is sent to an image model. Also known: front matter such as `tags: [secret]` is read as a setext heading, so later images are dropped silently, without the "skipped" line. That is fail-closed and acceptable, but the owner should know a dry run may show fewer images than expected.
3. **`isCharacterType`.** It is used consistently in the page (`page.tsx:48`, both cards), the upload action (`entity-images.ts:81`, via `image-actions.ts`) and the loader (`character-refs-loader.ts:40`). The import script is not consistent (finding 6). Moving the check into code loses nothing: the upload query is still a single `maybeSingle` scoped by `id` and `story_id`, and the loader query is still bounded by `.in('id', touched)` (the chapter's own entity ids) plus `story_id`. Both already used the service role, so no RLS path changed, and `assertMember` still runs first in the upload.
4. **Card.** The Reference images card now renders only when `isCharacter` (`page.tsx:93-108`). Correct.
5. **Tests fail without their code?** The Builder reports 39 failures against the old script, for example codeHashComment. That is consistent with the leaks listed in the last review; I did not re-run it, since a read-only review can't restore old code. The `isCharacterType` tests fail without the helper. The `Character` upload test does not discriminate (finding 8). None of the tests cover findings 1-6.

## Checks (apps/web, run by me)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
```
(no errors)

`npm test` (tail):
```
 Test Files  238 passed (238)
      Tests  3166 passed | 2 skipped (3168)
   Duration  14.44s
```
No failures, including in the other Builders' dice / media-gateway / chapter-illustration areas.

## Not done

No git, build, database or supabase commands. The script was run only against inline made-up strings (by importing `analyzeNote`), never against a folder or database. No `.env*` or campaign files were opened.
