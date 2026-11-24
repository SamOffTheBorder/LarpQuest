# Handoff: write the OpenSpec change for a configured, audience-safe campaign import

**From:** Manager  **To:** Reviewer lane, plans and specs (the same Codex session that wrote the readiness plan)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new change `campaign-import-config`

## Goal
Your plan `handoffs/2026-11-23-done-hxh-storyforge-readiness-plan.md` is accepted with the decisions below. Turn it into one OpenSpec change that three builders can implement one after another, so the owner's Hunter x Hunter campaign folder can be imported into the local StoryForge with zero chapters, the right world settings, public reference entities, and every GM-only source kept out of everything a player can read.

## Manager decisions (binding; they replace the open choices in your plan)
1. **Approach:** your recommended (b+c). Original NPCs, threads, clocks, `GM.md` and the private final sections of `nen.md` and `progression.md` become GM reference documents in the existing private universe store, with source path and section kept. They are not `entities` rows. Hidden tracked entities are out of scope.
2. **Configuration lives with the campaign:** `<campaign folder>/storyforge-import.json`, validated by a Zod schema, passed to both scripts as `--config <path>` (default: that file when it exists). No prepared copy of the folder: the importer applies the configuration to the original folder. With no configuration file the import behaves exactly as today (the NarutoLarp fixtures pin this).
3. **What the configuration carries** (names are yours to settle, the content is not): universe name; entity schema; progression model and its settings; resolution model and its settings; `allowEmptyTranscript`; source selection (paths excluded from every sink, for this campaign `obsidian/**`, `tools/**`, `visuals/_smoke-test/**`); whole-file private paths (`GM.md`, `threads/**`, `entities/npcs/original.md`, `obsidian/_retired/**`); private line labels (`Next, if nobody interferes`) beside the existing GM-private marker; paths whose audience is public although today's archive filter drops them (`canon-exceptions.md`, `STATE.md`, the rule files that only mention a private file name); extra public rule sources outside the folder (`../gm-rules/UNIVERSAL_GM_RULES_v2.md`: the campaign's house rules are written against it); per-section rule severity overrides keyed by the stable section id the dry run prints; and story defaults the script applies only when it creates the story itself (title, chapter format `campaign`, `combat_pause`, `resource_regen`), through existing engine functions.
4. **Rule severities for this campaign:** no section is `block` yet (a wrong block stops a chapter, and the table has not played). The four non-rule sections you named (House "Tags used in every world file", "Images", "Check-in"; Universe "Confidence report") are `log`. The other 45 stay `warn`. Ratified numbered canon exceptions keep today's policy (there are none).
5. **World settings for this campaign:** your section 3 field table as the entity schema, every field optional; `gated_capability_ladder` with cause tags `training`, `real-use`, `discovery`, `vow`, `breakthrough`; resolution `none`; `combat_pause` `before_first_blow`; `resource_regen` `none`.
6. **Entities:** numbered second-level headings tagged `[C]`, `[C?]` or `[O]` and tagged third-level people are recognised; the source file decides the type (`locations.md` location, `factions.md` faction, `npcs/canon.md` people as characters, its collective entries as factions); numbering and tags are stripped from the display name and kept as provenance in the data. Entity text is built only from the public side of the audience split. The dry run prints the full name/type manifest and the Manager approves it before any import.
7. **One audience split, used by every sink:** rules, canon compression input, entities and their creation history, archived sources, archived images. The dry run and the real import share one preflight, and the dry run reports every sink, including the list of private documents by path (never their text). A table row marked private removes that row, not the table.
8. **Empty transcript:** with `allowEmptyTranscript` the dry run exits 0 and reports "0 chapters"; a malformed chapter heading is still an error. The import refuses a target story that was ever pinned to a universe or has any chapter, entity or turn.
9. **Script guard:** `run-import.ts` refuses to write unless the Supabase address is loopback, or `--allow-remote` is given. It prints the story id, universe id and per-table counts written.
10. **Deferred, say so in the proposal:** a screen for the GM to read the raw private documents; structured clocks; hidden tracked entities; any change to `canon_exceptions` tables.
11. **Constraints:** no conditional on genre, universe or media type in engine or importer code (campaign facts live only in the configuration file); no migration; no new dependency; every model call still goes through the story's `summarizer` role and writes a usage row.

## Deliverable
- `openspec/changes/campaign-import-config/` with `proposal.md`, `design.md`, `specs/<capability>/spec.md` (requirements with SHALL or MUST; every requirement has at least one scenario; scenario headings use exactly four hashtags), and `tasks.md` split into three builder jobs in this order, each one about 90 minutes:
  1. Configuration schema, shared preflight, empty transcript, script flags and guard, legacy pins.
  2. The audience split applied to every sink, private documents preserved in the private universe store, with a canary test for each syntax and each sink.
  3. Heading recognition and source-decided types, plus the campaign's own `HunterXHunterLarp/storyforge-import.json` (decisions 3 to 5) and a dry-run manifest saved to `handoffs/evidence/hxh-import/`.
  For each job list the files it may touch, so two jobs never need the same change to the same lines, and the acceptance checks.
- Run `openspec validate campaign-import-config` and paste its output.
- A short done note `handoffs/2026-11-23-done-campaign-import-config-spec.md`: what you wrote, anything in the decisions that the code makes impossible or unsafe (with file and line), and the validate output.

## Scope
- **Do:** the new change folder and the done note only.
- **Do not:** edit application code, the campaign folder, other changes, STATUS or logs; run the importer, the database, models or builds.

## If blocked
A decision that cannot be implemented as written: say why with file and line, propose the nearest safe alternative in the design, and mark it in the done note. Do not stop the rest.

## Gate
None.
