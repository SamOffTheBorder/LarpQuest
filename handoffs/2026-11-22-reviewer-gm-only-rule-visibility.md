# Handoff: review GM-only rule visibility and the import owner decisions

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `gm-only-rule-visibility` review 1; `campaign-import-polish` group 5 review

## Goal
Decide whether GM-only rules and canon are now unreachable by a player through every path, with the engine still using them, and whether the import severity and aggregate changes are correct. This is a security review: assume a player who knows the Supabase REST and RPC surface and has a valid member session.

## Read first
- `handoffs/2026-11-22-builder-gm-only-rule-visibility.md` (decisions and required behavior) and `handoffs/2026-11-22-builder-import-owner-decisions.md` section B
- `handoffs/2026-11-22-done-gm-only-rule-visibility.md` (reader table, limitations) and `handoffs/2026-11-22-done-import-owner-decisions.md` (Phase 1 section)
- `openspec/changes/gm-only-rule-visibility/` and the group 5 additions in `openspec/changes/campaign-import-polish/`
- `supabase/migrations/20261122000002_gm_only_rule_visibility.sql`, `supabase/tests/gm_only_rule_visibility.sql`
- Every application file the done notes list as changed, plus their callers

## Manager notes
- The Builder's job ended on a usage limit right after its done note was written. Its last logged command edited `apps/web/src/lib/engine/validator.ts` (a `privateContext` option). Check that file and its callers for a half-finished change.
- **Manager edit to the migration (review it too):** the three foreign keys had no delete action, which would have made deleting a story, chapter, universe or account fail once private rows existed. They are now `on delete cascade`.
- **Applied locally by the Manager** with `supabase migration up` (no reset). Results: `gm_only_rule_visibility.sql: all assertions passed`; `RLS coverage OK`, `Append-only constraints OK`; `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `search_story_visibility` SQL tests all pass; local advisors `No issues found`; `npm test` 117 files / 1185 tests pass; typecheck clean. You do not need Docker.
- The tree is not committed and holds several other jobs' work (dice files, deployment files, `roles.ts` tier work in progress, `experiments/world-map/`). Out of scope.

## Questions to answer
1. **Every reader.** Independently list every path that can return rule `check` text, canon text, compressed canon, supplemental archive documents, validation-report flag descriptions or proposal text: table selects under RLS, every RPC granted to `authenticated`, every server action, API route, page, export, share link, search, marketplace and clone path, realtime publications. For each, can a player obtain GM-only content? Compare with the Builder's reader table and name anything it missed.
2. **Database boundary.** Are the two policies correct for owner, GM, player, spectator, a member of an unrelated story pinned to the same universe version, the universe owner, and a removed member? Do the security-definer helper functions leak (search path, grants, callable by `authenticated` with arbitrary ids to probe existence)? Can `authenticated` call `save_universe_version` or `publish_chapter_with_private_flags`? Does `clone_universe` copy or return anything private? Is the added unique constraint on `chapters (id, story_id)` safe?
3. **Atomicity and constraint 2.** `publish_chapter_with_private_flags` wraps publication: can a failure writing private flags now block or roll back a chapter's publication, and is that acceptable? Does extraction still never delay publication?
4. **Engine.** Do the validator, Gatekeeper and context assembly receive public plus private rules and canon regardless of which member triggered the turn? Which client reads the private row, and can that read fail silently and drop GM-only rules from enforcement?
5. **Flag splitting.** Can a flag from a GM-only rule put rule text, or model-written text derived from it, into the member-readable report, a proposal, the chapter prose, the Consistency page, logs or `usage_log`?
5a. **Model-written reasons and image prompts.** The Gatekeeper and the moderator receive rules and return a reason that players read (rejected or adjusted actions, moderation notices). When the rule that triggered the reason is GM-only, what text reaches the player: the rule's `check`, a paraphrase of it, or a generic line? Trace it from the call's prompt input to the page that shows it. Separately, `apps/web/src/lib/engine/image-prompts.ts` (about lines 177 to 204) builds image prompts from chapter and entity material: can GM-only rules, private canon or GM notes enter an image prompt, which is sent to an outside provider and stored where members can read it? Report both as findings with `file:line` even if the fix belongs to a later change.
6. **Importer.** Are all canon-exception rules `gm` and `block`, other sections `warn` and member-visible, and is the canon-exceptions document absent from member-visible canon and the member-visible archive? Run the real-source check: no member-visible rule, canon value or archive document contains `Senju father`, `eye arc` or `SA-1`.
7. **Aggregates.** Is the skip rule structural only (constraint 1)? Check the dry-run log for a wrongly dropped real entity and a kept aggregate.
8. **Existing data.** A universe with no private row and a rule with no `visibility` behave exactly as before.
9. **Tests.** Would the unit and SQL tests fail on the leak they claim to prevent? Name any that would not.

## Scope
- **Do:** read; run `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web`, and the dry run command recorded in `handoffs/2026-11-22-done-import-polish-fixes.md`. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec, migration or campaign file. No `supabase` commands, no build, no database writes.

## Return format
Write `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, the real output of your checks, and a one-line verdict per change: APPROVE or CHANGES NEEDED. Repeat verdicts and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
