# Handoff: plan how to get the Hunter x Hunter campaign into StoryForge, ready for session zero

**From:** Manager  **To:** Reviewer (planning lane; you write a plan, no code)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** owner request of 2026-11-23: "get it ready so we can start a LARP, the Hunter x Hunter LARP specifically"

## Goal
The owner wants to start the Hunter x Hunter campaign in the StoryForge app on this PC (local database, models through the Claude subscription route now being built). The campaign folder `HunterXHunterLarp/` is prepared but deliberately has no player characters, era, starting place or chapter: the table decides those in session zero. Produce the smallest safe plan that ends with: a StoryForge story for this campaign exists in the local database with its world rules, Nen and progression rules, reference places, groups and people; everything the folder marks as GM-private is readable only by the owner and GMs; players can create their characters in the app after session zero with the fields of the campaign's own character sheet; and the owner has a short list of what to click to begin. You do not run or change anything: you read, and you write the plan.

## Read first
- `HunterXHunterLarp/README.md` (the table of which files players may read), `GM.md`, `session-zero.md`, `rules/` (four files), `entities/characters/_TEMPLATE.md`, `entities/locations.md`, `entities/factions.md`, `entities/npcs/canon.md`, `entities/npcs/original.md`, `threads/`, `canon-exceptions.md`, `STATE.md`, `rulings-log.md`
- What the importer makes of the folder today: `handoffs/evidence/hxh-import/dry-run-2026-11-23.txt` (0 chapters with one "no chapter headers" issue, 0 character sheets, only 7 entities recognised and all typed as factions including two from the GM-private `entities/npcs/original.md`, 111 blocks skipped as "reference", 3 private sections removed, 49 campaign rules all at `warn` and all member-visible)
- The importer: `apps/web/src/lib/import/` (all files, especially `campaign-folder.ts`, `campaign-importer.ts`, `dry-run-report.ts`, the entity and rules parsers) and `apps/web/scripts/run-import.ts`, `dry-run-import.ts`; the archived spec `openspec/changes/archive/2026-09-05-import-markdown-campaign/` and the changes `openspec/changes/import-npc-faction-location-entities/`, `campaign-chapter-format/`, `campaign-import-polish/`
- How the app stores what the plan needs: GM-only rules and private canon (`openspec/changes/gm-only-rule-visibility/`, `apps/web/src/lib/engine/rule-visibility.ts`, `universes.ts`), entity schemas and versions (`apps/web/src/lib/engine/schema-editing.ts`, `field-vocabulary.ts`), progression models (the dispatch table and `gated-capability-ladder`), turn settings (`combat_pause`, `resource_regen`, dice resolution settings in `apps/web/src/lib/engine/dice.ts` and `resolution-models.ts`), story creation (`apps/web/src/lib/engine/stories.ts`), the character designer
- `gm-rules/UNIVERSAL_GM_RULES_v2.md` and `gm-rules/campaign-folder.md` (the folder format the campaign follows), `UNIVERSAL_STORY_GM_PROMPT.md` (the GM rules in force)
- `CLAUDE.md` (constraints 1, 3, 5), the memory of how the Naruto campaign was imported is summarised here: it was imported on 2026-10-22 with `run-import.ts` into the local database (story `67e68673-…`), and the import makes model calls to compress the canon text using the story's model settings

## Questions the plan must answer
1. **What imports correctly today, what is lost, and what would leak.** For each file in the folder: which importer path reads it, what rows it would create (universe version, private canon, rules with which visibility and severity, entities with which type and visibility, history), what is skipped, and whether anything the README marks "players may not read" (`entities/npcs/original.md`, `threads/`, `GM.md`, "GM-private" lines, "Next, if nobody interferes" lines, the last sections of `nen.md` and `progression.md`) would become readable by a player through any table, page or export. Give file and line for each claim about the importer.
2. **Options, smallest first,** each with what the owner gets, what it costs to build, and its risks:
   - (a) no code change: run the importer as it is, with a prepared copy of the folder or importer arguments, and say exactly what would be missing;
   - (b) a small importer change so this folder's headings (numbered `##` blocks with `[C]`, `[C?]`, `[O]` tags; locations; factions; canon and original people) become entities of the right type, with GM-only visibility for the private file and private lines;
   - (c) anything else you find better (for example creating the story through the app's own flow and attaching the rules as canon).
   Recommend one. Engine code may not branch on this universe or genre (constraint 1): the importer must stay format-driven.
3. **Zero chapters.** The dry run treats "no chapter headers" as an issue and exits non-zero. Does `run-import.ts` refuse, or import an empty story? What should happen for a campaign that has not started?
4. **Character sheets after session zero.** Does the import give the story an entity schema for player characters when there are no sheets? The campaign's template (`_TEMPLATE.md`) has its own sections (Nen type, aura, abilities with conditions and prices, mastery tiers and so on): how should they become schema fields (through the importer, or through the schema editor after import), and can a player then create a character in the app?
5. **Rules.** All 49 rules arrive as `warn`, member-visible. Which should be GM-only, which `block`, which `log`, and is that decided by the folder's own tags or by a mapping the owner must approve? The hard limits in `nen.md` section 17 and `universe.md` "Hard rules of this world" are the candidates for `block`.
6. **Progression and dice.** Which registered progression model fits `rules/progression.md` (mastery tiers, vows, teachers), and what configuration; which dice resolution model and settings, if any, fit how `nen.md` section 14 says fights are judged; which `combat_pause` and `resource_regen` settings match `house-rules.md`. Only existing models and settings: name anything that does not fit as a gap, do not design a new model.
7. **Model calls during import.** Which calls the import makes, with which roles, and so what must be running (the Claude bridge on this PC) and roughly how many calls.
8. **The run steps for the Manager,** in order, with the exact commands, the row counts to take before and after, how to confirm nothing GM-private is member-readable (the queries or the page to open as a player), and how to undo (a new story can be retired; say how, without deleting other data).
9. **What the owner must decide or do** before chapter 1, as a short list (session zero answers, who the players are and their accounts, which Claude models and effort for which roles, whether images are used).

## Scope
- **Do:** read anything in the repository; read-only git; write only the plan note.
- **Do not:** edit any file except the plan note; run the importer's write path, database commands, builds, tests that write, model or network calls; read or print `.env.local` or `.env.development.local`. Other agents are editing `apps/web/src/lib/ai/` and `apps/web/scripts/` now.

## Return format
Write `handoffs/2026-11-23-done-hxh-storyforge-readiness-plan.md`: the per-file table for question 1; the options with a recommendation; if you recommend a code change, the builder jobs it splits into (files, acceptance checks, about 90 minutes each) and what a reviewer must check; the Manager's run steps; the owner's list. Mark every statement as read from code (with file and line) or assumed.

## If blocked
Say what you could not establish and why. Do not guess.

## Gate
None for the plan. Running the import and any change to how GM-private material is stored are decided by the Manager after reading it.
