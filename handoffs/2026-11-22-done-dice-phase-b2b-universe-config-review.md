# Done note: dice phase B2b universe config review

**By:** Codex B, Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-phase-b2b-universe-config.md`

## Result
Done: **APPROVE** the scoped B2b implementation; no fix-now correctness or permission regression found. The full test suite and typecheck are failing in other active jobs, as detailed below. Task 2.6 is not complete until types are regenerated.

The first attempt was blocked because the Manager's handoff was missing; review resumed after the file arrived.

## What was done
- Read the reviewer handoff, B2b builder scope and both builder rounds, D1 and Manager amendments, project/shared rules, and applicable app instructions.
- Independently searched every migration for the four functions, extracted each latest prior definition, and ran an in-memory Python unified diff against migration 022. Checked declarations, bodies, defaults, security mode, search_path, revokes and grants separately.
- Traced production callers across the repository, including schema edit/upgrade, marketplace fork, campaign import and research publish. Read the SQL test, registry, application additions and changed type signatures.
- Ran required web checks and a focused four-file suite. Wrote only this review note during the resumed review; no source, test, SQL, spec, task checkbox, database or live target changed. Review claim is complete and released through this note; no Manager-owned status changes made.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Independent latest-definition comparison | pass, by reading/tool diff | create/publish: `20260821000003_universe_version_validation_rules.sql`; save: `20261122000002_gm_only_rule_visibility.sql`; clone: `20260823000002_universe_marketplace.sql`. Only dice additions and `create or replace` on unchanged wrapper/clone signatures differ. |
| Caller search | pass, by reading | Repository-wide searches found production RPC callers only in `universes.ts`, `schema-editing.ts`, `marketplace.ts`, plus the SQL wrapper/clone bodies. Older migrations are superseded definitions; remaining references are tests. |
| Required full suite | **fail**, exit 1 | `npm test -- --configLoader native --pool threads`: `Test Files 1 failed | 141 passed (142)`; `Tests 1 failed | 1839 passed (1840)`. Failure in creator mode, outside B2b. |
| Required typecheck | **fail**, exit 1 | `npm run typecheck`: one TS2379 error in `src/lib/sentry-scrub.test.ts(56,47)`, part of the concurrent Sentry/creator work. No B2b error reported. |
| Focused suite | pass, exit 0 | `npm test -- --configLoader native --pool threads src/lib/engine/universes.test.ts src/lib/engine/schema-editing-publish.test.ts src/lib/engine/marketplace.test.ts src/lib/engine/resolution-models.test.ts`: `Test Files 4 passed (4)`; `Tests 48 passed (48)`. |
| SQL execution, migration application, RLS/advisor runs | skipped | Handoff expressly requires reading SQL without Docker/database commands. Manager/builder rolled-back SQL evidence was read, not independently rerun. |
| Build, browser, network/model calls, OpenSpec validation | skipped | Outside this review's requested commands; no implementation changes made. |

Real failure excerpts:

```text
FAIL src/app/stories/[storyId]/creator-panel-data.test.ts > projects only rendered poll fields
AssertionError: expected [ 'closes_at', 'id', 'options', …(5) ] to deeply equal [ 'id', 'options', 'status', …(4) ]

- Expected
+ Received

