# Reviewer handoff: reference-image review fixes (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-reference-images-fixes-review.md

## Read first

- The original review: `handoffs/2026-11-25-done-reference-images-migration-review.md`
- Brief: `handoffs/2026-11-25-builder-reference-images-fixes.md`; Builder's done note: `handoffs/2026-11-25-done-reference-images-fixes.md`
- Changed (under `apps/web`): `scripts/import-reference-images.mjs` (+`.d.mts`), `next.config.ts`, `src/app/stories/[storyId]/entities/[entityId]/page.tsx`, `src/lib/engine/entity-images.ts` (+test), `src/lib/engine/import-reference-images.test.ts`

## Questions

1. Most important, privacy: can any image that appears only inside a Secret section still be selected? Try the layouts from the original review and anything else you can think of (headings with trailing `#`s, tabs, `Secret` in a heading with other words, nested lower headings inside the Secret section, a Secret heading as the last line, CRLF line endings, uppercase, HTML comments, a heading inside a list item, Obsidian `%%` comments). Feed only made-up text to the parsing functions; never real notes. Is the "secret still present → skip the whole note" safety net reached on every path, including image file names and wiki embeds? Does it print no note text?
2. F2 local URL check, including IPv6 brackets, `0.0.0.0`, uppercase hosts, and parse errors (fail closed).
3. F3: the build-character card change also follows the exact `'character'` rule; acceptable?
4. F5 slash embeds stay inside the root (symlinks, `..`, encoded paths).
5. F6: is `experimental.serverActions.bodySizeLimit` the right Next 16 option (check `node_modules/next/dist/docs/`)? Is 3 MB reasonable? Does the action still refuse files over 2 MB? `listEntityImages` story filter correct?
6. F7 symlink test skips honestly.
7. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, don't run the script against anything but made-up fixtures, no `.env*` reads, never open campaign folders, no real model calls. Another Builder is editing image prompts, chapter illustration, chapter images and settings, and another review covers the agy bridge; failures in `chapter-illustration.test.ts`, `chapter-images-data.test.ts`, `illustration-actions.test.ts` are not this change; say so. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
