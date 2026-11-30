# Review: reference-image review fixes (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-fixes.md`.

## Verdict: REQUEST CHANGES

All eight bypasses from the first review are now closed, and so are the extra layouts the brief listed. But the fix introduced a new class of leak: a Secret section can now **end too early**. When it does, the Secret heading has already been removed, so the word "secret" is gone and the safety net never fires. A probe found ten made-up layouts where an image found only in a Secret section is returned. Several are ordinary writing: a code block with a `#` comment line, a list followed by a `---` rule. Separately, F3 is only half done: the Reference images uploader still shows on every entity type.

## Findings (ranked)

1. **fix-now (privacy, blocker).** `apps/web/scripts/import-reference-images.mjs:43-57`. The same heading detector that starts a skip also ends it, and it is deliberately loose: it ignores fences, comments and containers. Once `## Secret` is detected, any "heading" at the same or higher level ends the section, including false ones. The safety net (`:91`) checks only the stripped text, and the Secret heading line has already been removed from it, so the net never fires. The probe used inline strings only. Each layout below returned `hidden.png`, with `skipped: false`:
   - `codeHashComment`: `## Secret` / ```` ```bash ```` / `# install` / ```` ``` ```` / image. A `#` comment in a code block counts as an H1.
   - `bareHash`: `## Secret` / `#` / image. A lone `#` counts as an empty H1 (`:49`).
   - `htmlCommentHeadingInside`: `## Secret` / `<!--` / `## Draft` / `-->` / image.
   - `obsidianCommentHeadingInside`: the same with `%%` ... `%%`.
   - `listThenRule`: `## Secret` / `- point one` / `---` / image. CommonMark renders this as a list plus a rule, but the code reads it as a setext H2.
   - `quoteThenRule`: `## Secret` / `> a quote` / `---` / image. Same problem: the code reads a setext H2.
   - `paraThenRule`: `## Secret` / `Plain line` / `---` / image. This is a real setext heading in CommonMark, but owners commonly mean it as a divider.
   - `imageThenRule`: `## Secret` / image / `---`. The image line itself is taken as setext heading text and kept.
   - `boldLabelThenRule`: `**Secrets:**` / `line` / `---` / image.
   - `calloutLazy`: `> [!secret]` / `> text` / image with no `>`. This is a lazy continuation, which may render inside the callout. The callout skip ends on the first unquoted line (`:41`).

   Wanted fix, fail-closed and asymmetric. Starting a skip stays loose, as now. Ending a skip must be strict:
   - (a) While skipping, track fences, `<!-- -->` and `%% %%` blocks. Ignore everything inside them.
   - (b) Only an unindented ATX heading with text (`#{1..level}␠text`, at most 3 spaces, no container prefix) ends the section. Setext lines, HTML headings, bold labels, a bare `#` and quoted or list-prefixed headings never end it.
   - (c) A callout skip ends only at a blank line, or at a non-quoted line that follows a blank line.

   Alternative, simpler and stronger (owner-decision on cost): if the original note matches `/secret/i`, import only images that appear before the first line containing it. Add each probe layout above as a test.

2. **fix-now (F3 incomplete).** `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx:92-105`. The Reference images card is still rendered unconditionally. Only the "Build this character" card (`:88`) is wrapped in `isCharacter`. The done note says both cards use it. Uploads from location and item pages still fail with "Reference images attach to a character in this story." Wrap the card in `isCharacter`, or show a one-line note for non-characters.

3. **owner-decision (F3 rule change).** "Build this character" now uses the exact `=== 'character'` check instead of trim/lowercase. That is consistent with the upload action (`entity-images.ts:80`) and the loader, so I find it acceptable. The catch: any existing entity whose type is stored as `Character` or ` character` loses that card. A quick `select distinct type from entities` would settle it. If such rows exist, normalise the data rather than loosen the rule.

4. **carried owner-decision.** Finding 4 from the first review (the first image is primary only when the character has none yet) is still untouched and still needs the owner's nod.

