# Review: character references on chapter image renders (2026-11-25)

Reviewer: Claude Opus 5.5 (Builder was Claude Sonnet). Brief: `handoffs/2026-11-25-reviewer-image-character-refs.md`. Read-only review; only this note was written.

## Verdict: REQUEST CHANGES

The privacy path is sound and nothing GM-private reaches the prompt or the request. Two small fix-now items: overlapping names send the wrong character's image, and the loader trusts `storage_path` under a service-role download. The rest are low-severity items and owner decisions.

## Checks (apps/web, run by the reviewer)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT typecheck: 0
```
`npm test`:
```
 Test Files  228 passed (228)
      Tests  2965 passed | 1 skipped (2966)
   Duration  11.38s
EXIT test: 0
```
(The count is 6 higher than the Builder's 2959 because the concurrent Voice Lab job added tests. Nothing failed.)

## Findings, ranked

1. **fix-now (medium): overlapping names pick the wrong character.** `apps/web/src/lib/engine/character-refs.ts:37-50`. Each candidate is matched on its own, so a prompt that names only "Mary Jane" also matches an entity called "Mary". Because "Mary" is followed by a space, the `(?![\p{L}\p{N}])` lookahead passes. Mary's image is then sent as a reference, and it can take one of the 3 slots. That is exactly the mix-up the owner asked to prevent. Fix: match longer names first and mask the matched spans before testing shorter names, or reject a match that falls inside a longer candidate's match. Add a test with "Mary" and "Mary Jane".
2. **fix-now (low, defence in depth): the loader does not check `storage_path`.** `apps/web/src/lib/engine/character-refs-loader.ts:29-38`. The download runs with the service-role client, so storage RLS does not apply, and the path comes from a table row. Today only `entity-images.ts` writes these rows, with `${storyId}/${entityId}/...`. The table's member insert policy (`20260908000001_entity_reference_images.sql:33`) only stays closed because `is_story_member` is revoked from `authenticated`. If that policy is ever re-pointed at `can_read_story`, a member of story A could insert a row whose path points into story B, and story B's image would go to the model. Fix: skip any row whose `storage_path` does not start with `${storyId}/${entity.id}/`.
3. **low (fix-now, cheap): the agy route gets a misleading instruction and an unused payload.** `media-gateway.ts:137` sends the image parts to the bridge, and `agy-image-bridge.mjs` validates them, then drops them. `withCharacterReferences` (`character-refs.ts:68`) still tells the model to keep each character "exactly as shown in their reference image", but agy never sees an image. Either word the line so it holds without images, or drop the image parts and the "as shown" wording on routes that cannot accept image input (a per-route capability in `IMAGE_ROUTES`, not a branch). The limitation itself is stated honestly in the done note and in the bridge comment (`agy-image-bridge.mjs` above `runJob`), and nothing is faked.
4. **low: a comment in the loader is wrong.** `character-refs-loader.ts:36` says that candidates beyond the cap are fetched if an earlier download fails. They are not, because `capReferences` cuts the list to 3 before any download. A failed or oversized download leaves fewer references with no fallback (the test at `character-refs.test.ts:107` shows this). Fix the comment, or cap after downloading.
5. **low: the content type is the stored type, not a sniffed one.** `character-refs-loader.ts:40-41` trusts `Blob.type` from Storage. The bridge does sniff the bytes, but the OpenRouter route sends the declared type unchecked. The risk is small because `entity-images.ts` controls uploads. Sniffing the magic bytes, as the bridge does, would be more robust.
6. **owner-decision: no fallback when a model rejects image input.** With references present, an illustrator model on OpenRouter that only accepts text input will fail the render, where today it would succeed. Options: retry once without the references (that call also writes `usage_log`), or record which models accept image input.

## Answers to the brief's questions

1. **Privacy: OK.** `renderChapterImage` (`chapter-illustration.ts:234-252`) computes `prompt = projectImageRenderPrompt(freshPrompt)`. Both the loader and `withCharacterReferences` receive that projected prompt. `consumeProjectedPromptProvenance` is unchanged at `chapter-illustration.ts:119-120`, and the `freshPrompt === undefined` guard is still there. Candidates are `chapters.entity_ids`, filtered with `eq('story_id')` and `eq('type','character')` on every query. A name is added to the reference line only if its sanitised form (`safeReferenceName`, which strips GM notes) already appears in the projected prompt. So the text block adds no new text beyond the fixed sentence. No entity fields are sent. RLS is bypassed by the service role, as in the existing worker pattern; the story boundary is enforced by the filters, with the `storage_path` gap in finding 2.
2. **Reference images with no GM-only flag: owner-decision, not a leak today.** `entity_reference_images` rows and objects are readable by every story member (`can_read_story`, `20261124000001_policy_helpers_and_storage.sql:142`). Chapter images reach the same member audience. A reference image therefore reveals nothing to readers who could not already open it in the entity panel. The image does now go to a third-party model provider, as prompts already do. Two things for the owner to decide: whether to add a GM-only flag or a primary flag, and whether only owner or GM uploads should be eligible. Today any member can upload an image for any character, and the oldest image wins, so a player's upload could set another character's look.
3. **Correctness.** Whole-word, case-insensitive matching with `u`-mode escaping is correct: every character escaped is a syntax character, so the `u` flag accepts the escapes. Names with apostrophes, accents or a trailing period work. Overlapping names are wrong (finding 1). Common-word names such as "Will" or "Rose" will match ordinary words, because case-insensitive matching was what the brief asked for. That is a known trade-off and possibly worth an owner decision. The cap of 3, the 1 image per character, the 2 MiB limit and the png/jpeg/webp allow-list are all applied. A loader failure returns `[]` and the render goes ahead (`character-refs-loader.ts:45-48`). With no references, `withCharacterReferences` returns the prompt unchanged, `referenceImages` is omitted, and `messageContent` returns the plain string. The request body is therefore identical on both routes, which the tests confirm.
4. **Gateway: OK.** The OpenAI-style `[{type:'text'}, {type:'image_url', image_url:{url:data-URL}}]` format is the one OpenRouter accepts for image-input models. `usage_log` is still written in the catch block on every failure path, including a fetch error and a non-2xx response with billed usage (`media-gateway.ts:210-215`). Note that the diff also carries the concurrent job's `imageFailureMessage` and unreachable-bridge changes; they are not part of the refs work.
5. **Bridge: OK.** The bridge accepts only inline data URLs (remote URLs are rejected), requires the declared type to match the sniffed type (PNG/JPEG via `sniffImage`, WebP via RIFF/WEBP), allows at most 3 images of at most 2 MiB each, and rejects empty images. `MAX_BODY` is 10 MiB, which fits 3 × 2 MiB × 4/3 plus the prompt. The limit grew from 64 KiB for images that agy then discards, but the bridge is local and token-gated, so this is acceptable. The owner must restart the bridge window to pick up the change.
6. **Tests.**
   - Strong: the gateway tests for both routes and the unchanged-body test (`media-gateway.test.ts`), and the bridge parsing and rejection tests.
   - Weak: in `character-refs.test.ts:17-42` the Supabase mock ignores `eq`/`in`. The story filter, the `type='character'` filter and the `in('id', touched)` filter could all be removed from the loader and its tests would still pass. The "untouched characters never appear" test only covers the pure helper.
   - Weak: `chapter-illustration.test.ts` mocks `loadCharacterReferences` without checking its arguments. Nothing would fail if the loader were given the raw, unprojected prompt, which is the key privacy point. Add an assertion that it receives the projected prompt.
   - Missing: a test for overlapping names (finding 1).
   - The "unchanged with no references" tests guard against regressions and would have passed before the change, which is fine for their purpose.

## Owner questions (carried forward plus new)
- Builder's three questions: aliases column; visibility on entity fields and/or a GM-only flag on reference images; is a name-only agy render acceptable.
- New: should only owner or GM uploads (or a "primary" flag) decide which reference image is used? (Answer 2)
- New: when a model rejects image input, retry without the references, or keep a list of models that accept images? (Finding 6)
