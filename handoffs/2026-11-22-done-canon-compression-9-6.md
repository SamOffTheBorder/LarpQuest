# Done note: canon compression 9.6

**By:** Claude Sonnet 5.5 (Builder)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-canon-compression-9-6.md

## Result
Done: opt-in combined canon compression, config schema change, and settings-action fix are in; all checks pass.

## What was done
- `passes` now takes optional `gatekeeper` and optional `canon: 'separate' | 'combined'`, still strict (`apps/web/src/lib/ai/roles.ts`). The one reader of `passes.gatekeeper` (`turns.ts`) already used optional chaining, so no change there.
- `compressCanonBible` runs one `summarizer` call per bible when `modelConfig.passes.canon === 'combined'`, using a strict `{summary, rules}` schema and a new prompt behind the same untrusted fencing. It stores `{summary}` and `{rules}`. Only `StructuredOutputError` (after the helper's one retry) falls back to the two existing separate calls, which keep their per-variant null-on-parse-failure. Other errors propagate with no fallback. Separate mode and its prompts are untouched (`apps/web/src/lib/engine/universes.ts`).
- Settings action sets or clears only `passes.gatekeeper`, keeps other keys, and deletes `passes` only when empty (`apps/web/src/app/stories/[storyId]/settings-actions.ts`).
- Tests: `universes.test.ts` (new describe "canon compression mode (task 9.6)", 10 tests), `roles.test.ts` (accepts `{canon}`, `{gatekeeper}`, both, `{}`; legacy config parses unchanged; rejects unknown key or value), `settings-actions.test.ts` ("keeps the canon key when the Gatekeeper switch is turned on and off, and drops passes only when empty").
- Docs paragraph in `docs/docs/reference/model-roles.md` (the handoff named `docs/docs/architecture/model-roles.md`, which does not exist; this is the real file). Task 9.6 ticked in `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`.

## Checks
| Check | Result | Output |
|---|---|---|
| Focused: universes, roles, settings-actions | pass | Test Files 3 passed (3); Tests 93 passed (93) |
| Full suite `npm test` (apps/web) | pass | Test Files 129 passed (129); Tests 1633 passed (1633); exit 0 |
| `npm run typecheck` | pass | `tsc --noEmit`, exit 0 |
| `npx openspec validate model-tiers-and-pass-consolidation` | pass | "Change 'model-tiers-and-pass-consolidation' is valid", exit 0 |

Universe tests cover: separate mode 4 calls for public+private; combined 2 calls (role `summarizer` on each); combined 1 call for public only; no bible zero calls both modes; identical stored shapes (public and private); sentinels never cross audiences in either mode; combined invalid twice gives 3 calls and both variants; fallback with one parse failure keeps the other; transport error propagates with exactly 1 call and no version written; `publishUniverseVersion` with no config stays separate (4 calls).

## Failed or skipped
Nothing failed. No migration, database command, network, commit or build was run.

## Choices where the brief was open
- Mode is read from the supplied config inside `compressCanonBible`; `publishUniverseVersion` still passes none, so it is always separate, as decided. `createUniverse` already accepted a config.
- Combined prompt wording is new (avoids an apostrophe escape); the summary and rules prompts are unchanged.
- `universes.ts` already carried other uncommitted changes (private canon, rule routing) from other work; I only added the combined mode and did not touch them.

## Questions for the owner
- None.

## Review
Not yet reviewed (needs a different agent).

## Next
Review by Codex B or the Manager. Optionally a settings UI control for `canon` later.

## Round 2

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-canon-compression-9-6-round2.md

**Result:** Done; independent review pending.

### What was done
- Root cause: the importer passed undefined usage and budget, selecting the no-op recorder. It now passes the existing createUsageRecorder(targetStoryId, ownerId) and createBudgetGuard(targetStoryId, ownerId), after verifying ownership. The importer is the only production caller changed; research publication already supplies a recorder.
- createUniverse and publishUniverseVersion throw typed MissingCanonUsageRecorderError before compression when either canon bible is present and the default no-op recorder is selected. Existing universe test callers now pass a fixture recorder, except the new rejection test. No other production caller needed changes.
- Import tests use the real recorder with mocked persistence and assert story and owner attribution and two separate usage records. Another simulates two failed combined attempts and two fallback calls and asserts four persisted entries. The gateway is mocked in importer tests, so retry behavior itself remains covered by existing gateway tests. A budget-factory assertion checks both IDs.
- Audience tests derive distinct model outputs from public/private sentinels and assert public and private destinations independently. Docs and the fallback test title distinguish helper invocations from physical provider requests.

### Checks
| Check | Result | Output or evidence |
|---|---|---|
| Focused universe and importer tests | Pass | Exit 0: Test Files 2 passed (2); Tests 48 passed (48). |
| Full npm test -- --configLoader native --pool threads | Pass | Exit 0: Test Files 138 passed (138); Tests 1770 passed (1770); duration 4.60s. |
| npm run typecheck | Pass | Exit 0: tsc --noEmit, no diagnostics. |
| Missing-recorder rejection on create and publish | Pass | rejects either canon audience without a real recorder on create and publish. |
| Omit importer dependencies mutation | Expected failure | Exit 1: MissingCanonUsageRecorderError: Canon compression requires a usage recorder. Restored immediately. |
| Swap public/private canon bibles | Expected failure | Exit 1: public summary expected PUBLIC-SENTINEL-7f3a, received PRIVATE-SENTINEL-91bc. Restored immediately. |
| Swap public/private summary destinations | Expected failure | Exit 1: public summary expected PUBLIC-SENTINEL-7f3a, received PRIVATE-SENTINEL-91bc. Restored immediately. |

### Failed or skipped
Mutation checks intentionally failed as above; changes were restored. No build, database command, network or model call, branch, or commit was run, as directed. History log append was skipped because the handoff restricts writes to listed code/docs and done note. Import accounting tests simulate gateway attempts; they do not independently exercise provider retries.

### Questions for the owner
None.

### Review / next
Pending independent review by another agent; the Builder did not review or approve its own work.
