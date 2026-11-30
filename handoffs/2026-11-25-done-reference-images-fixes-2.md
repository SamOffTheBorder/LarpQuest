# Done: reference images fixes 2 (Builder, Claude Sonnet)

Handoff: `handoffs/2026-11-25-builder-reference-images-fixes-2.md`

## What was done
1. Secret sections now end strictly (`apps/web/scripts/import-reference-images.mjs`, new `scanNote`). Start detection stays loose. Inside a Secret section code fences (backtick or tilde), `<!-- -->` and `%%` blocks are ignored. Only a plain unprefixed ATX heading of the same or higher level ends a heading section. A callout-started section ends at the first blank line outside a block. Unclosed fences or comments run to the end of the note.
2. Second safety net in `analyzeNote`: every Secret start and strict end is recorded. Each image line is "allowed" only if there is no earlier start or a strict end after the last start. If that disagrees with what the stripper kept, the whole note is skipped (refs empty, `skipped: true`, reported by file name only). The first net (the word "secret" left after stripping) is unchanged.
3. Tests: `src/lib/engine/import-reference-images.test.ts` has 17 inner layouts (code-fence hash, tilde fence, bare `#`, HTML comment and `%%` with heading inside, list/quote/paragraph then `---`, setext `===`, HTML heading, quoted/list/indented heading, bold label, `#Draft`, unclosed fence/comment), each as heading-section and callout-section (lazy and blank-line variants), plus rule cases, strict-ATX-only end, an ending heading that is itself Secret, and unclosed fence/comment/`%%`. All made-up text.
4. Reference images card on the entity page only for characters (`entities/[entityId]/page.tsx`).
5. `isCharacterType(type)` in `src/lib/engine/character-refs.ts` (trim, lowercase, equals `character`), used by the page, `uploadEntityImage` (`entity-images.ts`) and the reference loader (`character-refs-loader.ts`). Both server paths now select the type and check in code instead of SQL `.eq('type','character')`, because the local DB holds 6 `Character` rows next to 77 `character`. Tests added for the helper and `entity-images.test.ts` mock now returns `Character`.

## Files changed
- apps/web/scripts/import-reference-images.mjs
- apps/web/src/lib/engine/import-reference-images.test.ts
- apps/web/src/lib/engine/character-refs.ts
- apps/web/src/lib/engine/character-refs-loader.ts
- apps/web/src/lib/engine/entity-images.ts
- apps/web/src/lib/engine/entity-images.test.ts
- apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx

## Checks
- New tests against the OLD script (temporary copy, since deleted): 39 failures, for example
  `AssertionError: expected [ 'a.png', 'hidden.png' ] to not include 'hidden.png'` (codeHashComment).
- `npx vitest run src/lib/engine/import-reference-images.test.ts` (new code): `Tests 62 passed | 1 skipped (63)`.
- `npm run typecheck` (apps/web): `> tsc --noEmit`, exit 0, no errors.
- `npm test` (apps/web), final run:
  `Test Files 238 passed (238)` / `Tests 3164 passed | 2 skipped (3166)` / `Duration 13.03s`.
- An earlier full run had one failure: `src/cf-safety.test.ts > runs the guard ... rejects env entries` (5388 ms, looks like a timeout). It passed on rerun. Not related to this change.
- Failures in `chapter-illustration.test.ts`, `chapter-images-data.test.ts` and `illustration-actions.test.ts` belong to the other Builder; none occurred in the final run.

## Test adjustments worth knowing
- For the callout blank-line variant the stripper alone (correctly) keeps an image after the blank line; the second net skips the note, so those tests assert on `analyzeNote` and `extractImageRefs` only.
- For the HTML heading fail-closed layout the stripper does not recognise the start; the first net skips the note, so the stripped-text assertion is omitted there.

## Skipped / not done
- No `.env*` read, no build, database or supabase commands, script never run on real folders, no git, no new dependency, no model calls.

## Open questions for the owner
- A callout followed by any later image skips the whole note by design (the two methods disagree). Acceptable?
- `Character` rows in the local DB are now handled in code. Should they be normalised to `character` in a later migration?
- Carried decision: "first image is primary only when none exists" rule is still unresolved.
