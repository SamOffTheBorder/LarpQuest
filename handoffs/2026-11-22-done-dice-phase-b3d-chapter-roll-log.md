# Done note: dice Phase B3d chapter roll log

**By:** Codex, Builder lane  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-b3d-chapter-roll-log.md`

## Result
Done: chapter cards render their turn's role-projected, read-only roll logs; independent review and browser verification remain.

## What was done
- Added a member-gated, batched, stable paged read grouped by turn in `apps/web/src/lib/engine/dice.ts`, reusing the existing projection and reading overrides only for visible receipts. Existing functions were not changed.
- Added nullable `turnId` to the chapter projection and its regression test. Legacy rows without a turn resolve to null.
- Added a server-only chapter loader, shared member-name helper, and tests; the existing turn loader uses the same helper. The page places the existing log only inside cards with rolls, with no override callback or reveal ID.
- Added role, confidentiality, nonmember, ordering, pagination, empty-input, and chapter rendering checks; checked task 3.3. The page test covers absence of controls in the chapter log, not a browser interaction.
- For 50 chapters with one roll each, fewer than 100 events and fewer than 100 visible overrides: four reads total (membership, rolls, events, overrides). An all-hidden set for a nonprivileged reader needs three. More rolls/events/overrides or a full page add batched and paginated reads; each exact 100-row page requires a final empty page to establish completion.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Full suite: `npm test -- --configLoader native --pool threads` | pass | Exit 0; Test Files **158 passed (158)**; Tests **1957 passed (1957)**; duration 4.78s. |
| `npm run typecheck` | pass | Exit 0; `tsc --noEmit`, no diagnostics. |
| `npx --no-install openspec validate dice-roll-system` | pass | Exit 0; `Change 'dice-roll-system' is valid`. |
| Spectator projection mutation | pass | Temporarily projected all rolls as spectator: exit 1; 1 failed, 56 passed; owner expected `['receipt', 'receipt']`, received `['receipt', 'hidden']`. Restored original file in `finally`; full suite above passed afterward. |
| Three-turn grouping, hidden and visible projections, membership, pagination, empty turns and override query restriction | pass | New `chapter roll batches` tests; page-size cap 100 with 201 rolls. |
| Loader protected fixtures and chapter page markup | pass | New `chapter-dice-data.test.ts` and `chapter-dice-page.test.ts`; included in full suite. |

## Failed or skipped
- Initial focused run failed because importing the real stories module pulled unrelated environment configuration through universes: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` were undefined. The test now mocks that unrelated dependency; the later full suite passed.
- An initial mutation attempt returned exit 1 but Python's Windows output decoding failed with `UnicodeDecodeError`; it restored the source. The repeated mutation produced the assertion shown above and restored the source.
- An initial docs search used the wrong installed Next.js guide path and returned `The system cannot find the file specified`; the installed server/client components guide was then located and read.
- Browser, screen-reader and real database checks were not run. No database commands, build, dev server, registry access, live writes, paid calls, branch or commit steps were performed.

## Questions for the owner
- None.

## Review
**Reviewer:** pending independent reviewer; Builder has not approved this work.

## Next
Manager: dispatch independent review. Browser-check chapter placement, role visibility, audit names and times, lack of controls or animation on chapter logs, and normal chapter navigation, including rolled-back and hidden chapter badges.
