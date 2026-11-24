# Handoff: GM-only rule and canon visibility, enforced at the database

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new OpenSpec change `gm-only-rule-visibility`

## Goal
GM-only rules and GM-only canon source text are stored where only the story's owner and GMs (and the universe's owner) can read them, at the database boundary, while the engine keeps using them. A player cannot obtain them through any page, API route, direct table read, RPC or clone.

## Why this handoff exists
Your done note `handoffs/2026-11-22-done-import-owner-decisions.md` was right to stop: `universe_versions` rows are readable in full by story members and by readers of public universes (`20260824000002_...sql:80-88`), and `clone_universe` copies and returns everything (`20260823000002_universe_marketplace.sql:107-121`). This handoff answers both questions you raised and permits the migration.

## Decisions (Manager, on the owner's "GM-only visibility flag" instruction of 2026-11-22; do not reopen)
1. **Private content lives in its own table**, not in a JSON key of a member-readable row. New table `universe_version_private`, one row per `(universe_id, version)`, holding the GM-only validation rules and the GM-only canon source documents (and their compressed forms if the engine needs them). RLS is enabled in the creating migration. Select is allowed to the universe's owner and to members whose role is owner or GM in a story pinned to that universe version. No client insert, update or delete policies: writes go through the trusted server path that already creates universe versions.
2. **`visibility` is the routing field.** The rule schema gains optional `visibility: 'members' | 'gm'` (absent means `members`, so every stored rule keeps parsing). At write time a `gm` rule is stored in the private table and never in `universe_versions.validation_rules`. Generic, no universe or genre names (constraint 1).
3. **The engine sees everything.** The validator loop, the Gatekeeper and context assembly evaluate and receive public plus private rules and canon. They must load the private row through a trusted server read that does not depend on the role of whichever member triggered the turn. Find how the engine reads universe versions today and say in the design which client each read uses.
4. **Clones and public universes never include private content.** `clone_universe` keeps copying only `universe_versions`; the private row is not copied and not returned. A cloner starts with the member-visible rules and canon only. Confirm the current RPC needs no change for this once private content is out of the copied columns, and add a SQL test proving a clone carries no private row. (Owner may later choose "new GM inherits"; the default is omit.)
5. **Flags raised by GM-only rules.** `chapters` rows, including the validation report, are readable by members. A flag raised by a `gm` rule is stored in the member-readable report with its rule id, severity and a fixed generic description only. Its real description goes to a new GM-only table `chapter_private_flags` (chapter id, story id, flags), RLS in the creating migration, select for story owner and GMs. The Consistency page shows GMs the detail and shows players that a GM-only rule flagged the chapter.
6. **Imported campaigns.** Every rule built from the canon-exceptions source is `visibility: 'gm'`, and the canon-exceptions document goes into the private canon, not the member-visible canon bundle or the member-visible supplemental archive.
7. **Existing data.** No backfill. Existing universes have no private rows and behave as today.

## Read first
- `CLAUDE.md` (constraints 1, 3, 5, 6, 7, 8; the Supabase gotcha about RLS coverage and advisors after every migration)
- Your own done note and the earlier import notes it lists
- `supabase/migrations/20260824000002_fix_create_story_overload_and_marketplace_rls.sql`, `20260823000002_universe_marketplace.sql`, the migrations that define `universe_versions`, `story_members` roles, `is_story_member` and any role-check helper, `chapters`, and `supabase/tests/rls_coverage.sql`
- `apps/web/src/lib/engine/universes.ts`, `marketplace.ts`, `rules/types.ts`, `rule-engine.ts`, `validator.ts`, `gatekeeper.ts`, `context.ts`, `consistency-report.ts`, `turns.ts` (where validation reports are written)
- `apps/web/src/lib/import/universe-builder.ts`, `campaign-importer.ts`, `campaign-supplemental.ts`
- `apps/web/src/app/stories/[storyId]/rules/page.tsx`, `consistency/page.tsx`, and every other reader of rules, canon or validation reports (exports, share links, search, API routes, universe and marketplace pages)
- Two finished changes as OpenSpec format models: `openspec/changes/story-rules-tab/`, `openspec/changes/gm-world-authoring/`