5. **note (F2).** `isLocalUrl` (`:101-106`) is correct. Probe results:
   - accepted: `[::1]`, `LOCALHOST` (the parser lowercases it), `HTTP://127.0.0.1`, `127.1` (normalised to 127.0.0.1, so genuinely local), `user:pw@localhost`
   - rejected: `127.0.0.1:1@evil.example`, `127.0.0.1.evil.com`, `localhost.evil.com`, `[::ffff:127.0.0.1]`, `0.0.0.0`
   - parse errors (`''`, `http://%zz`, `not a url`) return false, so it fails closed

   Rejecting `0.0.0.0` is fine, since the local stack uses 127.0.0.1. The `'::1'` comparison is dead code (`hostname` keeps the brackets), but harmless.

## Answers to the questions

1. **Privacy.** The brief's layouts are all handled: trailing `#`s, a tab indent, `Secret` among other words, nested lower headings, Secret as the last line, CRLF, uppercase, an HTML comment containing the heading, a heading inside a list item, a `%%` comment containing the heading. Where the stripper doesn't parse one of these (comment, list item), the safety net skips the whole note. The net also covers image file names and wiki embeds (`secret-form.png` and `my%20secret.png` both cause the note to be skipped), because it tests the whole stripped text, embeds included. It prints only `- <note name>: skipped (possible Secret content)`, with no note text (`:210`). **But the net is not reached when a Secret section ends early** (finding 1). In that case, Secret-only images are returned.
2. **F2.** Correct; see finding 5.
3. **F3.** The exact rule is acceptable (finding 3), but the uploader is not hidden (finding 2).
4. **F5.** The note-folder candidate and the root fallback are both checked with `isInside` before the final `realpath` check. Then `realpathSync` plus `isInside` catches symlinks. `..` is refused, and so are absolute paths and drive letters. Encoded paths are decoded only for markdown links (before the checks). Wiki targets are not decoded, so `%2e%2e` is a literal file name, which is safe. Slash embeds stay inside the root.
5. **F6.** `experimental.serverActions.bodySizeLimit` is the documented Next 16 option (`node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/serverActions.md:59-74`, which uses `'3mb'` as an example string). 3 MB gives headroom for multipart overhead on a 2 MB file, which is reasonable. The action still refuses files over 2 MB: `checkReferenceUpload` (`character-refs.ts:82`) runs before upload, with a test at `entity-images.test.ts:176`. The `listEntityImages` story filter (`entity-images.ts:117`) is correct, and the mock honours it (`entity-images.test.ts:56`).
6. **F7.** Honest. `ctx.skip()` shows up as a skipped test, and the full run now reports 2 skipped.
7. **Do the tests fail without their code?**
   - The 11 layout tests: yes. The Builder swapped in the old filter and 11 failed (done note).
   - The `isLocalUrl` userinfo case: yes. It would fail with the old regex.
   - The wiki-slash-from-root test: yes. `art/mira.png` doesn't exist under `notes/`, so it needs the fallback.
   - The story-filter test: yes. The mock only filters when `story_id` is set.
   - None of the tests cover the early-end leaks in finding 1.

## Checks (apps/web, run by me)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

exit 0
```

`npm test` (tail):
```
 FAIL  src/app/stories/[storyId]/chapter-images-data.test.ts > buildChapterImageViews > shows queued and failed rows to managers only
AssertionError: expected [ 'failed', 'failed' ] to deeply equal [ 'queued', 'failed' ]
 ...
 Test Files  2 failed | 232 passed (234)
      Tests  3 failed | 3082 passed | 2 skipped (3087)
exit 1
```
All 3 failures are in `chapter-illustration.test.ts` and `chapter-images-data.test.ts`, which belong to the other Builder's in-flight area. They are not from this change. No failures in files this change touched.

Probe: `probe.mjs` in my scratchpad imported `analyzeNote`/`isLocalUrl` and used made-up inline strings only. Results are as listed above.

## Not done

No git, build, database or supabase commands. The script was not run against any folder or database. No `.env*` or campaign files were opened.
