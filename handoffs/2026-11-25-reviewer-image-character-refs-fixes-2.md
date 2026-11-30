# Reviewer handoff: character refs fixes round 2 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-image-character-refs-fixes-2-review.md

## Read first

- Your previous review: `handoffs/2026-11-25-done-image-character-refs-fixes-review.md`
- The fix brief: `handoffs/2026-11-25-builder-image-character-refs-fixes-2.md`
- The Builder's done note: `handoffs/2026-11-25-done-image-character-refs-fixes-2.md`
- Changed files: `apps/web/src/lib/engine/character-refs-loader.ts`, `character-refs.test.ts`, `image-prompts.test.ts` (a chainable `order()` added to its fake)

## Questions to answer

1. Path check: does the strict `<story>/<entity>/<file>` pattern close the `..` escape and the other cases (empty segment, backslash, `%`, control characters, extra slashes)? Does it reject any path the real upload code writes for png, jpeg or webp (`entity-images.ts:78`, `image-actions.ts:19-22`)?
2. Ordering: is the same-name pick deterministic in both the query and the in-code sort, and do they agree?
3. Do the new filter assertions fail if the story filter is removed from each of the three queries?
4. Is the `image-prompts.test.ts` fake change behaviour-neutral (no assertion loosened)?
5. Upload: the Builder found no content-type allow-list on entity image upload. Rate it: fix-now in a later job, or note only?

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- Other Builders may be editing Voice Lab files, settings pages and `src/lib/world-map/`. If a test fails there, say so and judge this change on its own diff.
- Run `npm run typecheck` and `npm test` from `apps/web` and paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
