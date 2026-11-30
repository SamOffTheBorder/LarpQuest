# Done: model-call-reduction batch 1 (0.1, 0.2, 0.3, 1.1, 1.2, 1.4, 5.1, 5.2)

Builder: Claude subagent. Date 2026-11-24. Tasks ticked in `openspec/changes/model-call-reduction/tasks.md`: 0.1, 0.2, 0.3, 1.1, 1.2, 1.4, 5.1, 5.2. Not ticked: 1.3 (not in scope).

## Per task

- **0.1** `apps/web/src/lib/ai/roles.ts`: four optional strict pass enums in `passes` (`validator_rules`, `retrieval`, `moderation`, `post_publish`); resolvers `resolveValidatorRules`, `resolveRetrieval`, `resolveModeration`, `resolvePostPublish` (about lines 285-297) return today's behaviour when the key is absent (`model`, `vector`, `model`, `separate`). Tests in `roles.test.ts` (absent, valid, unknown values; strict object still rejects unknown keys).
- **0.2** `withNewStoryPassDefaults` in `roles.ts` (about line 303): sets only `passes.gatekeeper='batch'` when absent; an explicit value survives. Wired at the single `create_story` call site, `apps/web/src/lib/engine/stories.ts` (the `p_model_config` argument, about line 306). Tests in `roles.test.ts` and `stories.test.ts` (blank, premise, guided; explicit `per_action` survives; no `retrieval` written; grep assertion that no existing-story path calls the helper). The existing "saves the subscription preset" test now expects `passes: { gatekeeper: 'batch' }`, which is the intended new-story behaviour.
- **0.3** `apps/web/src/lib/engine/turns.test.ts`, describe "Gatekeeper call counts for a 3-action turn (model-call-reduction 0.3)". Counts: `batch` = 1 gatekeeper call, `per_action` = 3 calls. Recorded gatekeeper outputs in `scripts/bakeoff/fixtures/structured.json` are parsed through the batch schema in the same describe. The paid bake-off was not run (owner-gated).
- **1.1** `apps/web/src/lib/engine/progression-models.ts`: `usableStatuses` field, set to `['available','mastered']` on `ABILITY_UNLOCK` only; test in `progression-models.test.ts` that every usable status is in that model's `statuses`.
- **1.2** New `apps/web/src/lib/engine/rules/code-check-data.ts` (`TERMINAL_ENTITY_STATUS_TERMS`, `DESTROYED_STATUS_TERMS`), `code-checks.ts` (`CODE_CHECKS` keyed by rule id `standard.dead_entity_acts`, `standard.destroyed_stays_destroyed`, `standard.capability_gating`; `runCodeChecks`; `renderMustNotLines` with `MUST_NOT_LIST_LIMIT=8`) and `code-checks.test.ts`. Whole-value, trimmed, case-insensitive matching; undeclared status gives nothing; unknown rule gives nothing; a throwing checker is caught; findings ordered by rule position, entity id, capability id; each carries the rule's visibility. `genre-agnosticism.test.ts` scans the new directory (one level below `lib/engine`) and passes.
- **1.4** New `apps/web/scripts/measure-code-checks.ts`, `scripts/fixtures/code-check-snapshots.json` (11 hand-built cases: positive and negative per rule, including undeclared-status cases), `scripts/measure-code-checks.test.ts` (4 tests). Optional `--local <story-id>` reads entity snapshots from a loopback URL only (`assertLoopback` refuses non-local hosts), taking `SUPABASE_LOCAL_URL` and `SUPABASE_LOCAL_SERVICE_ROLE_KEY` from the environment; it never reads `.env` and makes no model call. The local read was not run (no database commands allowed). Hand-built result: 11 of 11 agreed, 0 false positives, 0 misses.
- **5.1** New `apps/web/src/app/stories/[storyId]/model-settings-advanced.tsx`: `SHIPPED_PASS_KEYS` (empty, single place), `NewPassSelects` (renders only shipped keys; renders nothing today, so `post_publish` stays hidden), `AdvancedRoleDetails` (collapsed `<details>` with summary "Advanced: per-role models (N overridden)", `open` only when N > 0, using `countTierOverrides`). `model-settings.tsx` now wraps each tier's role grid in `AdvancedRoleDetails` and renders `NewPassSelects` in "Pass options". `<details>`/`<summary>` is natively keyboard accessible. Test: `model-settings-advanced.test.ts` (3 tests; static markup, no generation, no catalog fetch).
- **5.2** `apps/web/src/app/stories/[storyId]/settings-actions.ts`: `NEW_PASS_FIELDS` table (about line 40) and a loop in `updateModelOverridesAction` (about lines 199-213) parsing `validatorRulesPass`, `retrievalPass`, `moderationPass`, `postPublishPass` through `modelConfigSchema.shape.passes`. A default value deletes the key, except `retrieval`, which is always stored; `passes` is dropped only when empty; absent fields change nothing. Owner/GM enforcement is the existing `updateStoryModelConfig` check. Tests in `settings-actions.test.ts`, describe "New pass keys (model-call-reduction 5.2)": non-default stored and default deletes (3 keys), `retrieval: 'vector'` stored and `fts` replaces it, hidden keys preserved, player refused, unknown value rejected.

