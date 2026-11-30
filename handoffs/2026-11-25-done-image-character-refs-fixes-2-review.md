# Review: character refs fixes, round 2 (2026-11-25)

Reviewer: Claude Opus 5.5. The Builder was Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-image-character-refs-fixes-2.md`. This was a read-only review; only this note was written.

## Verdict: APPROVE

All three findings from round 1 are fixed, and the tests for them would fail without the fixes. One low issue in this diff: the in-code timestamp sort uses `localeCompare`, which in a rare case disagrees with the database's order. The result is still deterministic, so this is not a blocker. Separately, the entity image upload path (not part of this diff) has a gap worth a later fix-now job: see finding 2.

## Checks (apps/web, run by the reviewer)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT typecheck: 0
```
`npm test`:
```
 Test Files  232 passed (232)
      Tests  3021 passed | 1 skipped (3022)
   Duration  17.50s (transform 26.39s, setup 0ms, import 58.22s, tests 71.09s, environment 24ms)

EXIT test: 0
```

## Findings, ranked

1. **low, fix-now (cheap, can ride with the next job): `localeCompare` on `created_at` can put timestamps out of time order.** `apps/web/src/lib/engine/character-refs-loader.ts:39-40`. PostgREST returns `timestamptz` with trailing fractional zeros trimmed, and a whole-second value has no fraction at all. ICU collation puts `.` before `+`, so `'…10:00:00+00:00'.localeCompare('…10:00:00.5+00:00')` returns `1`. I ran this in node: localeCompare gave `1`, plain `<` gave `-1`. The in-code sort runs after the query's `.order`, so it decides. When two same-name rows fall in the same second and one is on an exact second, the newer row wins instead of the older one. The pick is still deterministic, so finding 2 of round 1 is met. Fix: compare with plain `<`/`>` (code-unit order matches the ISO format here), or `Date.parse` with the id tie-break. The `id` comparison is fine: UUIDs are lowercase hex, and ICU order for `0-9a-f` matches Postgres uuid order.
2. **medium, fix-now in a later job (not this diff): the entity image upload trusts client-supplied `entityId` and `file.type`, and writes with the service role.** `reference-images.tsx:32` binds `uploadEntityImageAction` to `storyId, entityId` in a `'use client'` component, so both arguments are under the caller's control. `uploadEntityImage` (`apps/web/src/lib/engine/entity-images.ts:75-82`) checks story membership only, then builds `${storyId}/${entityId}/${uuid}.${extension}` and uploads before the row insert. An `entityId` containing `../` resolves the same way the round-1 `..` escape did (storage-js does not encode the path), so a member could write a new object into another story's folder or another bucket. It cannot overwrite, because the name ends in a fresh UUID and upsert is off. The row insert then fails on the uuid/FK, and an orphan object remains. The content type is also stored unchecked (for example `text/html`, `image/svg+xml`). The round-2 loader refuses such paths and checks the bytes, so the render path is safe. The risk is junk or hostile objects in storage. Suggested job: require `entityId` to be a UUID of an entity in `storyId` before uploading, add a png/jpeg/webp allow-list, sniff the bytes with `sniffReferenceImageType` before uploading, and take the extension from the sniffed type. Exploiting either gap needs a story member account.
3. **note only: the query-side `.order('created_at').order('id')` is not covered by a test.** The fake ignores `.order`, so only the in-code sort is tested. Since the in-code sort decides, this is fine. Once finding 1 is fixed, the two will also agree.

## Answers to the brief's questions

1. **Path check: closed.** The file part after `<story>/<entity>/` must match `^[A-Za-z0-9._-]+$` and must not be `.` or `..`. That leaves no `/`, so there is no extra segment, no `//`, and no `..` segment anywhere after the prefix. Backslash, `%` (so no `%2e%2e`), whitespace and control characters fail the class. A name such as `...` or `a..b` is allowed, but URL parsing only resolves `.` and `..`, and I checked that `new URL('http://h/b/s/a/...').pathname` stays `/b/s/a/...`. The prefix itself comes from the caller's `storyId` and the row's `entity_id` (a uuid column filtered with `in('id', depicted)`), so it cannot carry `..`. Real uploads are `${storyId}/${entityId}/${randomUUID()}.${subtype}`, which gives `uuid.png`, `uuid.jpeg` and `uuid.webp`. All of them match. Only subtypes with characters such as `+` (for example `svg+xml`) are refused, and those are not reference types anyway. All 10 cases in `character-refs.test.ts:219-239` would download under the old `startsWith`-only check, and now none do.
2. **Ordering: deterministic in both places.** They agree except in the edge case in finding 1, where the in-code sort wins. `pickDepictedCharacters` sorts by name length with `Array.prototype.sort`, which is stable, so equal-length names keep the loader's order (`character-refs.ts:46`). The test at `character-refs.test.ts:241-259` feeds three row orders and expects `y` each time (same date as `z`, id tie-break). Without the in-code sort, the pick would follow arrival order and the test would fail.
3. **Filter assertions: yes.** The fake logs each query's `eq` pairs (`character-refs.test.ts:19,31`), `reset()` clears the log (`:147`), and the test at `:209-217` requires `['story_id', STORY]` on every `chapters`, `entities` and `entity_reference_images` query. The fixture names Mira Vale and Tobin, so the images query does run. Removing any one of the three `.eq('story_id', storyId)` calls fails the test. The done note's correction of the round-1 claim is accurate.
4. **`image-prompts.test.ts` fake: behaviour-neutral.** One line, `order() { return builder; }` (`:118`), the same shape as the existing `in()`. No assertion was changed. The Builder's root cause is right: the loader threw on the missing `.order`, caught it, and logged a second `console.warn`, which broke the warn-count assertion. With the stub, the original assertion holds.
5. **Upload allow-list: fix-now in a later job.** I would bundle it with the `entityId` check (finding 2), which is the more serious half. It is not urgent for the render path, because the loader already refuses bad paths, types and bytes.

## Owner questions

- Carried forward: when two characters share a name, or the names differ only by case, should both, either or neither send a reference? (The current behaviour is that the oldest row wins.)
- Approve a small hardening job for the entity image upload (finding 2)?
