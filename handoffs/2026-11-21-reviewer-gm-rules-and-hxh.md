# Handoff: review the new GM rules, image workflow and Hunter x Hunter campaign folder

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-21
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** review-gm-rules-and-hxh

## Goal
An independent review of documents written today by the Manager (Claude) and its subagents, so the owner gets rules and a campaign folder that are internally consistent, honest about what is canon, and do what the owner asked. Review only: change nothing.

## What the owner asked for (the standard to judge against)
1. Improve the general storytelling and GM rules using lessons from the two earlier campaigns: keep what worked, change what held stories back, useful across worlds, long-term engagement, meaningful involvement for every player, respect for player choices, a world that changes naturally, and **no rigid chapter formula**. Preserve existing stories and rules.
2. An image workflow using ChatGPT image generation through both Codex accounts, following the shared handoff and review rules: per completed chapter at most one image per player plus at most two more (a maximum, not a quota); consistent appearances and places; a practical place to store images, prompts and references; no chapter images before a chapter exists; no paid generation without the owner's per-use approval; never claim an image was generated unless it was.
3. A Hunter x Hunter campaign folder: world guide, Nen rules, locations, factions, NPCs, story threads, character sheets, continuity tracking, visual references. **Canon separated from original ideas, uncertainty flagged.** A living world where people and events have their own goals. **Player characters, the timeline, the starting location and the opening scenario left undecided. No first chapter.**

## Read first
- `gm-rules/README.md`
- `gm-rules/UNIVERSAL_GM_RULES_v2.md`  (compare with `UNIVERSAL_STORY_GM_PROMPT.md`, version 1, unchanged)
- `gm-rules/lessons-from-past-campaigns.md`
- `gm-rules/campaign-folder.md`
- `gm-rules/image-workflow.md` and everything in `gm-rules/templates/`
- Everything under `HunterXHunterLarp/` (about 20 markdown files; skip the PNGs)
- `~/.agents/AGENTS.md` (shared rules: lanes, handoffs, hard rules)

## Questions to answer
1. **Internal consistency.** Do any two of these files contradict each other? Examples to look for: a rule in `UNIVERSAL_GM_RULES_v2.md` that `HunterXHunterLarp/rules/house-rules.md`, `rules/nen.md` or `rules/progression.md` breaks; a file path or file name cited that does not exist; a name of an original place, group or person spelled or described differently between `entities/locations.md`, `entities/factions.md`, `entities/npcs/original.md`, `threads/story-threads.md`, `threads/clocks.md` and `canon-exceptions.md`.
2. **Undecided means undecided.** Does any Hunter x Hunter file assume who the player characters are, fix the era or date, fix the starting place, write an opening scene, or contain story prose that reads as a chapter? Quote the line.
3. **Canon honesty.** Using your own knowledge of Hunter x Hunter: list statements tagged `[C]` (confident canon) that are wrong or doubtful, and statements with no tag that should have one. Say how sure you are. Do not spend long on web lookups; most fan wikis block automated fetches.
4. **Rules quality.** In `UNIVERSAL_GM_RULES_v2.md`: is any rule so vague a GM could not act on it, or so rigid it recreates the "every chapter the same shape" problem? Does anything in it conflict with the evidence in `lessons-from-past-campaigns.md`? Is anything important from version 1 lost without being mentioned in the README's change table?
5. **Image workflow.** Does `image-workflow.md` plus its templates obey the shared hard rules (no paid generation without per-use approval, review by a different author, no deletes, faithful reporting)? Is there any step a dispatched Codex job could not actually perform, or any place the cap of (players + 2) could be exceeded? Is the storage layout unambiguous?
6. **GM-private leaks.** Is anything that should be hidden from players sitting in a file players are told they can read?

## Scope
- **Do:** read and report. This is a read-only review even though the sandbox allows writes.
- **Do not touch:** any file in the project except your done note. Do not fix anything. Do not generate images. No git commands.
- **Do not read:** `GenImages/Photos/` (real photos of the players), or anything under `~/.codex*` other than what you need to run.

## Acceptance checks
- [ ] Findings are ranked, most serious first, each with file and line.
- [ ] Each finding is marked **fix-now** (clearly wrong; the Manager should correct it) or **owner-decision** (a judgement call).
- [ ] Each of the six questions has an answer, even if the answer is "nothing found".
- [ ] A line stating which files were read in full and which were skimmed or skipped.

## Return format
Done note at `handoffs/2026-11-21-done-review-gm-rules-and-hxh.md` (template: `~/.agents/templates/done-note.md`). Put the findings table in the "Review" section.

## If blocked
Say what could not be read. Do not guess at file contents.

## Gate
None. The Manager applies fix-now items and brings owner-decision items to the owner.
