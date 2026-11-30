# Builder handoff: reference-image fixes, round 2 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-reference-images-fixes-2.md

## Why

The fix review `handoffs/2026-11-25-done-reference-images-fixes-review.md` requested changes. Finding 1 is a privacy blocker: a Secret section can be ended early by a false "heading" (code-fence comment, lone `#`, `---` under a line, a heading inside an HTML or `%%` comment, a lazy line after a callout). Once the `## Secret` line is gone, the safety net no longer sees the word, so the image leaks.

## Read first

- The review above (findings 1-3 and the probe list in it)
- `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`), `apps/web/src/lib/engine/import-reference-images.test.ts`
- `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx`, `image-actions.ts`, `apps/web/src/lib/engine/character-refs.ts` and wherever the loader checks `type === 'character'`

## Scope

1. **End Secret sections strictly (F1).** Starting a section stays loose, as now. While inside a Secret section: ignore everything inside code fences, `<!-- -->` and `%%` blocks; only a plain, unprefixed ATX heading (`#` to `######`, a space, then text) of the same or higher level ends the section. Setext underlines, `---`, HTML headings, bold labels, a bare `#`, and quoted or list-prefixed headings never end it. A callout-started Secret section ends only at the first blank line after the callout. An unclosed fence or comment runs to the end of the note (fail closed).
2. **Second safety net.** Record whether any Secret start was found. If one was, also refuse every image that appears in the original note at or after the first Secret start line unless it sits after a strict ending heading as defined in 1. If the two methods disagree about an image, skip the whole note (report by file name only).
3. Add every probe layout from the review as a test (made-up text only), plus each one for the callout case. Show they fail against the current code (revert temporarily, paste the failure, restore).
4. **Reference images card on characters only (F2).** The Reference images card in `page.tsx` renders only for characters, like the Build card.
5. **Character type check (F3).** The local database has 6 entities typed `Character` (capital C) beside 77 `character`. Add one helper `isCharacterType(type)` (trim, lowercase, equals `character`) and use it in the page cards, the upload action and the reference loader so all three agree. Test it.

## Out of scope

The migration, `database.types.ts`, `next.config.ts`, the agy bridge, image prompts, chapter illustration and images, settings, dice, turns.

## Rules

No `.env*` reads, no build, database or supabase commands, never run the script against real folders (fixtures only), never open campaign folders, no git, no new dependency, no real model calls. Another Builder is editing chapter illustration/images and settings; failures in `chapter-illustration.test.ts`, `chapter-images-data.test.ts`, `illustration-actions.test.ts` are theirs; say so.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note.

## If blocked

Write the done note saying what blocked you, then stop.
