# Done: campaign import audience fixes, round 2

**Builder:** Claude Sonnet  **Date:** 2026-11-23  **Handoff:** `2026-11-23-builder-campaign-import-config-audience-fixes-2.md`

## Items
- **A:** `sectionEnd` now lets a setext candidate end a private section only when a blank line comes directly before the candidate paragraph (`end > from && !lines[end-1].trim()`). `canary\n---` right under private body text stays private (ATX h4, h3 with `===`, and a private setext section).
- **12:** both real-file reconstruction tests now call `interleaves(input, pub, privatePieces)` instead of counting newlines. They pass on all real files.
- **B/C:** emphasis limit raised to `[*_]{0,3}` in `marker` and `headingLabel`. `headingLabel` lookahead is now `(?![\p{L}\p{N}])`. Covers `***GM-private***:`, `**_GM-private_**:`, `_**GM-private**_:`, `## ***GM-private***`, `## **_GM-private_**`, `## GM-private's notes`, `## GM-private.`, `## GM-private, notes`, `## GM-private-notes`, and the setext possessive form. `GM-privateer` and `GM-privately` stay public (new test).
- **E (blank run):** footnote continuation now skips the whole blank run before checking for a 4-space indent. The 2-space variant is untouched (owner decision).
- Left alone: D, double BOM, code-span heading, escaped hyphen, owner items 5, 7, 9, 10, 14, 15, 16, and the round-2 test that pins D.

## Files changed
- `apps/web/src/lib/import/campaign-audience.ts`: regexes at lines 10-11, `sectionEnd` setext condition (about lines 57-60), footnote blank-run loop (about lines 168-173).
- `apps/web/src/lib/import/campaign-audience.test.ts`: lines 53 and 113 (interleave), 15 new leak cases in the `leaks` table, one new keep-public test for words containing the label.
- `entity-block-parser.ts`: not touched.

## Checks
Before the code change (new tests only): `Tests  16 failed | 47 passed (63)` in `campaign-audience.test.ts`. The 16 failures were the new cases for A, B, C and E (the real-file interleave tests already passed). Failing names included rule after ATX body, rule after h3 body, rule after setext body, triple and mixed emphasis labels, six heading-label forms, setext possessive, footnote after 2 and 4 blank lines. The case "rule after a second private body paragraph" was among them.

After the change:
```
npx vitest run src/lib/import
 Test Files  23 passed (23)
      Tests  304 passed (304)

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
exit=0

grep -i -n "hunter\|naruto" campaign-audience.ts entity-block-parser.ts
(no output) exit=1
```
Real-file entity counts unchanged: the `split then configured parse` block asserts 25/1/3, 17/1/4 and 37/11/9 and passes.

## Skipped / differs from the handoff
- I removed my own test case "rule after a second private body paragraph" (`## GM-private\nfirst\n\ncanary\n---`). Here a blank line precedes `canary`, so it reads as a real setext H2 heading, indistinguishable from the `Next\n----------` form the review requires to end a private section. It passes the interleave check but leaks by design under that rule. If the owner wants this failed closed too, the keep case for a private section stopping at a setext heading would have to go. Owner decision.
- No database, model, network or build step was run. No git commands that change anything. No `.env*` read. No GM-private campaign text quoted.

## Review
REVIEW GATE: a model other than Claude Sonnet re-checks this work.
