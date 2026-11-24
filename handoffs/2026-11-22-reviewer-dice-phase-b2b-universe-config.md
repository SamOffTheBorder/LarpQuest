# Handoff: review dice Phase B part 2b (universe versions carry dice settings)

**From:** Manager  **To:** Reviewer (Codex; a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` rest of task 2.4 and task 2.6, review 1

## Goal
Decide whether a universe version's dice settings are stored, validated, copied and carried forward correctly, and above all whether the four redefined universe database functions kept every check, permission and private-data rule they had before. This is a correctness review of our own migration, application code and tests.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-b2-services.md`: decision 6 in the main body and the last section ("PART B2b"); the rest of that file belongs to another part
- `handoffs/2026-11-22-done-dice-phase-b2b-universe-config.md`, both rounds (it contains the builder's diff of each new function body against the previous one, and a table of every caller)
- `openspec/changes/dice-roll-system/design.md` D1 and the Manager amendments at its end
- `supabase/migrations/20261123000022_dice_universe_config.sql` (new, not applied) and `supabase/tests/dice_universe_config.sql`
- The latest previous definitions of `create_universe_with_version`, `publish_universe_version`, `save_universe_version` and `clone_universe`: find them yourself across `supabase/migrations/` (candidates: `20260817000002`, `20260819000002`, `20260819000005`, `20260821000003`, `20260823000002`, `20260824000002`, `20261122000002` to `…006`) and do your own comparison; do not rely on the builder's diff
- `apps/web/src/lib/engine/universes.ts` and `universes.test.ts` (the file also carries finished work from two other jobs today: combined canon compression and a required usage recorder; review only the dice settings additions), `apps/web/src/lib/engine/schema-editing.ts` (the two added lines) and the new `schema-editing-publish.test.ts`, `apps/web/src/lib/engine/marketplace.ts` (unchanged, read to confirm), the two changed entries in `apps/web/src/lib/supabase/database.types.ts`
- Phase A registry: `apps/web/src/lib/engine/resolution-models.ts`
- `CLAUDE.md` constraints 1 and 5

## Manager evidence
In one rolled-back transaction: migration 022, then `dice_universe_config.sql`, `gm_only_rule_visibility.sql`, `rls_coverage.sql`, `dice_resolution.sql`, `search_story_visibility.sql`, `gm_canon_edit.sql`: all pass (first run, before the builder's round 2; the builder reran its own set after round 2). The database still has the old signatures (create and publish with 9 arguments). Builder totals: 141 files / 1789 tests. The builder's typecheck showed three errors, all in `apps/web/src/lib/engine/dice.ts`, which belongs to a different job that is still running: not part of this review. You have no Docker: judge the SQL by reading.

## Questions to answer
1. **Function fidelity.** For each of the four functions: compare the new body with the latest previous definition line by line. Is anything other than the dice settings changed, dropped or reordered (ownership checks, advisory locks, version numbering, private-data handling, first-pin and inheritance rules, error codes, return values)? Security mode, `search_path`, grants and revokes identical to before? After the migration, does any old overload remain callable, and does any SQL or TypeScript caller still use an old signature or rely on positional arguments that shifted?
2. **Settings rules in SQL.** Shape checks only (slug form, JSON object, size), no list of model names (constraint 1)? Null handling: the builder coalesces a null model or config to `none` and an empty object: correct, or should null be refused? Does the check run after authorization so an unauthorized caller learns nothing?
3. **Carry-forward.** Trace each way a new universe version comes to exist (create, publish, the save wrapper with and without private data, clone or fork, schema edit and auto-upgrade, campaign import, research publish): are settings preserved where they should be and defaulted where that is intended? The save wrapper resets to `none` when the keys are absent: is there any TypeScript path that calls it without the keys and should have kept them? Is the builder's caller table complete (search for the four function names yourself)?
4. **TypeScript.** Validation by the registry before any model call or database write; unknown model or invalid config raises a typed error and writes nothing; reads return the settings and default to `none`; the changed input type (`z.input`) does not loosen what callers may pass elsewhere. Any branch on a model slug outside the registry?
5. **Pinned stories.** D1 says a pinned story reads its exact universe version and cannot override it. Does anything in this part let a story, or a later version, change the settings of an already published version?
6. **Tests.** Does the SQL test use real roles for the permission cases and assert the copied values, not just absence of an error? Which tests fail if the fork stopped copying, if the schema edit stopped carrying, if the shape check were removed, if an old overload were left in place? Name any that would not. Is the new `schema-editing-publish.test.ts` exercising the real function with a mocked client?
7. Hand-edited types match the migration? Tasks 2.4 and 2.6 were left unticked by the builder (2.4 also covers overrides done in part 1; 2.6 says "regenerate" types): what would you tick?

## Scope
- **Do:** read; from `apps/web` run `npm test -- --configLoader native --pool threads` and `npm run typecheck` (report failures located only in `dice.ts`, `dice.test.ts`, `stories.ts`, `settings-actions.ts` or creator mode files as another job's, and move on). Write only the review note under `handoffs/`.
- **Do not:** edit any source, spec, migration or test; run database commands, builds, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b2b-universe-config-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, what was verified by running versus by reading, and a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