## Scope
1. **Spec first.** Create `openspec/changes/gm-only-rule-visibility/` (`.openspec.yaml`, `proposal.md`, `design.md`, `specs/<capability>/spec.md` deltas, `tasks.md`; requirements use SHALL/MUST, each with at least one scenario, scenarios use exactly four hashtags). The design includes the full reader table: every path that can return rule text, canon text or flag descriptions, and how each treats GM-only content. `npx openspec validate gm-only-rule-visibility` must pass before you write code.
2. **Migration** `supabase/migrations/20261122000002_gm_only_rule_visibility.sql`: the two tables, RLS enabled with policies in the same file, any security-definer function needed for writes (with `set search_path = public, pg_temp` and explicit revoke/grant lines), comments stating why. Do not edit existing migration files. Do not apply it: Docker commands are the Manager's. Never run `supabase db reset`.
3. **SQL tests** in `supabase/tests/`, same transactional style as `search_story_visibility.sql` (begin, do block, rollback, leaves no rows): a player cannot select the private row or the private flags; a GM and the universe owner can; a member of an unrelated story cannot; a clone has no private row.
4. **Engine and importer** per the decisions above. Filtering for pages happens in server code, in pure functions that can be unit tested.
5. **UI.** Rules page: GMs see GM-only rules with a `GM only` badge; players do not see them or their count. Consistency page per decision 5.
6. **Docs.** Update the architecture pages that describe rule storage, the Rules tab and the marketplace clone (`docs/docs/architecture/validation-gatekeeping.md`, `universe-versioning.md` or the page that covers clones). Braces in prose go in code spans. Do not add links you have not checked.

### Do not touch
- `apps/web/src/lib/search/`, `chapter-reader.tsx`, `chapter-nav.tsx`, `package.json`, `next.config.ts`, `wrangler.*`, `open-next.config.ts`, `docs/docs/architecture/cloudflare-deployment.md` (a parallel job owns deployment), existing migration files, other OpenSpec changes, campaign folders, `.env*`.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. No commits. No database commands, no real import, no paid model calls.

## Acceptance checks
- [ ] `npx openspec validate gm-only-rule-visibility` exits 0.
- [ ] From `apps/web`: `npm test -- --configLoader native --pool threads` passes with zero failures (a parallel job may change `node_modules` or deployment files while you run; rerun once if a failure is clearly outside your files, and report it).
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] Unit tests: a rule without `visibility` parses and is member-visible; write-time routing puts `gm` rules only in the private store; the rule engine evaluates public plus private rules; member-facing builders for the Rules and Consistency pages contain no GM-only text for a player and do for a GM; a flag from a `gm` rule is split into the generic member entry and the private detail; importer marks canon-exception rules `gm` and keeps the canon-exceptions document out of member-visible canon and archive; real-source test over `NarutoLarp/`: no member-visible rule, canon value or archive document contains `Senju father`, `eye arc` or `SA-1`.
- [ ] The migration file enables RLS on both tables and has at least one policy each (the Manager runs `supabase/tests/rls_coverage.sql`, your SQL tests and the advisors after applying it).
- [ ] Grep of changed non-test files shows no universe, genre or campaign name added.
- Do **not** run `npm run build`.

## Self-check before handing back (Builder)
Run every check above and paste the real result and exit code in the done note. Check that every `file:line` you cite exists. Recount any counts you report. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-gm-only-rule-visibility.md` from `~/.agents/templates/done-note.md`, including the reader table and anything a reviewer should attack first. Update your row in `handoffs/STATUS.md`.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions. A reader you cannot close without a wider change is a finding to report, not a reason to stop the rest.

## Gate
None. The Manager applies the migration locally and Codex B reviews before anything is promoted.
