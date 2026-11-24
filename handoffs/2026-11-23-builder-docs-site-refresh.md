# Handoff: bring the docs site up to date with tonight's work

**From:** Manager  **To:** Builder (docs)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest (StoryForge)  **Task id:** docs refresh

## Goal
The owner asked for the site to be updated for everything done recently. "The site" is the Docusaurus docs site in `docs/`. Docs are served at the site root, so links look like `/architecture/campaign-import`. Update each page that is now out of date, so that it describes what the code actually does today. Do not describe plans as if they were built.

## What changed (check each against the code before writing it)
1. **Claude subscription route** (`openspec/changes/claude-subscription-route/`, all tasks ticked). Story text roles can use the owner's Claude subscription through a local bridge (`apps/web/scripts/claude-bridge.mjs`), with a choice of model and effort per role. `local-deployment.md` and `reference/model-roles.md` already cover this. Check that they are complete and accurate: the launcher starts the bridge, health is shown in the preflight badge, there is a 429 message, and memory retrieval is skipped when there is no embedder key (task 2.6). Fix any gap.
2. **One launcher with Voice Lab.** Read `storyforge-local.bat` and `storyforge-voice-lab.bat` at the project root. Describe what each starts and how Voice Lab is reached from StoryForge. `showcase.md` line 148 says Voice Lab "sits outside this repo's tracked code". Correct that line if the code says otherwise. Read `openspec/changes/` and `handoffs/` for the Voice Lab and KittenTTS notes, and mention KittenTTS only as far as those notes go (for example, "evaluated" or "proposed").
3. **Campaign import with a settings file** (`openspec/changes/campaign-import-config/`: proposal, design, the spec, tasks; code in `apps/web/src/lib/import/`). `architecture/campaign-import.md` describes only the older import, which works without a settings file. Add how a campaign folder's `storyforge-import.json` drives the import:
   - the audience split: which text players can read and which stays GM-only, and where the GM-only pieces go (private canon);
   - reference entities taken from headings;
   - character sheets, mapped section by section;
   - played chapters imported with no state replay;
   - the dry-run manifest and the `--manifest-json` flag;
   - the write command, including `--model-preset claude`.

   Keep the older path documented and say which path a folder takes. Read `handoffs/2026-11-23-done-campaign-import-config-5b.md` and `-6.md` if they exist, and describe only what is built. Use a made-up example campaign. Never quote anything from `HunterXHunterLarp/`, and never mention GM-private content.
4. `intro.md`, `showcase.md` and `phases/*`: change only sentences these changes made false. The showcase page is written for an interview audience. Keep its voice and structure, and add at most a short paragraph per change if one is worth showing.

## Scope
- **Do:** files under `docs/docs/`, plus `docs/sidebars.*` only if a new page is needed. Prefer editing existing pages.
- **Do not touch:** `apps/`, `openspec/`, `HunterXHunterLarp/`, `handoffs/` (except your done note), the Obsidian vaults, `package.json`, or any `.env*` file (do not read them either). No deletes. No git commands.
- MDX rules: braces in prose need a code span; do not use the `{#id}` anchor syntax. `onBrokenLinks` is `throw`, so every internal link must resolve.

## Acceptance checks
- [ ] From `docs/`, `npm run build` exits 0. Paste its last lines.
- [ ] Every claim you added names the file it came from in your done note. Each claim was checked against code, not only against specs.
- [ ] `grep -rn -i "GM-private\|threads/" docs/docs` shows nothing new that exposes campaign content.

## Return format
Write `handoffs/2026-11-23-done-docs-site-refresh.md` with these sections:
- Pages changed, and what changed on each, with its source file.
- Build output.
- Anything you could not confirm from the code.

## If blocked
Write what stopped you in the note.