## How "no existing story changes" is proven

- Every new key is optional; resolvers return today's value when absent (0.1 tests feed an existing-shaped config through them).
- `withNewStoryPassDefaults` is called only at `create_story`; a grep assertion in `stories.test.ts` checks no existing-story path uses it.
- 5.2 never writes a key when its form field is absent; the "preserves hidden and other keys" test starts from an existing-shaped config.
- 5.1 renders no new select (empty shipped list); the picker grid is only wrapped, not changed.
- 1.1 to 1.4 add data and pure functions with no caller in the turn pipeline (1.3 not done), so no runtime path changes.

## Spec problems and notes

1. 0.2 and `tasks.md` do not say a new story created with `retrieval` absent will resolve to `vector` while 5.2 always stores `retrieval` explicitly once the form field is submitted. Because 5.1 renders no `retrievalPass` select yet, nothing submits it, so no existing story gains a `retrieval` key. Decision for the owner: whether the first slice to ship `retrieval` should write it on save for stories that never touched it.
2. 5.1 asks for a "local mocked catalog" test; the new test needs no catalog because the picker grid is passed in as children. Not a gap, but the literal wording does not apply.
3. 5.2 says "default value deletes the key" without naming defaults; I used the resolver defaults (`model`, `model`, `separate`). `retrieval`'s default (`vector`) is stored per the spec.
4. `scripts/*.test.ts` is outside the vitest include (`src/**/*.test.ts`), so the 1.4 test is not in the whole-suite run. I ran it with a scratch config (below). Typecheck does cover it. Decision for the owner: widen the include or move the script test under `src`.
5. `usableStatuses` is declared only on `ABILITY_UNLOCK`; other progression models that could gate capabilities by status would need entries before capability gating applies to them (undeclared status yields no finding, by design).

## Checks (from `apps/web`)

- `npx vitest run`: Test Files 215 passed (215); Tests 2845 passed | 1 skipped (2846). This includes `genre-agnosticism.test.ts`.
- `npm run typecheck` (`tsc --noEmit`): exit clean, no errors printed (an earlier TS2322 in `settings-actions.ts` was fixed).
- Scripts test with scratch config `vitest.scripts.config.mjs` in the session scratchpad: Test Files 1 passed (1); Tests 4 passed (4).

## Skipped

1.3 (held for 1.4 review), all slice 2, 3 and 4 tasks, any migration, `npm run build`, database or supabase commands, `--local` snapshot run, paid tests (bake-off, 10-turn A/B), `package.json` and lock file untouched.
