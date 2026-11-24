# Handoff: second review - the applied fixes, the vault build script and the Obsidian vault

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-21
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** review-fixes-and-vault

## Goal
Loop 2 of 2. Your first review (`handoffs/2026-11-21-done-review-gm-rules-and-hxh.md`, findings R1 to R17) was acted on by the Manager (Claude). Since then the Manager also wrote a Python script that builds a player-facing Obsidian vault from the campaign folder, and several hand-written vault notes. None of that has been read by anyone but its author. Check it. Review only: change nothing.

## What the owner asked for (the standard)
- The earlier brief still applies (see `handoffs/2026-11-21-reviewer-gm-rules-and-hxh.md`, "What the owner asked for").
- New request, in the owner's words: "Set up the obsidian vault with the details we'd need and update us there of everything you did, structure, set up, world, etc". The vault is `HunterXHunterLarp/obsidian/Hunter x Hunter larp/`.
- The vault is read by the players. Nothing GM-private may be in it. Player characters, era, starting place and opening scene must still be undecided, and there must be no chapter.

## Read first
- `handoffs/2026-11-21-done-review-gm-rules-and-hxh.md` (your own findings)
- The files those findings named, as they are now: `gm-rules/README.md`, `gm-rules/UNIVERSAL_GM_RULES_v2.md`, `gm-rules/campaign-folder.md`, `gm-rules/image-workflow.md`, `gm-rules/templates/*`, and under `HunterXHunterLarp/`: `STATE.md`, `GM.md`, `README.md`, `session-zero.md`, `rules/*.md`, `entities/factions.md`, `entities/locations.md`, `entities/npcs/canon.md`, `entities/npcs/original.md`, `threads/clocks.md`, `visuals/manifest.md`, `research/canon-research.md`
- `HunterXHunterLarp/tools/build-vault.py` (new code, about 690 lines)
- The vault: `HunterXHunterLarp/obsidian/Hunter x Hunter larp/`. Read in full every note that does NOT have `generated: true` in its frontmatter (the notes in `00 Start Here/`, `01 How We Play/How we play (short version).md`, `03 World/Canon and invention.md`, `06 Images/Images - how it works.md`, `Welcome.md`, and the numbered fill-in sheets in `02 Session Zero/`). Sample the generated notes: all of `03 World/Groups/`, at least eight notes from `03 World/Places/`, eight from `03 World/People/`, six from `03 World/Nen/`, plus `05 Chapters/Current state.md`, `03 World/Eras.md`, `03 World/People.md` and `04 Characters/Characters.md`.
- GM-private sources, to know what must not appear in the vault: `HunterXHunterLarp/GM.md`, `HunterXHunterLarp/threads/story-threads.md`, `HunterXHunterLarp/threads/clocks.md`, `HunterXHunterLarp/entities/npcs/original.md`, and every "GM-private" line or section in the other campaign files.

## Questions to answer
1. **Fix verification.** For each of R1 to R14, R16 and R17: resolved, partly resolved, or not resolved, with the file and line that shows it. Did any fix introduce a new contradiction? (R15 was left for the owner on purpose; check only that `gm-rules/README.md` states it fairly.)
2. **Leaks.** Is any GM-private fact in the vault: a secret, a hidden truth about a place or group, a named original person's secret, a clock, a thread, a planned reveal, a breakthrough condition? Names of the public leaders of original groups and places appear in player-readable source files on purpose; report one only if the vault text reveals something players should not know about that person. Quote the line and name the private source it came from.
3. **The script.** Read `build-vault.py` as code. Report bugs and unsafe behaviour: any path by which GM-private text could be copied (think about heading levels, label spellings and list formats that `strip_private` would miss), any way it could overwrite a note a person wrote, any way it could delete or lose something, wrong chapter splitting against the heading format `# Chapter N — Title`, link rewriting that corrupts text (inside tables, code, existing links, or by matching a short alias inside another word), and behaviour when a source file is missing. You may run `python HunterXHunterLarp/tools/build-vault.py` once: it is idempotent and only rewrites notes it generated. Paste its output.
4. **Accuracy of the hand-written notes.** Does `00 Start Here/What has been set up.md` say anything that the files do not support (counts, what was tested, what was reviewed, what was not done)? Does `How we play (short version).md` misstate `gm-rules/UNIVERSAL_GM_RULES_v2.md` or the house rules? Does `Decisions we need to make.md` present anything as decided that is not, or leave out an open owner decision? Does `Images - how it works.md` agree with `gm-rules/image-workflow.md`?
5. **Undecided means undecided.** Does anything in the vault fix the player characters, the era, the starting place or the opening, or read as a chapter? Note: `PLAYERS` in the script and the five named question sheets come from the earlier campaigns' roster; the owner is asked to confirm the roster in `Decisions we need to make.md`. Say whether that is handled acceptably.
6. **Obsidian correctness.** Broken wikilinks, links whose alias pipe breaks a table, malformed frontmatter, embeds pointing at missing files, callouts that will not render. Check `.obsidian/app.json`, `templates.json`, `graph.json` and `bookmarks.json` are valid JSON with sensible values. Do not open `workspace.json`.

## Scope
- **Do:** read and report. Read-only review even though the sandbox allows writes. The one permitted command with side effects is the single build run in question 3.
- **Do not touch:** any file in the project except your done note. Do not fix anything. Do not generate images. No git commands.
- **Do not read:** `GenImages/Photos/` (real photos of the players), or anything under `~/.codex*` other than what you need to run.

## Acceptance checks
- [ ] A table with one row per earlier finding (R1 to R17): status and evidence.
- [ ] New findings ranked, most serious first, each with file and line, each marked **fix-now** or **owner-decision**.
- [ ] Each of the six questions has an answer, even if the answer is "nothing found".
- [ ] A line stating which files were read in full and which were sampled or skipped.
- [ ] The build command's real output, or a statement that it was not run and why.

## Return format
Done note at `handoffs/2026-11-21-done-review-fixes-and-vault.md` (template: `~/.agents/templates/done-note.md`). Put the tables in the "Review" section.

## If blocked
Say what could not be read or run. Do not guess at file contents.

## Gate
None. The Manager applies fix-now items and brings owner-decision items to the owner. This is the last review loop; anything still open after it goes to the owner.
