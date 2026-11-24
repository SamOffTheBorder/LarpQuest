# Done note: model tiers, Phase A

**By:** Codex (Builder)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-model-tiers-phase-a.md`

## Result
Done for the Manager-approved Phase A scope; build, independent review, and browser keyboard exercise remain with the Manager and owner.

## Round 2

The Manager authorized changes to the story/premise preset merges and performance-profile typing, specified locally verifiable modality checks with unverified IDs accepted, and removed pass switches from this phase. No pass keys or switches were added.

- Added strict tier and legacy-version schema keys, known-model modality checks, frozen legacy defaults, role-over-tier-over-legacy resolution and tests. Unknown, custom and local model IDs are accepted and labeled unverified. Legacy per-role configs retain their resolution.
- Added five tier controls, advanced role controls, override counts, scoped clearing, and settings serialization preserving hidden keys. Profile and tier changes check for a locked/generating/validating turn. Role, tier, profile and clear tests include player rejection.
- Updated blank-story and premise creation to merge tiers above presets and explicit roles above tiers. The cause of preset shadowing was full preset role maps being merged as explicit roles; the new merge omits preset role entries covered by a selected tier. Tests compare every role against the previous hosted, fast, local and all-free presets and against blank/premise creation defaults.
- Corrected stale turn-loop guidance and updated the model-role documentation. Only task 1.1 was checked off; tasks 1.2–1.5 remain unchecked.

Files changed: `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`, `performance-profiles.ts`; `apps/web/src/lib/engine/stories.ts`, `stories.test.ts`, `premise.ts`, `premise.test.ts`, `premise-schema.ts`, `premise-schema.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `settings-actions.test.ts`, `model-settings.tsx`, `role-model-picker.tsx`, `tier-model-picker.tsx`; `apps/web/src/app/stories/new/premise-model-grid.tsx`; `docs/docs/reference/model-roles.md`, `docs/docs/architecture/turn-loop.md`; Phase A checkbox in `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`. Pre-existing concurrent edits in shared files were preserved.

## Checks
| Check | Result | Real output or evidence |
|---|---|---|
| `npx openspec validate model-tiers-and-pass-consolidation` | pass, exit 0 | `Change 'model-tiers-and-pass-consolidation' is valid` |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 117 passed (117)`; `Tests 1199 passed (1199)` |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit` |
| Scoped ESLint on changed TS/TSX | pass, exit 0 | No output. |
| Precedence, mapping and existing-config comparisons | pass | Covered in `roles.test.ts`; premise and blank creation comparisons added. |
| Guided creation snapshot | skipped | Guided research does not carry a tier config and does not itself create a story. |
| Keyboard/form exercise with mocked catalog | skipped | No browser-level exercise was performed. |
| Build | skipped | Explicitly prohibited by the handoff. |
| All Phase A tasks checked | incomplete | Only 1.1 is complete; 1.2–1.5 remain unchecked. |

## Failed or skipped
An intermediate full test run failed with 7 failures: three expected no empty `tiers` object and four timed out because the new live-turn read was not mocked. Empty tier serialization was corrected and the read was mocked; the final full suite passed. An intermediate typecheck during schema work failed because `performance-profiles.ts` indexed the expanded config as though every value were a string; it was narrowed and final typecheck passed.

The guided action currently passes only `modelPreset` into the research draft, and the research pipeline and its Inngest callers likewise carry only that preset. Threading tier settings through it would require changes beyond the authorized file additions and to model-call configuration; those changes were not made. The settings active-turn check is a read followed by a separate write, so a concurrent lock can race it; atomic enforcement would require coordination with the lock/write transaction, outside this handoff's no-migration/no-turns scope. The displayed inherited model in advanced controls is based on the saved configuration and is not recomputed as unsaved tier selections change. No build, model calls, database commands, commits or promotion occurred.

## Round 2 questions (resolved by Manager in Round 3)
- Manager: Please scope the guided research config persistence and threading through `lib/research/schemas.ts`, `lib/research/pipeline.ts` and the Inngest run/rerun callers, including the associated model-call configuration changes, and decide how that path should carry choices through later story creation.
- Manager: Please scope atomic protection of profile/tier saves against concurrent turn locking, or explicitly accept the current check-then-write race. The current handoff excludes migrations and `turns.ts`.
- Manager: Please arrange the mocked-catalog keyboard/form exercise, complete live inherited-model updates in the UI, and add guided-path snapshot coverage before checking off the remaining tasks.

## Review
**Reviewer:** Pending independent review by another agent.

## Next
Manager to run the build and keyboard exercise, arrange independent review, and decide on promotion.

## Round 3

