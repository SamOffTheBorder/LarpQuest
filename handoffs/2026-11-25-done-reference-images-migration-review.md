# Review: reference image data, import script, upload hardening (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-migration.md`.

## Verdict: REQUEST CHANGES

The migration, loader and upload hardening are sound. The blocker is question 4: the import script's Secret filter only recognises one heading form, and a probe showed images embedded only in a Secret section get through in eight ordinary Markdown/Obsidian layouts. Fix finding 1 before the Manager runs the script, even as a dry run, on the HxH notes.

## Findings (ranked)

1. **fix-now (privacy, blocker).** `apps/web/scripts/import-reference-images.mjs:21-36` `stripSecretSections` only detects `#`-headings that start in column 0 and sit outside a fence. I ran a probe against the exported functions, using inline strings only and no files. Each case below returned the Secret-only image as an import target:
   - a heading indented 1-3 spaces (`   ## Secret`), which is valid Markdown and renders in Obsidian
   - a setext heading (`Secret` followed by `------`)
   - a heading inside a blockquote (`> ## Secret`)
   - an Obsidian callout `> [!secret] ...` with an embed inside it
   - `<h2>Secret</h2>`
   - a bold label line (`**Secrets:**`)
   - a BOM before the first heading
   - fences. The fence toggle at line 26 flips on any ```` ``` ```` or `~~~` line. So a `~~~` inside a ```` ``` ```` block "closes" it, or an unclosed fence earlier in the note hides a later `## Secret` heading, and everything under it is extracted.

   Wanted fix, fail-closed:
   - (a) detect headings regardless of fence state
   - (b) allow 0-3 leading spaces and `>` prefixes
   - (c) handle setext headings
   - (d) treat a callout whose type or title contains "secret" as a section that lasts until the blockquote ends
   - (e) strip a leading BOM
   - (f) add a safety net: if the stripped text still matches `/secret/i` anywhere, skip that note's images and print `- <note>: skipped (possible Secret content)`, never the text.

   Add each case above as a test. The current Secret test (`import-reference-images.test.ts:19-23`) covers only the happy path.

2. **fix-now (minor).** `import-reference-images.mjs:136`: the local-URL guard is a regex on the raw string, so `http://127.0.0.1:1@evil.example` passes. The text before `@` is userinfo, and the host is remote. Use `new URL(url).hostname` and compare it against `localhost` / `127.0.0.1` / `::1`. The env value comes from the Manager, so the risk is low, but the guard should do what it says.

3. **fix-now (UX regression).** The upload is now limited to characters (as briefed), but `entities/[entityId]/page.tsx:90-103` still shows the Reference images uploader on every entity type. Every upload from a location or item page now fails with "Reference images attach to a character in this story." Hide the uploader (or show a one-line note) for non-characters. Related: the page tests type with `trim().toLowerCase() === 'character'`, while `entity-images.ts:80` and the loader use `.eq('type', 'character')` exactly. Pick one rule.

4. **owner-decision.** The brief says "mark the first image of each note primary". The script marks the first new image primary only when the character has none yet (`:165`, `:179`). That's the only option compatible with the one-primary unique index when several notes map to one character, and the done note says so. It needs the owner's nod, nothing more.

5. **low, functional only (safe).** `resolveImage` (`:81-90`) resolves a wiki embed that contains a slash (`![[art/x.png]]`) relative to the note. Obsidian resolves those from the vault root (or by shortest path), so some will be reported "not found" and skipped. It never escapes the folder. A bare-name wiki embed takes the first basename match in `readdir` order when two files share a name. Acceptable; it prints a skip line.

6. **low, pre-existing, not from this change.** Next 16 server actions are capped at 1 MB by default (`node_modules/next/dist/docs/01-app/02-guides/server-actions.md:83`), and `next.config` sets no `serverActions.bodySizeLimit`. Through the UI, the new 2 MB cap is therefore effectively 1 MB, and files between 1 and 2 MB fail with a framework error rather than the friendly one. Either raise the limit to `'2mb'` or lower the cap. Separately, `listEntityImages` (`entity-images.ts:113-117`) filters by `entity_id` only, with no `story_id` filter. The page guards it today (`page.tsx:42`), but adding `.eq('story_id', storyId)` is cheap defence in depth.

