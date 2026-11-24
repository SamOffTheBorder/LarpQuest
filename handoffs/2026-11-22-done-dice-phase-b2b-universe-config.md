# Done note: dice phase B2b, universe version dice settings

**By:** Builder (Claude Sonnet 5.5)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-dice-phase-b2-services.md (PART B2b)

## Result
Done: universe create, new version, fork and private wrapper carry resolution_model and resolution_config, validated by the TypeScript registry; migration not applied to the live DB.

## What was done
- Migration `supabase/migrations/20261123000022_dice_universe_config.sql` (no begin/commit). Drops the 9-arg `create_universe_with_version` and `publish_universe_version`, recreates them with two trailing defaulted params (`p_resolution_model text default 'none'`, `p_resolution_config jsonb default '{}'`). `save_universe_version` and `clone_universe` replaced with the same signature, passing the settings. Grants repeated exactly.
- SQL test `supabase/tests/dice_universe_config.sql` (ends with a visible notice).
- `apps/web/src/lib/engine/universes.ts`: input schema gets `resolutionModel` (default 'none') and `resolutionConfig` (default {}); `resolveResolutionModel` validates before canon compression or any rpc and the normalized config is sent; both rpc paths (plain and private wrapper) pass the settings; reads return them; rows without settings read as 'none' and {}. `UniverseVersionInput` is now `z.input` so callers can omit the defaulted fields.
- `universes.test.ts`: mock rows carry the fields; 4 new tests.
- `database.types.ts`: hand-added `p_resolution_config?: Json` and `p_resolution_model?: string` to the Args of `create_universe_with_version` and `publish_universe_version` only.

## Changed signatures
- `create_universe_with_version(uuid,text,jsonb,text,jsonb,jsonb,jsonb,jsonb,jsonb,text,jsonb)`
- `publish_universe_version(uuid,uuid,jsonb,text,jsonb,jsonb,jsonb,jsonb,jsonb,text,jsonb)`
- `save_universe_version(uuid,uuid,jsonb,jsonb)` and `clone_universe(uuid,uuid)` unchanged signatures, new bodies.

## Diff summary against previous bodies (real diff run)
- create (vs 20260821000003): two new params; two locals `v_model`/`v_config` (coalesce to none/{}); shape check (slug regex, object, at most 16384 bytes) raising DR422 before the insert; insert adds the two columns. Nothing else differs.
- publish (vs 20260821000003): same additions; the shape check sits after the advisory lock and the ownership check, so the ownership error (42501) still comes first.
- save_universe_version (vs 20261122000002): `create function` becomes `create or replace`; both inner calls gain `p_version_data->>'resolution_model', p_version_data->'resolution_config'`. Private row insert unchanged.
- clone_universe (vs 20260823000002): `create or replace`; the inner create call gains `source_version.resolution_model, source_version.resolution_config`. No private row is copied, as before.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Migration + dice_universe_config.sql + gm_only_rule_visibility.sql in one rolled-back transaction | pass | "all assertions passed" for both, exit 0 |
| Migration + rls_coverage.sql, rolled back | pass | "RLS coverage OK", "Append-only constraints OK" |
| Live DB unchanged afterwards | pass | old 9-arg signatures still present, save_universe_version has no resolution reference |
| `npm test -- --configLoader native --pool threads` | pass | 140 files, 1786 tests passed (one earlier run showed 1 transient failure in a file I did not touch, while other agents were editing; the immediate re-run was clean) |
| `npm run typecheck` | pass | exit 0 |
| `npx openspec validate dice-roll-system` | pass | "Change 'dice-roll-system' is valid" |

## Failed or skipped
- Migration 022 is NOT applied to the live local DB (by instruction); verified only in rolled-back transactions.
- Tasks 2.4 and 2.6 NOT ticked: 2.4 also covers exact-roll overrides (not my part), and 2.6 says "regenerate" database.types.ts while I only hand-edited my signatures.
- `20261123000021_dice_binding_without_submission.sql` not loaded or touched.

## Questions for the owner
- A null `p_resolution_model`/`p_resolution_config` is coalesced to 'none'/{} rather than refused. Say so if you want nulls refused.
- Gap outside my scope: `apps/web/src/lib/engine/schema-editing.ts` (about lines 208-213) calls `publish_universe_version`/`save_universe_version` without the settings, so a schema edit publishes the new version with 'none' instead of carrying the previous version's settings forward. It needs a follow-up to read the prior version's settings and pass them.
- `campaign-importer.ts` and `research/publish.ts` call `createUniverse`/`publishUniverseVersion` and get 'none' by default; unchanged.

## Review
**Reviewer:** pending (a different agent than the author)

## Next
Manager applies migration 022 to the local DB, then a small handoff for schema-editing.ts carry-forward, then regenerate database.types.ts when 021 is also in.

## Round 2 (schema-editing carry-forward)

Change: `apps/web/src/lib/engine/schema-editing.ts` adds two lines to `publicArgs` (`p_resolution_model: previous.resolutionModel`, `p_resolution_config: toJson(previous.resolutionConfig)`). The private path builds `p_version_data` from `publicArgs`, so it carries them too. No other lines touched.

`marketplace.ts`: read, no change needed. `cloneUniverse` only calls `clone_universe`, which copies the settings in SQL (migration 022).

Caller table (apps/web/src, supabase/migrations):

| Caller | Settings |
|---|---|
| universes.ts createUniverse / publishUniverseVersion (plain and save_universe_version wrapper) | Preserved from input, validated by the registry |
| schema-editing.ts publishSchemaEdit (plain and private) | Preserved from the previous version (new this round) |
| marketplace.ts cloneUniverse -> clone_universe | Preserved (copied in SQL) |
| campaign-importer.ts, research/publish.ts (via createUniverse) | Defaulted to none on purpose (new universe) |
| save_universe_version (SQL wrapper) | Passes p_version_data settings; keys absent gives none/{} (see below) |
| clone_universe (SQL) | Preserved |
| Earlier migrations (20260817000002, 20260819000005, 20260821000003, 20260823000002, 20261122000002) | Superseded definitions only; no other positional callers |
| apps/web/scripts, e2e, tests | No callers |

Wrapper behaviour (tested in `supabase/tests/dice_universe_config.sql`, section 6): `save_universe_version` reads `resolution_model`/`resolution_config` from `p_version_data`. If the keys are absent it RESETS to none/{} (it does not inherit the prior version), identical to the plain RPC default and to the TypeScript path if it omitted them. That is why schema-editing passes them explicitly. A save with the keys carries them (new assertion).

Tests: new `apps/web/src/lib/engine/schema-editing-publish.test.ts` (3 tests, mocked service client): single_die model and config carried on the plain path; carried in `p_version_data` on the private path; none/{} version stays none/{}.

Checks (real output):
- Rolled-back SQL run 1 (migration + dice_universe_config + gm_only_rule_visibility): "all assertions passed", exit 0. Run 2 (migration + rls_coverage): "RLS coverage OK", "Append-only constraints OK", exit 0. Live functions still 9-arg (022 unapplied).
- Full suite: 141 files, 1789 tests passed, exit 0.
- `openspec validate dice-roll-system`: valid.
- Typecheck: exit non-zero, 3 errors, all in `src/lib/engine/dice.ts` (lines 90, 108, 135: null `rolls`/overrides and a `resource` field type). Not my file and off-limits; reported, not fixed. My files typecheck clean.