The Manager deferred carrying tiers through guided research, accepted the active-turn race for Phase A, and assigned the browser keyboard exercise to the Manager and owner. Added the exported pure `resolveInheritedModel` and wired unsaved tier changes to advanced controls in settings and creation. Unit coverage checks an unset role with a tier, an explicit role, a cleared tier, preset fallback and artist modality. Added a guided-action regression for both local and hosted presets: mocked guided creation receives the unchanged preset, and a separately created story pinned to the simulated published universe resolves every role to the pre-change fast defaults. This test does not run the publication pipeline. Documentation now says guided creation does not carry tier choices. Added comments identifying the accepted race. No pass switches were added, per the Manager's Round 2 decision.

Round 3 files: `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`; `apps/web/src/lib/engine/stories.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `model-settings.tsx`, `role-model-picker.tsx`, `tier-model-picker.tsx`; `apps/web/src/app/stories/new/premise-model-grid.tsx`; `docs/docs/reference/model-roles.md`; and only the 1.2, 1.3 and 1.4 checkbox characters in `openspec/changes/model-tiers-and-pass-consolidation/tasks.md`. The done note and its append-only log were also updated.

| Round 3 check | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 117 passed (117)`; `Tests 1202 passed (1202)` |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit` |
| Scoped ESLint on Round 3 TS/TSX files | pass, exit 0 | No output. |
| DOM form test | skipped | `vitest.config.mts` uses `environment: 'node'`; no existing DOM environment is configured, and no dependency was added. |
| Browser keyboard exercise | skipped | Assigned by Manager to Manager and owner. |
| Build | skipped | Reserved for Manager; task 1.5 remains unchecked. |

An intermediate typecheck failed with TS2375 in `tier-model-picker.tsx`: the optional callback did not allow an explicitly passed `undefined` with `exactOptionalPropertyTypes`. Its type was corrected; the final typecheck passed.

### Known limitations

- The active-turn check and settings write are separate operations; a turn can lock between them. The Manager accepted this for Phase A and scheduled atomic enforcement with turn-loop work.
- Guided research retains only its local/hosted preset; tier choices are configured in story settings after creation. The regression simulates a published universe rather than exercising publishing.
- The Manager and owner still need to perform the browser keyboard exercise; independent review and the Manager's build remain outstanding.

No build, migrations, `turns.ts` edits, model calls, database commands, commits or promotion were performed in Round 3.

## Round 4 — independent review fixes

Implemented the four review findings. Applying profiles now merges profile values beneath saved tiers and explicit overrides; this fixes the prior full-preset spread that silently shadowed tiers. Newly submitted illustrator overrides reject locally known text models while unchanged legacy values and unverified IDs remain accepted. Both forms now count the current explicit role fields through the shared pure `countTierOverrides`, excluding creation preset entries. Replaced self-derived legacy expectations with historical literals copied from `git show HEAD:apps/web/src/lib/ai/roles.ts`, including model IDs and fallback flags for null, partial, hosted, fast, local, all-free, blank/premise, and simulated guided-story cases. The model-role docs now state that clearing a saved tier falls back to legacy defaults rather than restoring the creation preset. Profile success messages also explain that existing choices take precedence.

Round 4 files changed: `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`; `apps/web/src/lib/engine/stories.test.ts`, `premise.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `settings-actions.test.ts`, `model-settings.tsx`, `tier-model-picker.tsx`; `apps/web/src/app/stories/new/premise-model-grid.tsx`; `docs/docs/reference/model-roles.md`; and this done note/log. Engine test files were re-read before editing.

### Pre-fix regression evidence

- Before the fix, the new profile/action tests failed for all four profiles: fast-free, all-free and reset resolved narrator to `openrouter/free`, and local resolved it to `ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M`; each expected `custom/writer`. The same run failed the new illustrator action test: expected status `error`, received `idle`. Exit 1, 5 failed / 18 passed.
- Before the fix, the new override-count test failed with `TypeError: countTierOverrides is not a function` (exit 1). The old component's hardcoded creation count and saved-prop count were confirmed in the independent review.
- The historical fixture comparison cannot honestly fail against the pre-fix resolver: the independent review established that its historical values were already correct. The defect was the previous tests' inability to detect a future drift, not an existing model mismatch. The new literal expectations independently pin both IDs and fallback flags; it was not represented as a pre-fix failing test. Compatibility tests accepting unverified/unchanged legacy artist values are likewise positive controls, not expected pre-fix failures.

### Round 4 checks