7. **note (tests).** The symlink test (`import-reference-images.test.ts:47`) returns early, and so passes, when the OS refuses to create a symlink. That's likely on this Windows box without Developer Mode, so the symlink check may never actually have run here. The code path (`realpathSync` then `isInside`) is correct by reading.

## Answers to the questions

1. **Migration.** Correct, and schema only: the column defaults touch no data. Adding the not-null `aliases` and `is_primary` columns with constant defaults is fine on existing rows. The partial unique index `(entity_id) where is_primary` is right. The `batch_id` partial index is fine. It is not idempotent (`add column` without `if not exists`), but that's the repo's normal pattern and fine for a single `migration up --local`. RLS: no new tables, and the existing policies on all three tables still gate through `story_members`. The hand-edited types match what generation would produce, apart from cosmetic key order (`is_primary` would sort after `id`). Types: `string[]`, `string | null`, `boolean`, with optional Insert/Update fields.
2. **Loader.** Primary first, else oldest (`orderReferenceRows`). `compareCreatedAt` uses `Date.parse` with an id tie-break, and unparseable values sort last. Alias matching uses Unicode letter/number lookarounds, so "Mira" can't match inside "Miranda". Longest-first masking stops a short alias from matching inside a longer depicted name. Candidates are filtered by `story_id === storyId` (`character-refs.ts:43`), and the query is story- and touched-entity-scoped, so there is no cross-story match.
3. **Upload.** UUID check, then a character-in-story lookup, then a byte sniff (png/jpeg/webp), then the empty/2 MB check, all before `storage.upload`. The path is `storyId/entityId/<randomUUID>.<ext-from-bytes>`, and both ids are validated UUIDs, so no path is built from user text. Membership is checked first (`assertMember`). Note: `file.arrayBuffer()` reads the whole body before the size check, which is bounded by the 1 MB action cap (finding 6).
4. **Script.** Dry run by default; `--apply` is required to write. Remote URLs are refused without the flag (with the bypass in finding 2). The key is never printed. Only file names, note names and character names are printed, plus Supabase error messages. The script checks `..`, absolute paths, drive letters, UNC paths, URL-encoded `..` (decoded before the check) and symlinks (via `realpath`, and `readdir` lists regular files only), so all stay inside the folder. Remote and data URLs are dropped. **Could it upload an image embedded only in a Secret section? Yes**, in the layouts listed in finding 1. With plain `## Secret` headings in column 0 it cannot.
5. **Rules 3 and 8.** No `entity_history` row is needed. `aliases` isn't written by anything here. Reference images and `is_primary` are media rows, not entity state, which matches the existing upload and delete flow (also history-free). No model calls, so no `usage_log`.
6. **Do the tests fail without their code?** Yes, mostly:
   - The upload tests use real UUIDs and assert that nothing was uploaded on rejection.
   - The primary and alias loader tests need the new code.
   - The sub-second case might also pass with plain string `<`, but it would catch a `localeCompare` that ignores punctuation.
   - The Secret test is too narrow (finding 1).
   - The symlink test can silently skip (finding 7).

## Checks (apps/web, run by me)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

exit 0
```

`npm test`:
```
 Test Files  234 passed (234)
      Tests  3050 passed | 1 skipped (3051)
   Duration  14.24s (transform 15.72s, setup 0ms, import 48.53s, tests 65.65s, environment 23ms)

exit 0
```
No failures, including the other Builder's files.

Secret probe: a temp script in my scratchpad imported `extractImageRefs` and fed it inline strings. Results: `unclosedFenceBefore`, `mismatchedFence`, `indentedHeading`, `setext`, `blockquoteHeading`, `calloutSecret`, `htmlHeading`, `boldLabel` and `bom` each returned their Secret-only image. `fenceInsideSecretThenHeading` and `secretsWord` correctly returned nothing. `##Secret` with no space also returned its image, but Obsidian reads that as a tag, not a heading, so it isn't counted as a bypass.

## Not done

No git, build, database or supabase commands. Migration not applied. Script not run against any database or folder. No `.env*` or campaign files opened.
