# Done: campaign import, audience split fixes (privacy review part 1)

**Builder:** Claude Sonnet  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-campaign-import-config-audience-fixes.md`

## What was done, finding by finding

`campaign-audience.ts` was rewritten in full (a patch script failed on regex escapes; the file is untracked, so there is no git baseline). Grammar widened as the handoff asked: the private label is recognised inside `*`, `_`, `**` and `__` emphasis, with optional spaces before the colon. Each fixed form fails closed and has a regression test in the `audit fixes: latent Markdown forms` block of `campaign-audience.test.ts`.

| Leak form | Fix | Test |
|---|---|---|
| Setext heading (`=` and `-` underline) with a private label | Setext headings are boundaries; a private-label setext heading takes its whole section, which ends at the next heading of the same or higher level (ATX or setext) | equals, dashes, colon variants, and the section-end test |
| Label in `_`, `__` or single `*` emphasis, inside or outside the colon | Marker regex allows `[*_]{0,2}` around the label | underscore, double underscore, single star, outside-colon cases |
| Same emphasis forms in a heading | `headingLabel` accepts the same wrappers | three heading cases |
| Space before the colon, including bold label then spaced colon | `[ \t]*` before the colon | two cases |
| BOM before a private heading | BOM ignored for classification only; bytes preserved | BOM leak case plus "keeps the byte order mark in the output bytes" |
| Lazy blockquote continuation (unprefixed lines after a private quote line) | Private quote consumes lazy lines until a blank line, heading, list item, fence or quote | single and multi-line cases, plus a public-quote control that stays public |
| Footnote definition continuation | Footnote branch owns indented, blank-then-indented and lazy continuation, splitting at the marker | continuation case, plus a markerless footnote that stays public |
| List item in underscore emphasis | Covered by the shared marker regex | list case |

Test gaps closed:
- Real-file reconstruction now checks that public plus private pieces interleave back to each input exactly, in order (`interleaves` helper), and compares total length. The newline-count assertion is gone. This holds for the real files.
- `entity-block-parser.test.ts` has a new `split then configured parse` block: loads the real config, splits the real entity files, runs the configured parser on the public text. Counts (entities / skipped / needsApproval) are locations 25/1/3, factions 17/1/4, canon 37/11/9, unchanged. It also asserts no private block's first line appears in any entity description, and a synthetic `#### GM-private` child under an entity is removed from the description and kept on the private side.
- Pins added: CRLF and trailing-hash behaviour; a bare mention, a mention with no colon and a longer word stay public.

`entity-block-parser.ts` needed no change (the configured parser works on already-split public text).

Fix-now items fixed: all 10 latent-leak items marked fix-now plus the 3 test gaps. This widens round-2 decision 1 as instructed.

## Files changed
- `apps/web/src/lib/import/campaign-audience.ts` (rewritten)
- `apps/web/src/lib/import/campaign-audience.test.ts` (helper, two real-file tests tightened, 17 leak cases plus 6 behaviour tests)
- `apps/web/src/lib/import/entity-block-parser.test.ts` (imports plus new describe block)

## Checks (real output)

Before-change evidence: the previous splitter was reconstructed from my earlier read of it and run against the new test file. 19 tests fail on it, 27 pass:
```
Tests  19 failed | 27 passed (46)
```
Failing names include all setext, emphasis, spaced-colon, BOM (two), lazy continuation (two), footnote continuation, list-in-underscore and setext-section-end tests. The temporary old copy lived in the scratchpad and the new file was restored and verified byte-identical afterwards. The reconstruction is from memory of the old file, not a git copy, so it is close but not guaranteed identical.

After the change, from `apps/web`:
```
npx vitest run src/lib/import
 Test Files  23 passed (23)
      Tests  288 passed (288)

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
(no output, exit 0)

grep -i -n "hunter\|naruto" campaign-audience.ts entity-block-parser.ts
(no output, exit 1)
```

## Failed or skipped
- Nothing failed in the final runs.
- The "before" evidence is a reconstruction (see above), because `campaign-audience.ts` is untracked.
- Not run, per instructions: `run-import.ts`, any database command, any model call, any git command. No `.env*` read. No tasks ticked.

## Owner-decision items left alone
Review items 5 (front matter before banner), 7 (mid-heading marker), 9 (HTML comments), 10 (Unicode label variants), 14 (numbered heading starting with the label), 15 (unclosed fence and `Not-` prefix: accept or diagnose) and 16 (accept). Behaviour for these is unchanged.