@@ -1,6 +1,7 @@
  [
+   "closes_at",
    "id",
    "options",
    "status",
    "submission_id",
    "tallies",

 ❯ src/app/stories/[storyId]/creator-panel-data.test.ts:19:37
Test Files 1 failed | 141 passed (142)
Tests 1 failed | 1839 passed (1840)

src/lib/sentry-scrub.test.ts(56,47): error TS2379: Argument of type '{ message: string | undefined; }' is not assignable to parameter of type 'ErrorEvent' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Property 'type' is missing in type '{ message: string | undefined; }' but required in type 'ErrorEvent'.
```

One preliminary `rg` command used a Windows wildcard as a path and returned `os error 123`; reran successfully using `rg ... supabase/migrations -g '2026112200000*.sql'`. No missing migration was inferred from that failed search.

## Review
**Reviewer:** Codex B (different author/model from Claude Sonnet's implementation).

No fix-now findings. Ranked nonblocking follow-ups:

1. **P3, owner-decision (completion scheduling): generated RPC return types remain stale.** `apps/web/src/lib/supabase/database.types.ts:2747` and `:2899` omit `resolution_model` and `resolution_config` despite both RPCs returning `universe_versions`; clone's inline return at `:2573` also remains stale. Root cause: B2b was deliberately limited to hand-editing input signatures; those input additions are correct, but they are not a regenerated schema. Current universe mapping casts the RPC row and works at runtime, so this is not a new runtime blocker. Keep task 2.6 open and regenerate all types after the Manager's local migration step, rather than marking regeneration complete.
2. **P3, owner-decision (test hardening): the new tests leave specific regressions uncovered.** `supabase/tests/dice_universe_config.sql:39` checks role privileges through ACL metadata, but all calls in this new test execute under the surrounding database role; it does not switch to authenticated/anon/service_role. Its fork fixture at `:83` has no source private row, so its no-private-copy assertion alone is vacuous. The existing `gm_only_rule_visibility.sql:223` does switch to authenticated with a player JWT and forks a universe containing private content, covering that privacy case in the required combined run. `universes.test.ts:328` publishes `none` rather than a non-none model on the plain publish path; `:348` checks generic rejection/row counts without canon input, a typed-error assertion or a model-call spy. Also the mock's `select()` ignores selected columns, so it would not catch accidentally omitting dice columns from the production reads. Add these assertions in a later authorized test pass; code inspection confirms the current implementation is correct on those paths.

### Answers to the handoff questions

**1. Function fidelity and overloads.** Independent diffs confirm create and publish retain all prior parameters/defaults in their original order and return the same composite row. Added parameters are trailing and defaulted; both old nine-argument signatures are explicitly dropped at migration lines 20-21. Previous five/eight-argument signatures were already dropped in earlier migrations; no additional overload definition was found. Publish retains advisory lock seed 1, ownership check and `42501`, then version calculation and insert in the original order. The shape check is added after ownership. Save retains the same signature, transaction/private-row insert and JSON-null handling for canon fields; only the two arguments on each inner call are added. Clone retains existence/public-or-owner checks, latest-version selection, lineage update and return; it adds only the two source fields to its inner create call. It still never reads private rows. All four retain volatile PL/pgSQL, SECURITY DEFINER and `search_path = public, pg_temp`. Create/publish/save revoke PUBLIC/anon/authenticated; the new create/publish explicitly grant service_role, while the old definitions depended on existing service-role/default privileges. This preserves the intended service-only boundary. Clone's revoke PUBLIC/anon and grant authenticated are unchanged. No first-pin/inheritance function is replaced by 022; migrations 003-006 govern separate helpers/triggers and are preserved. Applied ACLs/overload inventory were not queried in this review.

**2. SQL settings rules.** Only slug syntax, JSON object and the 16384-byte bound are checked, matching migration 020's table constraint. Arbitrary shape-valid model names are accepted in SQL; registry semantics remain TypeScript-owned. SQL NULL defaults to none/empty object, consistent with omitted arguments and old callers; there is no requirement to refuse it. JSON `null` as a config is distinct from SQL NULL and is rejected by the object check. On publish, ownership is checked before settings validity; create has no prior ownership lookup and is executable only by the service role. The wrapper inherits these authorization boundaries. No new genre/universe/media or model-slug branch appears outside the registry.

**3. Carry-forward.** Create/publish validate supplied input and send normalized settings on both public and private-wrapper paths. Missing input intentionally means none/empty object; publication is replacement input, not a merge with the previous version. Save mirrors this behavior when keys are missing. Every current TypeScript caller of save constructs both keys: universes from validated input, schema editing from the exact prior version. Both schema-edit RPC paths carry the settings at `schema-editing.ts:207`; its action upgrades only the requesting story when selected, through the existing upgrade RPC. Clone copies the latest source version's pair. Campaign import and research publish each create a new universe without dice settings, correctly defaulting to none. No other production positional caller was found; existing positions are unchanged. The builder caller table is complete for production callers; SQL regression tests also call the RPCs and are additional test-only callers.

**4. TypeScript.** `validatedResolution` calls the approved registry and stores its normalized config; both public APIs invoke it before canon compression or client/RPC creation. Unknown nonempty slugs and registry-invalid object configs throw `ResolutionConfigurationError` before writes; malformed outer input fails Zod parsing. Reads select both columns, return stored values and nullishly default missing legacy fields. Reads do not normalize unknown persisted slugs to none. `z.input` makes defaulted fields optional (including the already-defaulted progressionConfig); both accepting APIs still parse immediately, and no other production consumer of the alias was found. It does not bypass runtime validation. Existing schema edit and clone copy already-published settings rather than accepting new unvalidated dice input.

**5. Pinned stories.** No update to an existing universe version or story pin is introduced by this migration/application change. Publish inserts a new version; schema edit carries settings into a new version. `getUniverseVersion` filters the exact version, and the B2a effective-settings helper also filters the story's exact pin. Publishing a later version alone cannot alter that pin's settings. Existing standalone override restrictions remain in migration 020/B2a, outside this review's implementation scope.

**6. Test sensitivity (by reading, not mutation execution).** SQL section 5 compares the fork's actual model/config and lineage and would fail if either field stopped copying. SQL section 1 counts overloads and checks the eleven-argument tail, so leaving an old overload would fail. SQL section 7 expects DR422 for malformed slug/object/size: removing function checks would surface the table's different constraint error and fail those assertions. Publish size is not separately tested. The new schema-edit test imports the real `publishSchemaEdit`, mocks only dependencies/client and asserts outgoing arguments on both RPC paths; either removed carry field fails its first or second test. Default-none cases alone would not catch lost non-none values. The universe private-wrapper test checks the non-none model, but not full config equality; the SQL wrapper sections do check both values. See N2 for uncovered role/call-order/read-selection cases. No mutation trials were performed because source/test edits are prohibited.

**7. Types and task completion.** The two changed Args entries match the new names, optional defaults and text/jsonb types. Unchanged save/clone input signatures remain correct. Return types are incomplete as N1 describes. I would accept the universe half of 2.4; the Manager can tick the whole task once combining this approval with its already accepted exact-roll-override review. I would leave 2.6 unticked until actual regeneration and its checks. I changed no checkboxes.

## Failed or skipped
Full suite and typecheck are red with the exact unrelated outputs above; they are not represented as passes. SQL execution, live schema/signature verification, database advisors, build, browser and mutation trials were not run. Manager/builder SQL passes are prior evidence only. No migration was applied or gate cleared.

## Questions for the owner
None required for this scoped approval. Null handling follows the documented defaults. The Manager should schedule type regeneration and may schedule the nonblocking test-hardening items.

## Next
Manager records the scoped approval, handles any authorized local migration step separately, completes type regeneration before closing 2.6, and routes the creator/Sentry check failures to their active jobs. No deployment, commit or live-place write is authorized by this note.
