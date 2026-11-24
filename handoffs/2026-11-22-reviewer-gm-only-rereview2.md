# Handoff: GM-only rule visibility, re-review 2 (access rules for private universe content)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `gm-only-rule-visibility` re-review 2

## Goal
Confirm that the access rules for a universe's GM-only content now match the specification, so the change can be closed. This is a correctness review of our own application's permission logic and its tests. It is a fresh session: everything needed is in the files below.

## Read first
- `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`: the original review and the section "Re-review 1". Items F3, F4, F5, F6 are closed. Two items under F1 were left open there: R1.1 (the permission check and the data read were separate statements) and R1.2 (story ownership transfer could change who qualifies).
- `handoffs/2026-11-22-builder-gm-only-review-fixes-round2.md` (the Manager's binding decisions) and `handoffs/2026-11-22-done-gm-only-review-fixes-round2.md`
- `supabase/migrations/20261122000004_private_universe_inheritance.sql`, `supabase/tests/gm_only_rule_visibility.sql`
- `apps/web/src/lib/engine/private-universe.ts`, `private-universe.test.ts`, and the callers (turn context, rules page, schema editing)
- `openspec/changes/gm-only-rule-visibility/` (design, spec), `docs/docs/architecture/validation-gatekeeping.md`

## The rule being verified
A story uses a universe's GM-only rules and private canon only when both are true: the story was created by the universe's owner (recorded in `stories.inherits_private_universe`, set only by `create_story`), and the story's current owner is still the universe's owner. Owners and GMs of such a story, and the universe owner, may read the private row; nobody else may. The permission check and the read happen in one statement.

## Manager evidence (local database, after `supabase migration up`)
`gm_only_rule_visibility.sql`: all assertions passed. RLS coverage OK. `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility` SQL tests pass. Local advisors: no issues. App suite 1295 of 1295, typecheck clean.

## Questions to answer
1. Are R1.1 and R1.2 closed? Cite `file:line`.
2. **The creation flag.** Is `stories.inherits_private_universe` settable only by the server? Consider each way a `stories` row is written: the table's insert and update policies and grants for signed-in users, upserts, any other function that inserts or copies stories, the importer, premise finalization, guided creation. Is the trigger's role check correct, including on the hosted platform where function owners may differ from the local stack? Is the one-time backfill correct?
3. **No regression for the rightful owner.** Does every legitimate creation path for a universe owner's own story end with the flag set, and does the engine load the private content on every path that needs it (turn context, Gatekeeper, validator, rules page, schema editing, version upgrade)? Does a read error stop the operation instead of silently dropping the GM-only rules?
4. **The three read functions.** Grants, `search_path`, and what each returns for ids the caller is not entitled to (it should be indistinguishable from "no private content"). `load_private_universe_for_viewer` is callable by signed-in users: is its membership condition complete?
5. **Transfers.** Do the SQL tests cover a story moved to the universe owner, moved away, and moved back, using the real transfer function, with the expected result in each case?
6. **Tests.** Would the unit and SQL tests fail if the flag condition, the owner condition, or the single-statement read were removed? Name any that would not.
7. Anything in the design, spec or docs that no longer matches the code.

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/private-universe.test.ts src/lib/engine/stories.test.ts src/lib/engine/turns.test.ts src/lib/engine/universes.test.ts src/lib/engine/schema-editing.test.ts --configLoader native --pool threads` and `npm run typecheck` from `apps/web`; report the full suite as observed (another job is editing image and gateway files). Write only under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no database access.

## Return format
Append a "Re-review 2" section to `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`: findings by `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat it in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