| Check | Result | Real output |
|---|---|---|
| Phase A focused tests | pass, exit 0 | `Test Files 4 passed (4)`; `Tests 111 passed (111)` |
| `npm test -- --configLoader native --pool threads` | fail, exit 1 | `Test Files 4 failed | 118 passed (122)`; `Tests 16 failed | 1242 passed (1258)`. Failures are in concurrent `image-prompts.test.ts` (5), `chapter-illustration.test.ts` (3), `phase-8-exit-criterion.test.ts` (4), and `import/review-fixes.test.ts` (4). Examples: `Image generation requires a story owner.`, and private-source filtering included `notes.md` unexpectedly. These files are outside this job's scope and were not changed. |
| `npm run typecheck` | fail, exit 1 | `src/lib/import/review-fixes.test.ts(25,42): error TS2339: Property 'visibility' does not exist on type '{ id: string; heading: string; severity: "block" | "warn" | "log"; }'.` The concurrent import file was not changed. |
| Scoped ESLint on Round 4 TS/TSX files | pass, exit 0 | No output. |

No build, model calls, database commands, migrations, media-gateway or turns edits, package changes, commits, or promotion were performed. Independent re-review and the Manager's build/browser checks remain outstanding; the full suite and typecheck are currently failing in other work.

## Round 5 — profile replacement and committed form state

The Manager replaced the Round 4 profile policy: applying any of the four profile/reset actions now writes the selected profile as the complete model configuration, matching the HEAD actions, which called `updateStoryModelConfig` with the profile object directly. Previous tier and role choices, including hidden role overrides, are replaced; success messages and model-role documentation say so. The existing active-turn check remains. A 4-by-4 action test covers each profile/reset from empty, nonempty legacy, local preset and tier-plus-role inputs, comparing the stored config and all resolved models against literals derived from HEAD. The fast/free case uses mocked empty catalogs, as its literal HEAD result depends on the catalog inputs.

Added pure exported `reconcileModelFormState`: it compares committed role, tier and version values and resets pending explicit/tier state when those values change, while retaining pending edits for an unrelated rerender. Settings uses the reconciled state, remounts tier pickers when their committed value changes, and refreshes after local-profile success. Tests cover a scoped clear, profile refresh, and unchanged committed values with a pending unsaved edit. This resolves the root cause of stale override counts: state had been initialized from props only once.

Files changed in Round 5: `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `settings-actions.test.ts`, `model-settings.tsx`; `docs/docs/reference/model-roles.md`; this done note and its append-only log. No other jobs' files were edited.

| Check | Result | Real output |
|---|---|---|
| Five Phase A files with `npx vitest run ... --configLoader native --pool threads` | pass, exit 0 | `Test Files 5 passed (5)`; `Tests 135 passed (135)` |
| Full `npm test -- --configLoader native --pool threads` | fail, exit 1 | `Test Files 1 failed | 122 passed (123)`; `Tests 27 failed | 1252 passed (1279)`. All failures were in concurrent `src/lib/ai/model-bakeoff.test.ts`; one reports `expected ... to have a length of 24 but got 25`, and multiple report `Error: Invalid known-answer scoring: summarizer-1` in `scripts/model-bakeoff.ts:149`. Those files were not edited. |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit` |
| Scoped ESLint on Round 5 TS/TSX files | pass, exit 0 | No output. |

Build, browser/keyboard exercise, independent re-review, model calls, database commands, migrations, `turns.ts` edits, package changes, commits and promotion were not performed. The Manager-accepted check-then-write turn-lock race and deferred guided-tier propagation remain as recorded in Round 3.

## Round 6 — reconcile pending fields independently

Changed `reconcileModelFormState` to compare each role and each tier against its own previous committed value. A changed field takes the new committed value; unchanged fields retain their pending values. The existing picker keys use those same per-field committed values, so changed fields remount with the committed value and unchanged fields retain their local input and submitted value. The root cause was whole-form replacement after any committed change, which made parent counts and inherited labels disagree with unchanged picker instances.

Added the reviewer's regression: saved narrator A, pending validator B and author tier C, and a refresh changing only narrator to D. It checks D, retained B/C, judge count and author inheritance. Added a profile-style refresh changing every role and tier, verifying all corresponding pending edits are replaced; the existing scoped-clear test remains. The new partial-refresh test failed before the fix with `expected undefined to be 'pending/B'` (exit 1).

Round 6 files: `apps/web/src/lib/ai/roles.ts`, `apps/web/src/lib/ai/roles.test.ts`, this done note and append-only log. No picker or server action changes were needed.

| Check | Result | Real output |
|---|---|---|
| Five Phase A files with `npx vitest run ... --configLoader native --pool threads` | pass, exit 0 | `Test Files 5 passed (5)`; `Tests 137 passed (137)` |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit` |
| Scoped ESLint on Round 6 TS files | pass, exit 0 | No output. |

Full suite and build were not run in this round; the Manager requested the five focused files. Browser/keyboard exercise and independent re-review remain outstanding. No model calls, database commands, migrations, `turns.ts` edits, package changes, commits or promotion occurred.
