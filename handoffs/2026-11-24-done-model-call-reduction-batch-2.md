# Done: model-call-reduction batch 2

Builder subagent. Tasks done: Part A fixes, 2.5a, 2.6, 3.1, 3.3. Ticked in `openspec/changes/model-call-reduction/tasks.md`. Not touched: 2.2, 2.3a/b, 2.4, 2.7, 2.8, 3.2, any migration, slice 4.

## Part A (review fixes)
- 1.4 fixture takes capability statuses from the progression registry: `apps/web/scripts/fixtures/code-check-snapshots.json` (`progressionModel: "ability_unlock"`, `$usable`/`$unusable` placeholders), `apps/web/scripts/measure-code-checks.ts` (`loadSnapshots`), test "takes capability statuses from the registry, not from the fixture" in `measure-code-checks.test.ts`.
- Advanced per-role `<details>` open state follows the saved config: `AdvancedRoleDetails` in `src/app/stories/[storyId]/model-settings-advanced.tsx` (`open={countTierOverrides(tier, saved) > 0}`), `saved={modelConfig}` passed from `model-settings.tsx`, new test in `model-settings-advanced.test.ts`.
- Late fix this pass: typecheck flagged `describe?`/`usableStatuses?` being optional in my Part A code. Guarded in `measure-code-checks.ts` and its test.

## Tasks
- **2.5a** `src/lib/memory/arc-compaction.ts`: pure `buildArcSummaryText` (live chapters only via `isLiveChapter`, sorted, change clauses de-duplicated, 2400-char budget keeping latest, 300-char fallback). Unwired, no model call, never reads GM notes. 5 new tests in `arc-compaction.test.ts`.
- **2.6** `scripts/measure-retrieval.ts`, `scripts/fixtures/retrieval-queries.json`, `scripts/measure-retrieval.test.ts`. Loopback-only, env vars only, no model or embedding call, live chapters only, reports FTS as skipped when the RPC is absent. Fixture ships with an empty `queries` array (embeddings need a model call); script reports "no recorded queries: skipped".
- **3.1** `src/lib/moderation/term-packs.ts`, `src/lib/moderation/prefilter.ts`, `prefilter.test.ts`. Packs keyed by content rating only, layered. Pure and unwired. Genre-agnosticism scan extended in `src/lib/engine/genre-agnosticism.test.ts`.
- **3.3** `src/lib/moderation/prefilter.fixture.test.ts`.

## No existing story changes
Everything new is unwired or a standalone script. No change to turns, moderation call sites or resolvers. Absent switch means today's path.

## 3.3 is a smoke test only
n=2 positives. It is not safety evidence; the paid 50-case adversarial test is the gate. Per case (tripped at everyone/teen/mature): moderator-0 pass, none; moderator-1 pass, none; moderator-2 flag (injection), all three; moderator-3 block, everyone and teen only, not mature (expected, mature allows graphic violence; reported, not asserted). Trip rate on pass cases: 0/2 at every rating.

## Spec problems noted
- `mature` pack holds only hard categories, so a graphic-torture `block` case is a known miss at mature.
- Term-pack contents are a coarse starting list, not reviewed for coverage.
- `prefilterSubmissions` throws `PrefilterError` on an unknown rating; the 3.2 caller must treat a throw as tripped.
- 2.6 query embeddings cannot be generated without a model call.

## Checks (from apps/web)
- `npx vitest run`: Test Files 219 passed (219); Tests 2880 passed | 1 skipped (2881).
- `npm run typecheck`: `tsc --noEmit`, no errors (after the Part A guard fix above).
- Scripts tests via scratchpad config: Test Files 2 passed (2); Tests 12 passed (12). Note `scripts/*.test.ts` is outside the repo's vitest include, so `npx vitest run` does not run them.

## Skipped
- 2.6 live run against the local stack: no database commands allowed. Migration 2.1 is not applied, so FTS would be skipped anyway.

## Owner-decision items from the review (unchanged, not acted on)
3. Capability gating never fires.
4. Destroyed-stays-destroyed scope.
5. The 1.4 gate.
6. The `retrieval` key written on save.
