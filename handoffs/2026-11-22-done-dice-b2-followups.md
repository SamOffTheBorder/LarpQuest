# Done note: dice B2 follow-ups

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-b2-followups.md`

## Result
Partly done: the scoped changes are implemented and focused checks pass, but the full suite has one failure outside this task and the SQL cases await the Manager's run and independent review.

## What was done
- Batched list reads, retained the common receipt projection and excluded hidden-only overrides for unprivileged viewers; validated read IDs before any query (`apps/web/src/lib/engine/dice.ts`, `dice.test.ts`). Root causes: per-roll projection independently fetched role/children, and read IDs bypassed the write-path UUID parser.
- Pinned normal configured checks to `p_hidden: false` and `p_binding: true` in the RPC test.
- Mapped an empty model with an empty config to null/null and rejected a nonempty config; `none` remains stored as before (`apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test). Root cause: form parsing required JSON for every model and never mapped a clear operation.
- Compared all four return entries against the generated reference. Added both resolution fields to the three explicit return objects; `save_universe_version` already returns the universe-version Row containing them. Removed the two now-unnecessary casts (`database.types.ts`, `universes.ts`).
- Hardened universe tests for RPC arguments, typed validation failures and no calls, and selected-column reads; clarified immutable migration 020 wording and ticked 2.6 (`universes.test.ts`, `openspec/changes/dice-roll-system/tasks.md`).
- SQL cases prepared for Manager: authenticated and anon actual invocation denial for create/publish/save; anon clone denial; private source version does not copy its private row while dice config copies; oversized publish config rejects (`supabase/tests/dice_universe_config.sql`). Existing metadata checks remain as additional coverage.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| New tests before fixes | pass, with limitation | Original reads: 2 failed, 44 passed; malformed get returned `not_found` instead of `invalid`, five rolls made 17 queries instead of 4. Empty-model action: 1 failed, 78 passed; expected success, got error. Forced `p_hidden: true` mutation: 1 failed, 45 skipped, expected false, received true; original file restored. The invalid-turn assertion was not separately demonstrated failing before the change because the preceding invalid-roll assertion stopped that test. |
| Focused dice, settings, universe suite | pass | 3 files, 109 tests passed; subsequent strengthened universe assertion: 1 file, 26 passed. |
| Full suite | fail, exit 1 | `Test Files 1 failed | 144 passed (145)`; `Tests 1 failed | 1874 passed (1875)`. `scripts/model-bakeoff.test.ts:144`: expected blind directory length 2, got 1 (`['writer-B.md']`), outside this task. |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit` produced no diagnostics. |
| `npx --no-install openspec validate dice-roll-system` | pass, exit 0 | `Change 'dice-roll-system' is valid` |
| SQL | skipped as instructed | No database commands run; Manager must execute the cases above. |

## Failed or skipped
Full suite failure and SQL skip are described above. A preliminary test command was inadvertently run from the repository root and failed with npm ENOENT for its missing package.json; the requested commands were subsequently run from their specified directories. Two preliminary Python commands used an incorrect relative path and failed with FileNotFoundError; they made no edits. One initial mutation attempt failed with a Python encoding error; the original file was restored and the repeated mutation produced the result above. No build, database, registry, dev server, branch, commit, or production write was performed. The template's append-only project log was not updated because the handoff restricts edits to named files and the done note.

## Questions for the owner
None.

## Review
**Reviewer:** Pending independent reviewer (not the author).

## Next
Manager runs the SQL cases, routes the full-suite model-bakeoff failure to its owner, and sends these changes for independent review. Do not treat the full-suite acceptance check as passed.

## Round 2
- Added `begin;` and `rollback;` around the SQL test and replaced its header with standalone `psql -v ON_ERROR_STOP=1 -q` instructions and the warning that its rollback also ends an outer transaction. Root cause: the test previously relied on its caller to provide a rollback.
- Confirmed the `@dice-universe.invalid` fixture email pattern is unchanged. Read `supabase/tests/rls_coverage.sql`: it only queries system catalogs and raises notices or exceptions; it writes no database rows.
- Check: byte comparison confirmed the original SQL block is unchanged; only the header and transaction wrapper changed in the SQL file. No SQL was run, as instructed; the Manager will run it and compare row counts. No database rows were changed or cleaned up. Independent review remains pending.

## Round 3
- Strengthened `apps/web/src/lib/engine/universes.test.ts`: invalid create and publish cases each supply public and private canon with a real test recorder, assert `ResolutionConfigurationError`, and assert zero model calls and RPCs for unknown models and invalid configurations. The latest-version test publishes `single_die` with a non-default config and checks both returned fields.
- Mutation R1: temporarily moved validation below both compression calls in create and publish. The focused mutation run exited 1: `2 failed | 25 skipped (27)`; both cases reported the model spy was called four times despite the zero-call expectation. Restored `universes.ts` and confirmed SHA-256 `96100e85b6372dd455e69fe4c785f253999978aa0e30828eb1df7cea40225bb2` matched its original bytes.
- Mutation A2: temporarily removed both dice columns from the latest reader's select. The focused mutation run exited 1: `1 failed | 26 skipped (27)`; expected `single_die`, received `none`. Restored the same SHA-256, matching the original file. No production change remains.
- Checks from `apps/web`: focused universe suite passed (`1` file, `27` tests); full suite passed (`152` files, `1910` tests); `npm run typecheck` passed with no diagnostics. All exited 0. SQL, build and browser checks were not requested or run. Independent review of Round 3 is pending.
