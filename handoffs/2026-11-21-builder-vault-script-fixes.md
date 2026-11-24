# Handoff: repair the vault build script (review findings N1, N4, N5, N6, N9, N10)

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-21
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** vault-script-fixes

## Goal
`HunterXHunterLarp/tools/build-vault.py` builds a player-facing Obsidian vault from a campaign folder. An independent review found that its privacy filter fails open and that it can overwrite things it does not own. Repair the script so that GM-private text cannot reach the vault through ordinary Markdown structures, human-written notes and attachments are never overwritten, and stale published notes are retired instead of left readable. Add tests that prove it.

## Read first
- `handoffs/2026-11-21-done-review-fixes-and-vault.md`: findings N1, N4, N5, N6, N9, N10 and the section "Selected in-memory reproduction output". Those reproductions are your failing tests.
- `HunterXHunterLarp/tools/build-vault.py` (all of it, 682 lines)
- For real input shapes: `HunterXHunterLarp/entities/locations.md`, `HunterXHunterLarp/entities/factions.md`, `HunterXHunterLarp/entities/npcs/canon.md` (level-4 `#### GM-private: <name>` sub-sections), `HunterXHunterLarp/rules/nen.md` and `rules/progression.md` (a final `## GM-private` section), `HunterXHunterLarp/GM.md` line 3 (a whole-file banner).

