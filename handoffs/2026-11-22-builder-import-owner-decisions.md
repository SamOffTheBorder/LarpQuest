# Handoff: import owner decisions (rule visibility, severity, aggregates)

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** campaign-import-polish, group 5

## Goal
Apply the owner's three decisions on the campaign import so a fresh import is safe to show to players: GM-only rules never reach a non-GM member, only real rulings block generation, and aggregate labels stop appearing as entities.

## Read first
- `CLAUDE.md` (constraints 1, 3, 5, 7; Verification)
- `handoffs/2026-11-22-done-import-polish-fixes.md` and `handoffs/2026-11-22-done-import-polish-fixes-review.md` (what exists and what the reviewer left open)
- `openspec/changes/campaign-import-polish/` (proposal, design, specs, tasks)
- `apps/web/src/lib/engine/rules/types.ts`, `rule-engine.ts`, `validator.ts`, `consistency-report.ts`
- `apps/web/src/app/stories/[storyId]/rules/page.tsx`, `consistency/page.tsx`, and every other reader of `validationRules` / `canonBibleRulesOnly` (grep `validation_rules`, `validationRules`, `canonBible`)
- `apps/web/src/lib/import/universe-builder.ts`, `entity-block-parser.ts`, `dry-run-report.ts`
- `apps/web/src/lib/auth` / `requireRole` usage, to see how the code tells a GM or owner from a player

## Decisions already made (owner 2026-11-22, do not reopen)
1. **GM-only rule visibility flag.** Rules get a generic visibility field. `canon-exceptions.md` still contains unmarked GM-only text (for example the #6 heading and the eye-arc paragraph), so every rule built from the canon-exceptions source is GM-only.
2. **Severity (Manager's call).** Rules built from numbered canon exceptions stay `block`. Rules built from ordinary rules-file sections become `warn`.
3. **Drop aggregate entities.** Entries that are labels for a group of same-type entries (`Five Great Shinobi Villages`, `Land of Snow / Land of Iron / ... and others`) are not entities.

## Scope
### A. Rule visibility (engine, generic)
- Add an optional `visibility` field to the rule schema in `rules/types.ts`: `'members'` (default when absent, so every stored rule keeps parsing) or `'gm'`. No universe, genre or campaign names anywhere (constraint 1).
- GM-only rules are still evaluated by the validator exactly as before. Only display changes.
- A member who is not owner or GM must not receive the `check` text or heading of a `gm` rule through any path: the Rules page, the Consistency page (a flag raised by a GM-only rule may show that a GM-only rule flagged the chapter and its severity, never its text), exports, share links, search, API routes, universe detail or marketplace pages. Trace every reader and list them in the done note with the decision for each. Filtering happens on the server, before data reaches a client component.
- The canon bible shown to members (`canonBibleRulesOnly` and any other rendered canon value) must not carry the canon-exceptions document for non-GM members. Decide the smallest correct mechanism (for example keeping GM-only source documents under a separate key that member-facing readers skip) and explain it in the done note. Model context assembly keeps receiving the full canon, as today.
- If universes can be cloned or published to other users, say what happens to GM-only rules there. If closing that path needs a migration or a design decision, stop and report it as a question; do not add a migration in this round.
- Owners and GMs see GM-only rules on the Rules page with a clear `GM only` badge.

### B. Importer
- `buildCampaignValidationRules`: canon-exception rules get `visibility: 'gm'`, `severity: 'block'`; other sections get `severity: 'warn'` and default visibility.
- Dry-run report: show the counts per severity and per visibility.
- Aggregate entities: skip them by structure only. Suggested rules, adjust to what the sources support: a name that is a list (three or more ` / ` parts, or ends in `and others` / `etc.`); a heading whose own section yields a roster of entries of the same entity type as the heading would have. A faction heading whose roster is its member characters stays an entity (for example a group with a member table). List every dropped aggregate in the dry-run report's skipped section with the reason. If a clean structural rule cannot separate the two cases, stop and report it rather than naming entries.

### C. Spec
- Add `## 5. Owner decisions 2026-11-22` to `openspec/changes/campaign-import-polish/tasks.md`, one task per item, and scenarios to the rule-engine and campaign-import delta specs (exactly four hashtags per scenario). Keep `openspec validate campaign-import-polish` passing.
- Update `docs/docs/architecture/validation-gatekeeping.md` or `campaign-import.md` where they describe rule display or severity. The docs build uses `onBrokenLinks: 'throw'`; do not add links you have not checked.

### Do not touch
- `apps/web/src/lib/search/`, `chapter-reader.tsx`, `chapter-nav.tsx`, `supabase/migrations/`, `package.json`, `next.config.ts`, any Cloudflare or deployment file (a parallel job owns those), `openspec/changes/` other than `campaign-import-polish`, campaign folders (`NarutoLarp/` and the others), `.env*`.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. No commits. No database writes, no real import, no `supabase db reset`, no paid model calls.

## Acceptance checks
- [ ] `openspec validate campaign-import-polish` exits 0.
- [ ] From `apps/web`: `npm test -- --configLoader native --pool threads` passes with zero failures (plain `npm test` fails in your sandbox with `spawn EPERM`; a parallel job may change `node_modules` while you run, rerun once if a failure looks unrelated to your files and report it).
- [ ] From `apps/web`: `npm run typecheck` exits 0.
- [ ] New tests: a stored rule without `visibility` still parses and is member-visible; a `gm` rule is evaluated by the rule engine; the member-facing data builders for the Rules and Consistency pages contain no `gm` rule text for a player and do for a GM (put the filtering in pure functions so this is testable without rendering pages); importer severity and visibility per source; aggregate skipping with a kept faction-with-members case; real-source test: no member-visible rule or canon value contains `Senju father`, `eye arc` or `SA-1`.
- [ ] Dry run (command in `handoffs/2026-11-22-done-import-polish-fixes.md`) saved to `handoffs/logs/2026-11-22-import-owner-decisions-dryrun.log`: shows severity and visibility counts and the dropped aggregates.
- Do **not** run `npm run build`.

## Self-check before handing back (Builder)
Run every check above and paste the real result and exit code in the done note. Check that every `file:line` you cite exists. Recount any counts you report. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-import-owner-decisions.md` from `~/.agents/templates/done-note.md`, including the table of every reader of rule and canon text and how each treats GM-only content. Check off the new tasks.

## If blocked
Stop and write the question in the done note. Do not guess on design or owner decisions.

## Gate
None.
