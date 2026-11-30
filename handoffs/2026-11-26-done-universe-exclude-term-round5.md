# Done note: universe --exclude-term, round 5

**By:** Builder, Claude Sonnet subagent  **Date:** 2026-11-26  **Handoff:** `handoffs/2026-11-26-builder-universe-exclude-term-round5.md`

## Result

Done. R1-R5 are in. Only `apps/web/src/lib/import/vault-universe.ts` (VU) and `vault-universe.test.ts` (VT) were edited.

## Fixes (VU line numbers after the edit)

| Fix | Where | What |
|---|---|---|
| R1 | `stripInline` VU:225 | `%%...%%` (one line) and `<!--...-->` are now replaced with `tagSeparator`, so both the removed and the space fill are tried. |
| R2 | `NAMED_ENTITIES` VU:198, `entityDecoder` VU:207, `FILLS` VU:197, `variants` VU:410 | Added the 21 named entities from the review. The entity name regex now allows digits. A named entity not in the table is tried removed and as a space in the matching copy only. Kept text is untouched. No new dependency. |
| R3 | `prep` VU:219, `GAP_CHARS` VU:195, `variants` | Strip class adds U+115F, U+1160, U+3164, U+FFA0, U+2800 and `\p{Me}`. Each base is also tried with the fillers and U+2800 as spaces (the gap decision). |
| R4 | `stripInline` VU:225 | Tag regex `<\/?[A-Za-z](?:[^<>"']\|"[^"]*"\|'[^']*')*>` runs first, the old regex stays as fallback for an unterminated quote. |
| Extra | `variants` | Each base is also tried with `<!--`, `-->` and `%%` removed, so an entity-coded term inside a comment unit is dropped like a literal one (found by the pool fuzz). |
| R5 | VT describe "--exclude-term filtering, round 5" | Tests for the empty bullet `+  `, each comment cut fill alone, a weak item in a comment chain, `lsquo`/`rsquo`/`hyphen`/`ndash`/`mdash`, U+2015 and U+2212 terms, and two fuzzes (18 shapes, seed 2026; pool, seed 9090). |

## Tests that failed first (before any source edit): 7 of 103

R1 inline comment test; R2 listed entities; R2 unknown entity; R3 characters; R4 quoted `>`; the shape fuzz; the pool fuzz. The R5 survivor tests passed on the old code by design (they pin existing behaviour, as the review said).

Two further fixes:
- The pool fuzz first failed on a real shape (entity inside a comment), fixed by the Extra row.
- Its leak check read each output line alone, which misreads a multi-line comment. It now reads the whole output the way a Markdown reader does (test artefact, not a leak).

## Checks

- `npx vitest run src/lib/import/vault-universe.test.ts`: `Test Files 1 passed (1)`, `Tests 103 passed (103)`.
- `npm run typecheck` (`tsc --noEmit`): no errors printed, no output after the script header.
- CR/LF: VU CRLF=767, LF=767, bare LF=0. VT CRLF=1043, LF=1043, bare LF=0.

## Failed or skipped

- Run through bash, not PowerShell (same npx commands).
- No git, build, database, network or importer runs. No mutation re-run; the R5 survivor shapes are covered by tests but not re-mutated.

## Questions for the owner

None. U+2800 is treated as a gap per the handoff.
