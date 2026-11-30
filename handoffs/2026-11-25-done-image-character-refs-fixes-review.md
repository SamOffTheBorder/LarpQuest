# Re-review: character refs fixes (2026-11-25)

Reviewer: Claude Opus 5.5 (the Builder was Claude Sonnet). Brief: `handoffs/2026-11-25-reviewer-image-character-refs-fixes.md`. This was a read-only review; only this note was written.

## Verdict: REQUEST CHANGES

Five of the six items are fixed correctly. The storage path check (item 2) can be bypassed with `..` segments. `storage-js` puts the path into the URL without encoding it (`_getFinalPath` returns `${bucketId}/${path}`), and URL parsing resolves the dot segments. I checked this: `new URL('http://h/storage/v1/object/b/story-1/a/../../story-2/a/1.png').pathname` is `/storage/v1/object/b/story-2/a/1.png`. A path can even leave the bucket. This is a one-line fix. Everything else is approved.

## Checks (apps/web, run by the reviewer)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT typecheck: 0
```
`npm test`:
```
 Test Files  229 passed (229)
      Tests  2977 passed | 1 skipped (2978)
   Duration  11.75s (transform 11.29s, setup 0ms, import 38.20s, tests 49.80s, environment 25ms)
EXIT test: 0
```

## Findings, ranked

1. **fix-now (low severity, but it defeats the fix): the prefix check accepts `..`.** `apps/web/src/lib/engine/character-refs-loader.ts:35`. A path such as `${storyId}/${entityId}/../../<otherStory>/<entity>/x.png` passes `startsWith`, and the download then fetches the other story's object (or another bucket's, with one more `..`). Fix: also reject any path with a `.` or `..` segment, an empty segment (`//`), a backslash, `%` or a control character. The simplest form is `/^[^/]+\/[^/]+\/[A-Za-z0-9._-]+$/` together with the existing prefix and `!segments.some(s => s === '.' || s === '..')`. Add a `..` case to the test at `character-refs.test.ts:195`. Exploiting this still needs a member insert policy that is not available today (see the first review, finding 2), so this is defence in depth, but the check as written does not provide it.
2. **low (owner-decision or fix-now, cheap): names that differ only by case, or exact duplicate names, now resolve to one entity chosen at random.** `character-refs.ts:46-52`. "Rose" and "ROSE", or two characters both called "Mira", have equal length. The case-insensitive match picks whichever comes first, masks it, and the other is never picked. Before the fix, both were sent. The order comes from the `entities` query, which has no `.order(...)` (`character-refs-loader.ts:23-24`), so the winner is not deterministic. Possible fixes: add `.order('created_at')`, or add an id tie-break to the sort so the result is at least stable. Whether two same-named characters should send no reference at all, since the match is ambiguous, is an owner call.
3. **low (note only): masking can create a boundary in one rare case.** The masked span becomes spaces, which count as a boundary. A shorter name that begins or ends with punctuation and touches a longer match with no space between them can then match where it would not have matched before (for example a name "J." in "J.Mary Jane" once "Mary Jane" is masked). Masking cannot destroy a boundary, because spaces are always non-word characters. For realistic names a letter-final short name cannot touch a longer match, because the longer match's own lookbehind would have failed. I would accept this as is. Masking with a letter-class placeholder would close the gap if anyone cares.
4. **low (test claim slightly overstated):** `character-refs.test.ts:175`. Removing `.eq('story_id', storyId)` from the `entities` query or from the `entity_reference_images` query would not fail any test. `pickDepictedCharacters` filters on `story_id` again, and the new path check drops the other story's row. The chapter story filter, the `type='character'` filter and the `in('id', touched)` filter are each caught. Since the guards are layered, this is acceptable, but the done note's claim that the test "fails if the story filter is removed" is only true for the chapter query.

## Answers to the brief's questions

1. **Each item:**
   - (1) Overlap: fixed. Longest names first, the match is blanked with the same length so indexes stay valid, and the order of first appearance is kept. "Mary greets Mary Jane" still picks both.
   - (2) Path check: present, but it can be bypassed (finding 1).
   - (3) Wording: fixed. "Use the reference images where provided..." holds on agy, and "image N is Name" is kept.
   - (4) Comment: now accurate (`character-refs-loader.ts:40-41`).
   - (5) Sniffing: fixed in the loader, so both routes benefit.
   - (6) Tests: the mock now enforces `eq`/`in`, and the projection test exists (see finding 4 and answer 5).
2. **Overlap masking:** it never destroys a boundary. It can create one only next to punctuation-edged names (finding 3). Names that differ only by case collapse to one entity, and which one is not deterministic (finding 2).
3. **Storage path:** a story id that is a prefix of another is safe, because the trailing `/` is part of the prefix. A doubled slash after the prefix stays inside the folder and is harmless, though untidy. `..` is not safe (finding 1).
4. **Sniffing:** the signatures are correct. PNG is `89 50 4E 47 0D 0A 1A 0A`. JPEG is `FF D8 FF`. WebP is `RIFF` at 0-3 and `WEBP` at 8-11. A mismatch hits `continue` at `character-refs-loader.ts:48`, so the image is skipped, not sent.
5. **Do the tests fail without their fixes?**
   - Each of these fails against the pre-fix code: overlap (`:79`, which would pick both), wording (`:119`), path outside the story (`:195`, which would download `story-2/a/1.png`), byte/type mismatch (`:206`, which would send JPEG bytes labelled PNG), and the projection test (`chapter-illustration-refs.test.ts:117`). The projection test passes `##` only if the loader receives the render-time projected prompt; the unprojected `freshPrompt` would end in a single `#`.
   - These would still pass: the "both appear" test (`:86`), since it passed before the fix too, which is fine; and removing the story filter on the `entities` or `images` queries (finding 4).
   - The sniff unit test (`:92`) tests new code, so it has no "before" state.
6. **Privacy is unchanged.** Candidates still come only from `chapters.entity_ids` (scoped by `eq('story_id')`), filtered to characters in this story, and matched against the prompt the loader receives. The new test shows that this prompt is the GM-stripped, render-time projected one. `chapter-illustration.ts` was not touched.

## Owner questions

- New: when two characters share a name, or the names differ only by case, should both, either or neither send a reference? (Finding 2)
- Carried forward: retry without references on a text-only model; which uploads count as a character's reference image.
