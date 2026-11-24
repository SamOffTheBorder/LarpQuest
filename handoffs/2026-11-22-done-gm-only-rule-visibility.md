# Done note: GM-only rule visibility

**By:** Codex A Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gm-only-rule-visibility.md`

## Result
Done implementation: spec, private persistence, import routing, server projections, tests and docs are ready for independent review. The migration is authored and intentionally unapplied; database enforcement has not been runtime-verified by Builder.

## What was done
- Wrote and validated the new `gm-only-rule-visibility` proposal/design/spec/tasks before application code. Recorded role boundaries, full reader inventory, failure behavior, clone omission, model allocation and checkpoint.
- Added optional `visibility: 'members' | 'gm'` to `rules/types.ts`; absent remains member-visible. `rule-engine.ts` evaluates all rules and labels GM flags, preserving severity/suppression.
- Added pure `rule-visibility.ts` builders for write routing, Rules data, flag splitting and Consistency data. Private storage reasserts GM visibility when parsing; malformed private rules fail closed. Players receive no private rule text/count or flag scope IDs.
- Added `private-universe.ts`: trusted service read for generation/schema copying, separate session/RLS read for display. Existing `getUniverseVersion`/latest readers remain public-only. `universes.ts` separately compresses public/private canon using the existing summarizer role/usage/schema machinery and atomically writes private versions via the new RPC. Schema edits carry private rules/raw canon/compressed variants forward without model calls.
- `turns.ts` joins private rules and canon independently of the triggering member. Narrator, validator and Gatekeeper receive full context; private reads fail explicitly on database errors. `validator-call.ts` accepts optional canon context without changing legacy call shapes.
- Validation isolates public/private rule batches and matches violations only against the batch that produced them. Public flag explanations are generated without private rule or canon input. There are at most two concurrent validator calls, using existing role/usage/schema/budget machinery.
- Chapter publication splits GM flag details and invokes an atomic publication wrapper when needed. Member reports contain rule ID, severity and a fixed generic description; full descriptions and scope IDs live only in `chapter_private_flags`. Consistency authorizes before fetching private details; its pure projector reasserts member redaction.
- Rules server page gates private loading by owner/GM role and session RLS, projects data before rendering and shows a `GM only` badge. Consistency displays the private-rule badge and role-appropriate descriptions.
- `gatekeeper.ts` preserves its full internal verdict for narration but stores only a generic explanation, no model-generated limits/alternative/cost, in member-readable proposal history whenever private context was supplied. This closes the derived explanation copy path without another private detail table.
- Importer marks numbered exceptions GM-only/block and sends the **entire original** exception document to private canon. `buildCampaignCanonBible` excludes the exception source from public compression input. Private exception IDs use source + number, avoiding spoiler headings in public flag IDs/failure reasons. Ordinary source rules retain Phase 1 warn severity.
- Added `public-archive.ts`: excludes canon-exceptions/GM source documents and conservatively omits documents referencing GM documents, then applies existing explicit-marker filtering. This also protects direct supplemental sync. Raw source folders are intact. Broad document omission is deliberate because unmarked references can repeat GM-only information; no secret-phrase matching is used in implementation.
- Authored `supabase/migrations/20261122000002_gm_only_rule_visibility.sql`: two private tables, SELECT-only RLS, exact-version role checks, fixed search paths, explicit grants/revocations, a composite chapter/story FK, and service-only atomic version/publication wrappers. No existing migration was edited. `clone_universe` requires **no change**: public rows no longer contain the private payload, and it never reads/copies the private table.
- Authored transactional `supabase/tests/gm_only_rule_visibility.sql` with actual authenticated role changes for player/unrelated denial, GM/story-owner access, universe-owner access to versions, exact-version isolation, private-flag story authorization, clone omission and trusted RPC grant checks. No rows were written to any database by this run.
- Mirrored the new schema/RPC types in `database.types.ts` without connecting to a database. Updated validation-gatekeeping and universe-versioning architecture docs; added no links.

### Root causes addressed
1. A JSON visibility key cannot protect secrets inside a row already readable by members/public users. Private payloads now live behind separate database authorization.
2. Clone RPC copied and returned the same shared columns. Keeping private content outside those columns makes existing clones public-only.
3. Validator descriptions were stored directly on member-readable chapters. The new splitter and atomic private detail write close that payload path.
4. Public compression and archives mixed source audiences, including unmarked exception headings. Separate compression inputs and conservative archive construction prevent those originals being published.
5. A private heading encoded in a rule ID could leak via an otherwise generic flag. Imported private IDs now use only exception numbers.

## Reader table

| Path | Client / handling |
|---|---|
| Direct universe_versions SELECT / public universes | RLS public row contains public canon/rules only; no GM key in JSON |
| Direct universe_version_private SELECT | Session RLS: universe owner or owner/GM at exact story pin; no player/unrelated access |
| createUniverse / publishUniverseVersion / research publish | Service RPC; pure routing and separate audience compression; response contains public row only |
| schema-editing publish | Service read private then atomic copy with new version; no private data in public RPC arguments |
| turns.resolveUniverseContext / validator / retry / Gatekeeper | Service private read; full rules and canon retained internally; rules never filtered by triggering user |
| Rules page | Member assertion, role gate, session private read, pure projection before render; GM only badge |
| Consistency report/page | Member assertion; role gate before service private read; pure detail projection; generic player flags |
| Direct chapters SELECT / publication / share/export/search | Only safe report persisted; chapter readers return prose/public metadata; no private-table join |
| chapter_private_flags direct reads | Session RLS owner/GM for story; foreign key binds chapter/story pair |
| Gatekeeper proposals / getStoryProposalHistory | Private-context model detail not copied to public proposal storage; verdict remains visible |
| Rules canon_exceptions / override actions | User-authored override notes only, no automatic copying of private rule/flag descriptions |
| Marketplace listing / clone action / clone_universe RPC | Summary or public row only; no private table copy or return |
| Entity pages/actions / engine entities / schema actions | Public-only getUniverseVersion; use schema/progression; entity advisory generation sees public canon only |
| World page / advisor / arc planner | Existing public-only getUniverseVersion, no new private join; member-readable generated advisor history has public canon inputs only |
| Premise generation / story creation / getLatestUniverseVersion | Public-only latest version; no private data returned or used for public setup output |
| Import supplemental archive / story_import_sources | Pure public archive builder excludes private source/cross-reference documents before service upsert |
| Research review/draft routes | Existing owner-controlled drafts, no private table reader; published inputs routed by visibility |
| account-export.ts | Service read of personal profile/submissions/membership/usage only, no version/canon/report/private-table payload |
| scripts/backfill-npc-entities.ts | Operator-only script reads public entity schema, no private content needed |
| HTTP/API routes / share links / engine search.ts and lib/search | No private table reader; existing public version/report columns remain safe for new writes; search files untouched |

Inventory derives from recursive rule/canon/validation_report/getUniverseVersion caller searches in src and scripts plus database RPC/policy inspection. Existing historical rows are not backfilled and retain their old visibility.


## Files changed

New files: `rule-visibility.ts`, `rule-visibility.test.ts`, `private-universe.ts` under `apps/web/src/lib/engine/`; `public-archive.ts`, `private-routing.test.ts` under `apps/web/src/lib/import/`; the new migration/SQL test above; `openspec/changes/gm-only-rule-visibility/`; this note and verification evidence.

Modified application files: `apps/web/src/lib/engine/{universes,schema-editing,turns,validator,gatekeeper,rule-engine,consistency-report}.ts`, `rules/types.ts`, `apps/web/src/lib/ai/validator-call.ts`, the Rules/Consistency server pages, `apps/web/src/lib/import/{universe-builder,campaign-importer,campaign-supplemental}.ts`, and `apps/web/src/lib/supabase/database.types.ts`. Updated related universe/turn/Gatekeeper/Consistency/import tests, including the earlier private-content and supplemental tests whose expected public sinks changed. These changes build on pre-existing uncommitted work; they do not claim authorship of the prior importer/search/deployment changes.

Docs: `docs/docs/architecture/validation-gatekeeping.md` and `universe-versioning.md`. Handoff bookkeeping: `handoffs/STATUS.md`, Phase 1 note and append-only done-note log. No package/deployment/search/chapter-reader/chapter-nav edits by this run.

## Checks

Commands ran from `apps/web` unless noted. Evidence prefix: `handoffs/logs/2026-11-22-gm-only-rule-visibility-`.

| Check | Result | Real output / evidence |
|---|---|---|
| Spec validation before implementation | pass, exit 0 | `Change 'gm-only-rule-visibility' is valid`; validated before creating application/migration files. |
| `npx openspec validate gm-only-rule-visibility` | pass, exit 0 | Same result; `spec.log`. Revalidated after task completion. |
| `npm test -- --configLoader native --pool threads` | pass on permitted rerun, exit 0 | `Test Files 117 passed (117)`; `Tests 1178 passed (1178)`; `tests-rerun.log`. Full suite includes parallel jobs. |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit`, no diagnostics; `typecheck.log`. |
| Required unit/integration coverage | pass in suite | Legacy rules, write routing, full rule evaluation, pure role projections, duplicate-rule flag indexing, safe flag persistence, real campaign rules/canon/**all archived Markdown**, private create/publish/schema-copy/compression input separation, player-triggered generation, private read failure and server Consistency read gating. |
| Migration static RLS/grant check | pass, exit 0 | Both tables created with RLS and SELECT policies, no browser write policies; `migration-static.log`. No SQL execution. |
| Added-code vocabulary scan | pass for this packet, exit 0 | New non-test modules/migration have no campaign vocabulary. Tracked added-line scan has one match: the **pre-existing** `buildNarutoLarpEntitySchema` import in dry-run-report.ts, present in the initial file read before this packet. No universe/genre/campaign names added by this implementation; `name-scan.log`. |
| SQL tests / RLS coverage / advisors | skipped as instructed | Manager must apply migration and execute these; no database commands issued. |
| `npm run build` | skipped as instructed | No build command run for web or docs. |

Real-source assertions load the complete campaign folder, construct the public rule reference and every public archive document, and reject `Senju father`, `eye arc`, and `SA-1` case-insensitively. The GM reference is checked to retain private source data. Tests use mocks for model/database boundaries, never real paid calls.

## Failed or skipped
- First final full-suite run exited 1 in parallel `dice-notation.test.ts`: expected a result without `modifiers`, received `modifiers: []`. `Test Files 1 failed | 116 passed (117)` and `Tests 1 failed | 1158 passed (1159)`. Preserved at `tests-first-final.log` and `tests.log`. The authorized one rerun passed after parallel work advanced; no dice files were changed by Builder.
- Initial privacy implementation run had four expected legacy assertion/mock failures: new private RPC not handled by importer fake; old tests expected exception sources in public canon/archive and all compression prompts public. Updated mocks and assertions to verify the new separate sinks; subsequent suite passed.
- Intermediate typecheck failures were in new fixtures: missing `violated`, missing defaulted `progressionConfig` in typed input, and an exact-optional-property mismatch on recorded prompts. Corrected; final typecheck passes.
- Some exploratory `rg` invocations used wildcard/nonexistent path arguments and printed Windows path errors; corrected to directory/explicit-file searches. No application check result was inferred from those errors.
- SQL execution, migration application, RLS advisors/coverage, real import, paid calls, signed-in UI walkthrough and all builds were deliberately skipped. The migration is a file artifact only, and database runtime correctness still requires Manager verification.

## Questions for the owner
None required to finish this packet; the Manager's private-storage and omit-on-clone decisions were followed.

## Review
**Reviewer:** Pending independent Codex B review; Builder has not reviewed or approved its own code.

Attack first: run the SQL test **as written with authenticated role changes**, verify direct SELECT and clone RPC returns, exact-version role isolation, service-only write privileges, and atomic failure rollback. Exercise Rules/Consistency under signed-in player/GM sessions after applying the migration. Check conservative archive omissions against preservation expectations. Review the Gatekeeper public-history redaction and the imported opaque-ID change.

Material limits: no backfill (old public secrets remain where they were, as directed); conservative archive exclusion may omit otherwise public material in cross-reference documents; private-context model output can disclose implications in generated prose. This packet protects stored originals, private rule payloads and correctly attributed private flags; it does not implement a deterministic semantic-output secrecy policy. It must not be described as proving arbitrary model output is spoiler-free.

## Next
Manager applies the migration locally without reset, runs `supabase/tests/gm_only_rule_visibility.sql`, `rls_coverage.sql` and advisors, and obtains independent Codex B review before promotion. App code expects the new tables/RPCs to exist before use. No commits, deployment or gate clearance performed by Builder. Phase 1 results are in `handoffs/2026-11-22-done-import-owner-decisions.md`.
