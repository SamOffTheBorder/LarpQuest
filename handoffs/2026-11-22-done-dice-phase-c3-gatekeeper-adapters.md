# Done note: dice Phase C3 Gatekeeper adapters

**By:** Codex, Builder lane  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-c3-gatekeeper-adapters.md`

## Result
Partly done: adapter and scoped tests implemented and passing, but several required verification cases and the full test-first evidence remain outstanding; independent review is required.

## What was done
- `apps/web/src/lib/engine/gatekeeper.ts`: optional `EvaluateProposalArgs.checks?: { keys: readonly string[]; tiers: readonly string[]; guidance: string }`; nonempty keys enable trusted per-action catalog, added system instruction, check schemas and hash identity. Empty or absent keys use legacy parts/schema. No resolution model, tier, key or stat literals added.
- `ProposalRuling` adds `rulingId: string`, `revision: number`, `inputHash: string`, `source: SavedRuling['source']`, `mode: SavedRuling['mode']`, `check: GatekeeperCheckRequest | null` (`{ key: string; tier: Difficulty }`), and `checkUnavailable: boolean`. Values are derived from the persisted winner; saved and winning verdicts are parsed with the action schema. Fallback only reports unavailable for enabled checks; rejected and suppressed rulings have no check.
- `apps/web/src/lib/engine/gatekeeper.test.ts`: legacy fixture and enabled checks, empty catalog, hash changes, rejection/suppression/fallback, winner/reuse, mixed batch validation/fallback, transport coverage. Mock RPC supplies a row id. No schema exports changed. No check caller or roll added.
- Migration 013 projects individual verdict/reasoning/limits/alternative/cost fields, not the full JSON or the three new check fields. It does copy model-generated reasoning and other text to member-readable `proposals` when `private_context` is false; later design amendment 8 handles member-readable text. No SQL changed.
- Known limits: provider strict mode has not been tried with the schemas; batch emits `oneOf` and a separate gateway job is queued. Catalog does not mirror the 8,192-byte modifiers bound (F5); a listed key can be refused by the roll service and preparation must treat that as `check_unavailable`.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Pre-change targeted test | fail, expected | Exit 1: `Test Files 1 failed (1)`, `Tests 2 failed | 35 passed (37)`. Enabled check was `undefined`; deliberate placeholder hash assertion revealed `ba82e4ed6832359a5e34b5aca107eccb3a54b36857ed2cd38b76de678fabdc8b` for `retryArgs()` with `privateContext=false`, `suppressed=false`. This literal is now pinned. |
| Targeted `npx vitest run src/lib/engine/gatekeeper.test.ts --configLoader native --pool threads` | pass | Exit 0: `Test Files 1 passed (1)`, `Tests 42 passed (42)`. |
| `npm test -- --configLoader native --pool threads` | pass | Exit 0: `Test Files 166 passed (166)`, `Tests 2111 passed (2111)`. |
| `npm run typecheck` | pass | Exit 0: `tsc --noEmit`. |
| Projection inspection | pass | Read migration 013 function; no database command executed. |

## Failed or skipped
- The acceptance requirement that **each** new behavior test be shown failing before implementation was not met: only the first enabled-check assertion and hash capture were run before the code change. The other tests were added afterward.
- The mocked gateway simulates exhaustion; it does not exercise the real gateway's single retry, two physical model attempts, or usage accounting on invalid keys. A mixed batch rejects a check on an empty-key sibling, but a separate test with two nonempty sibling catalogs is missing. Explicit check-enabled tests for all siblings settling after one failure and for reject without fields are also missing. Existing non-check batch coverage remains green, but does not prove those requested variants. The RPC race mock injects a winner; it cannot establish actual concurrent SQL behavior.
- Initial test-append command failed with `Could not find a part of the path ... apps\web\apps\web\src\lib\engine\gatekeeper.test.ts`; corrected and rerun. A later test-add script similarly failed with `FileNotFoundError` on a doubled `apps/web` path; corrected and rerun.
- No build, database, network or model call, per handoff. Done-note template's append-only history entry skipped: the handoff limits writes to the two adapter files and this note.

## Questions for the owner
- None. Manager should decide how to complete the missing verification before acceptance.

## Review
**Reviewer:** pending independent reviewer; Builder has not approved this work.

## Next
Manager should dispatch independent review and arrange the missing gateway retry, distinct sibling catalogs, sibling-settlement, and reject-without-fields checks; task 4.1 remains unticked.

## Round 2

Added `apps/web/src/lib/engine/gatekeeper-gateway.test.ts`, a separate file so the original file's module-wide gateway mock does not replace `callStructured`. All five tests use the real adapter, schemas, gateway retry and usage accounting; only fetch, API key lookup and the Supabase client are substituted. No network, model or database calls were made. No implementation fix was needed.

1. **Twice-invalid per-action:** returns a foreign key twice via fake fetch; asserts two requests, validation error and `check_key` in retry, two failed Gatekeeper usage records, fallback source, null check and unavailable flag. Temporary break `checkUnavailable: false`: exit 1, `Test Files 1 failed (1)`, `Tests 1 failed | 4 skipped (5)`; expected fallback result did not match.
2. **Invalid then valid:** fake fetch returns a foreign then allowed key; asserts two requests, failed then successful Gatekeeper usage, requested check and available flag. Temporary break `check: null`: exit 1, `Test Files 1 failed (1)`, `Tests 2 failed | 3 passed (5)` (the `-t` filter also matched test 3's title); test 2: `expected null to deeply equal { key: 'alpha', tier: 'standard' }`.
3. **Distinct nonempty sibling catalogs:** real gateway rejects A using B's key twice, then per-action calls succeed with their own keys; also tests a valid single batch with both checks. Asserts four then one fetch and winner modes/checks. Temporary break substitutes the union of all keys for each batch catalog: exit 1, `Test Files 1 failed (1)`, `Tests 1 failed | 4 skipped (5)`; `ZodError` at the downstream action validation demonstrates the invalid batch was accepted too early.
4. **Sibling drain:** twice-invalid batch causes real gateway per-action fallback; one fetch throws a transport error, while delayed fake DB persists the other two model rulings. The error is observed only after both rows exist and no failed-action row exists. Temporary break replaces the fallback `Promise.allSettled` with `Promise.all`: exit 1, `Test Files 1 failed (1)`, `Tests 1 failed | 4 skipped (5)`; `expected [] to deeply equal [ 'b', 'c' ]`.
5. **Reject with and without fields:** real gateway parses both; verifies null checks, false unavailable flags and exact saved verdict JSON including fields when present. Temporary break normalizes rejects as allows before calling `gatekeeperCheckRequest`: exit 1, `Test Files 1 failed (1)`, `Tests 1 failed | 4 skipped (5)`; result did not match null check.

Each break was applied individually to `gatekeeper.ts` and reverted before the next. SHA-256 immediately before first break and after last revert: `bfb054d520f6463282a16f293cc8ff6722fe22272e9daae91b6780dd2db50459` (both). Post-revert `git diff --stat -- src/lib/engine/gatekeeper.ts` from `apps/web` printed `apps/web/src/lib/engine/gatekeeper.ts | 258 ++++++++++++++++++++++++++--------` and `1 file changed, 203 insertions(+), 55 deletions(-)`; this is the existing round 1 work relative to HEAD, not a remaining temporary break.

Final checks from `apps/web`:
- `npx vitest run src/lib/engine/gatekeeper.test.ts src/lib/engine/gatekeeper-gateway.test.ts --configLoader native --pool threads`: exit 0, `Test Files 2 passed (2)`, `Tests 47 passed (47)`.
- `npm test -- --configLoader native --pool threads`: exit 0, `Test Files 168 passed (168)`, `Tests 2126 passed (2126)`.
- `npm run typecheck`: exit 0, `tsc --noEmit`.

Initial attempt to create the new test used a path relative to the repository while running in `apps/web`: PowerShell reported `Could not find a part of the path ... apps\web\apps\web\src\lib\engine\gatekeeper-gateway.test.ts`; its subsequent Vitest run reported `No test files found`, exit 1. Corrected path was used for all results above.

Remaining limits: real provider strict-mode compatibility and actual database concurrency are not shown, as scoped. The original round 1 requirement that every behavior test be run before implementation remains historically unfulfilled; these five new tests instead have the requested mutation evidence. Independent review is pending. No owner questions.