## Scope
- **Do:** edit `HunterXHunterLarp/tools/build-vault.py`. Create `HunterXHunterLarp/tools/test_build_vault.py` (standard-library `unittest` only; load the script with `importlib` because of the hyphen in its name; tests work in a temporary directory and patch the module's `ROOT`, `VAULT` and `GMRULES`).
- **Do not touch:** any other file. In particular do not edit any `.md` source, anything under `HunterXHunterLarp/obsidian/`, `.obsidian/` settings, or `gm-rules/`. The Manager is editing the Markdown sources at the same time.
- **Do not run** the real build (`python HunterXHunterLarp/tools/build-vault.py`) against the real vault. The Manager runs it after reviewing your change. Run only the tests.
- **Do not read:** `GenImages/Photos/`. No git commands. No package installs: standard library only (Pillow is already used for images and stays optional).
- Keep the script's existing behaviour, note names, folder layout and output text wherever this handoff does not say otherwise. Do not refactor for style.

## Decisions already made (do not reopen)

### 1. Private filtering (N1). Fail closed.
Define one case-insensitive label pattern, `gm[- ]?private`, and use it everywhere.

- **Private heading:** any heading (level 1 to 6) whose text, after optional numbering, begins with the label (examples: `## GM-private`, `#### GM-private: Pariston`, `### GM-Private notes`). Skip the heading and everything after it until the next heading whose level is the same or shallower. Deeper headings inside it are part of it and are skipped. A horizontal rule does not end it. (This replaces both the current "level 2 means to end of file" and the current "any heading ends it" behaviour.)
- **Private list item:** a list item (`-`, `*`, `+` or `1.` marker, any indent) whose text begins with the label in any of these forms: `**GM-private:**`, `**GM-private**:`, `GM-private:`, `[GM-private]`, `**[GM-private]**`. Remove the item and its whole extent: following lines indented deeper than the item's marker, including nested lists and continuation paragraphs separated by one blank line.
- **Private paragraph:** a non-list line beginning with one of the same label forms. Remove through the end of that paragraph (the next blank line).
- The existing `PRIVATE_LINES` patterns (the "Next, if nobody interferes" bullet) get the same list-item-extent treatment.
- **Whole-file banner:** if any of the first five non-blank lines of a source file begins with the label (optionally bold, any case, for example `GM-PRIVATE. Players: ...`), the file must not be published at all. `strip_private` callers that publish file content must stop the build with a clear error naming the file.
- **Final guard:** after rendering, a note fails the build if any line (outside fenced code) still contains a label in one of the label forms above, or a heading beginning with the label. Plain prose that merely mentions the words (for example "is kept in the GM-private files") is allowed. The Manager is removing the remaining legitimate label-form uses from the sources, so the guard does not need an allow-list.

### 2. Ownership (N4)
- Ownership is recorded in a manifest file inside the vault: `.build-manifest.json`, holding `{"notes": [relative paths], "assets": [relative paths]}` written at the end of a successful build.
- A note is the builder's to overwrite only if its path is in the manifest. First run with no manifest: fall back to the frontmatter test, but parse it properly: the frontmatter must contain a line that is exactly the property `generated: true` (regex anchored to the whole line), not a substring.
- Notes in the `Templates` folder are written **without** the `generated: true` property and without the "Built from" footer, so that inserting a template into a new note does not carry builder ownership or builder text. They are owned through the manifest only. (On the first run they still carry the old marker, so the fallback adopts them.)
- A path collision with a note that is not in the manifest is skipped and reported, as now.

### 3. Images (N5)
- Before copying, collect every source image the gallery will use. If two sources would produce the same destination file name, stop the build with an error naming both. Do not pick one.
- A destination in `06 Images/files/` is overwritten only if it is listed in the manifest's `assets`. First run with no manifest: adopt a destination only if its stem equals a source stem. A destination that exists and is not owned is left alone, reported, and the gallery shows the source path as code instead of an embed.

### 4. Stale notes and whole-vault validation (N6)
- A generated note in the manifest that this run did not produce is stale. Move it (do not delete it) to `HunterXHunterLarp/obsidian/_retired/<YYYY-MM-DD>/<its relative path>`, outside the vault, creating folders as needed; if the target exists, add a numeric suffix. Report each move. Remove it from the manifest.
- When an optional source for `copy_whole` is missing, print a warning naming it (its old note then goes stale by the rule above).
- At the end, validate the whole player-visible vault: every `.md` under the vault, generated or not, is scanned for `SPOILER_SENTINELS`, the label forms, and `PRIVATE_LINES`. Any hit: print every file and the matched text, and exit with a non-zero status and the word `STOP`. Human-written notes are never modified by this; they are only reported.

### 5. Order of work and writes
- Render every note in memory and run the per-note guards **before** writing anything (today the fill-in forms and images are written before the guards run). If a guard fails, nothing is written.
- Write each file to a temporary name in the same folder and `os.replace` it into place.

### 6. Autolinking (N9)
Do not rewrite text inside: `~~~` fences as well as backtick fences; indented code blocks (indent of four spaces or a tab that is not a list continuation: that is, the nearest previous non-blank line with a smaller indent is not a list item); angle-bracket autolinks `<https://...>`; bare `http://` or `https://` URLs. Existing protections stay.

### 7. Headings inside code (N10)
`split_on` and the chapter splitter in `build_chapters` must ignore heading-looking lines inside backtick or tilde fences.

## Acceptance checks
- [ ] `python -m unittest HunterXHunterLarp/tools/test_build_vault.py -v` (run from the project root, or state the exact command you used) passes. Paste the full output.
- [ ] Tests exist for each of the reviewer's reproductions: nested heading inside a private section; multi-line private bullet with a nested list; `*` bullet; `GM-Private` case; `[GM-private]` paragraph; a public level-2 section after a `## GM-private` section survives; whole-file banner stops the build; ownership false positive (`notes: human generated: true example`) returns false; a human note at a colliding path is not overwritten; a template note carries no `generated: true`; two images with the same stem stop the build; an unowned attachment is not overwritten; a stale manifest note is moved to `_retired` and not deleted; the final whole-vault scan fails on a sentinel in a human note; tilde fence, indented code, angle URL untouched by autolink; a fenced `# Chapter 1 — Example` does not become a chapter while a real one does (use `\u2014` in the test source, not a literal typed through the shell).
- [ ] An end-to-end test builds a small synthetic campaign in a temp directory twice and shows the second run changes no file.
- [ ] `python -m py_compile HunterXHunterLarp/tools/build-vault.py` succeeds.
- [ ] The real build was not run. Say so.

## Self-check before handing back
- Re-read your diff against sections 1 to 7 and list, per section, the function that implements it.
- State anything in sections 1 to 7 you could not implement as written, and why. A design question comes back as a question, not a guess.

## Return format
Done note at `handoffs/2026-11-21-done-vault-script-fixes.md` (template: `~/.agents/templates/done-note.md`): what changed per section, the test output, anything skipped.

## If blocked
Stop and write the done note with what blocked you. Do not widen the scope.

## Revert path
The Manager keeps a copy of the current script at `HunterXHunterLarp/tools/build-vault.py.bak-2026-11-21` before this job starts.

## Gate
None. The Manager reviews the change (a different model than the author), then runs the real build.
