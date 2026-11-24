# Handoff: GM-only rule visibility and import decisions, review fixes

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `gm-only-rule-visibility` fix round 1; `campaign-import-polish` group 5 fix round 1

## Goal
The five fix-now findings of the independent review are closed with tests that fail on the current code: a player can no longer obtain a universe's GM-only content by creating their own story on it, the validator keeps canon in both audiences, and the importer's archive filter, aggregate rule and dry-run report are corrected.

## Read first
- `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md` in full (findings F1, F3, F4, F5, F6 are yours; F2 goes to the image change; F7 is the owner's)
- Its probe script and logs: `handoffs/logs/2026-11-22-gm-visibility-review-probes.cjs` and `-probes.log` (reuse the probe cases as test fixtures)
- `openspec/changes/gm-only-rule-visibility/` and the group 5 section of `openspec/changes/campaign-import-polish/`
- `supabase/migrations/20261122000002_gm_only_rule_visibility.sql` (applied locally: do not edit it), `supabase/tests/gm_only_rule_visibility.sql`, `supabase/migrations/20260817000003_create_story_with_universe.sql`, `20260824000005_transfer_story_ownership.sql`
- `apps/web/src/lib/engine/stories.ts` (about line 274), `apps/web/src/app/stories/new/actions.ts` (about line 38), the premise-finalization creation path, `apps/web/src/lib/engine/validator.ts` (about line 78), `turns.ts` (about lines 1469 to 1510), `apps/web/src/lib/import/public-archive.ts`, `entity-block-parser.ts` (about line 95), `dry-run-report.ts`

## Manager decisions (binding)
1. **F1, who inherits a universe's private content.** A story inherits GM-only rules and private canon only when the story's owner is the universe's owner (`stories.owner_id = universes.owner_id`). Nothing a caller creates can mint that entitlement.
   - Database: a new migration `supabase/migrations/20261122000003_private_universe_entitlement.sql` replaces `can_read_private_universe` so the story branch also requires `s.owner_id = u.owner_id`. The universe-owner branch is unchanged. Keep grants, `search_path` and the revokes as they are.
   - Engine: the service-role read of the private row (turn context, Gatekeeper, validator, rules page, consistency, schema editing, anywhere else it is loaded for a story) goes through one function that returns the private content only when the same condition holds, and otherwise behaves exactly like a universe with no private row. A story owned by someone else on that universe is run on the public rules and canon only.
   - Creation: `createStory` must not accept a universe the caller may not use. Check what the existing rules allow (own universe, or a universe the existing policies let that user read, such as a public one) and refuse anything else with the existing typed error style. Apply the same check to every creation path, including premise finalization.
   - Ownership transfer: after a story is transferred to a user who does not own the universe, the story no longer inherits private content. Do not change the transfer function; state this in `docs/` where GM-only rules are documented and in the change's design.
   - Tests: extend `supabase/tests/gm_only_rule_visibility.sql` (or add a sibling file) with the attacker case the review describes (a player creates their own story pinned to the same universe version, then selects the private row: zero rows), the same-version unrelated owner/GM case (now denied), spectator, removed member, and the universe owner's own story with a GM member (allowed). Unit tests for the engine function and the creation refusal.
2. **F3, validator canon.** Keep public canon and private canon as separate inputs end to end. The member-rule batch always receives the public canon. When private content applies and has either private rules or private canon, a second batch runs with the combined canon over the GM-only rules plus the canon-dependent standard checks, and every flag from that batch is classified GM-only (generic member entry, detail in the private flag table) regardless of which rule produced it. A private row with no rules and no canon behaves as no private row. Another job may have extracted the validator's prompt construction into an exported function with byte-identical tests: read `validator.ts` again immediately before editing and keep that extraction and its tests passing (update the expected text only where this decision changes the prompt, and say so).
3. **F4, archive.** A document is left out of the member-visible archive when it references any private source document, for the whole private source set the importer already knows (not only `GM.md`). No campaign-specific phrases.
4. **F5, aggregates.** Drop a block only on structural evidence that it is a label listing other entities of the same type (the roster entries it names exist as their own blocks, or it is a heading over child entries). A counted name with a comma list is not enough. Anything ambiguous is kept and listed in the dry run under a new "possible aggregate, kept" section with its source path. `Training Grounds (numbered)` and `Clan compounds` are kept and listed there; add no name-based exception.
5. **F6, dry run.** Rule records keep `visibility`; the report prints counts per severity and per visibility; skipped blocks print their `sourcePath` and reason.
6. **Not in this job:** F2 (image prompts) and F7 (model-written prose). Do not change any narrator, Gatekeeper or image prompt.

## Scope
- **Do:** the files above, their tests, the new migration and SQL test, `apps/web/src/lib/supabase/database.types.ts` only if a signature changes, the two OpenSpec changes (requirement and scenario for decision 1; scenarios use exactly four hashtags), and the docs page that describes GM-only rules.
- **Do not touch:** the applied migration `20261122000002`, `apps/web/src/lib/ai/`, image files, dice files, tier files, `scripts/bakeoff/`, Cloudflare files, `package.json`, the lockfile, campaign folders, `.env*`, `experiments/`. Other jobs have uncommitted work in the tree: do not revert anything you did not write.
- **Database:** no Docker in your sandbox. Do not run any `supabase` command and never `supabase db reset`. Write the SQL so the Manager can apply it with `supabase migration up` and run the test through `docker exec -i supabase_db_storyforge psql`.
- No model calls, no network, no real import, no commits, no `npm run build`.
- Order of work: decision 1 first, then 3, 4, 5, and decision 2 last.

## Acceptance checks
- [ ] `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web` pass (paste totals).
- [ ] For each of F1, F3, F4, F5, F6: a named test that fails on the code as it is now and passes after (state how you confirmed the failure).
- [ ] The dry run command recorded in the review note runs; paste its rule counts by severity and by visibility, the aggregate skip list and the "possible aggregate, kept" list. The real-source phrase check still finds zero matches for `Senju father`, `eye arc` and `SA-1` in member-visible rules, canon and archive.
- [ ] A universe with no private row and a rule with no `visibility` behave exactly as before (existing tests untouched and passing).
- [ ] No conditional on genre, universe or media type (constraint 1).
- [ ] `npx openspec validate gm-only-rule-visibility` and `npx openspec validate campaign-import-polish` exit 0.

## Return format
Write `handoffs/2026-11-22-done-gm-only-review-fixes.md` from `~/.agents/templates/done-note.md`: per finding the root cause, the fix, the test name and files; real check output; the exact SQL commands for the Manager; anything you could not do as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval.
