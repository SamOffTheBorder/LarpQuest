# Handoff: chapter images, <campaign> chapter <NNN>

**From:** Manager  **To:** Builder (Codex <A or B>, generator for this chapter)  **Date:** <YYYY-MM-DD>
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** images-<campaign>-ch<NNN>

## Goal
Generate the images listed in the plan for chapter <NNN> with the built-in image tool, save each one with its exact prompt beside it, and report honestly what came out.

## Read first
- `gm-rules/image-workflow.md`
- `<campaign>/visuals/style-bible.md`
- `<campaign>/visuals/chapters/ch-<NNN>/plan.md`  (the list of images; this is the brief)
- Every reference named in the plan: `<campaign>/visuals/style-anchor.png` and the `sheet.md` and `ref-v*.png` of each character and place in frame

## Scope
- **Do:**
  - For each row of the plan, open the style anchor and the listed reference images with `view_image`, then make ONE image with the built-in `image_gen` tool using the prompt in the plan exactly as written.
  - Copy the result from `<codex home>/generated_images/...` into `<campaign>/visuals/chapters/ch-<NNN>/` under the file name the plan gives. Leave the original where the tool put it.
  - Write the exact prompt you sent to `<same name>.prompt.txt` (UTF-8).
  - Look at each result. If it has a clear defect (wrong hair, missing signature item, extra limb, readable text, wrong number of people), make ONE corrective edit, save it as `-v2`, and keep `-v1`. Never overwrite a file: if the next version name is already taken, stop and say so.
  - Add one row per image to `<campaign>/visuals/manifest.md` with status `generated`.
- **Do not touch:** any file outside `<campaign>/visuals/chapters/ch-<NNN>/`, `<campaign>/visuals/manifest.md` and your done note. Do not edit sheets, the style bible, the plan, chapters or rules.
- **Do not** make an image for any slot the plan does not list. The plan has at most one slot per player and at most two extras (`extra-1`, `extra-2`). A `-v2` of a listed slot is a version of that image, not an extra image.
- **Fix round only:** the Manager lists here the images to correct and the defect in each. Save each correction under the next free version number: <list, or "not a fix round">.
- **Do not** use the `image_gen.py` command-line fallback, any API key, Higgsfield, or any other paid or third-party generator. Built-in tool only.
- **Work in:** the project folder. No git commands.

## Decisions already made (do not reopen)
- The style bible and the appearance blocks are fixed text. Do not rewrite or "improve" a prompt. If a prompt cannot work, say why in the done note.
- Slots for this chapter: <number of rows in the plan>, which is at most (players + 2).

## Acceptance checks
- [ ] Every row of the plan has either a PNG plus a `.prompt.txt` in the chapter folder, or a line in the done note saying why not.
- [ ] Every slot in the plan appears once: no player has two slots, and there are no more than two extras. Later versions are listed separately from slots.
- [ ] Each `.prompt.txt` matches the plan's prompt (or, for a corrected version such as `-v2` or `-v3`, records the edit instruction that made it).
- [ ] `manifest.md` has one new row per image.
- [ ] The done note has a table: file, what matches the references, what does not.

## Self-check before handing back
- List the chapter folder and paste the file names and sizes into the done note.
- State for each image whether you looked at it after saving.
- Scan the text files you wrote for stray `?` characters.

## Return format
Done note at `handoffs/<date>-done-images-<campaign>-ch<NNN>.md` (template: `~/.agents/templates/done-note.md`), including the table of deviations per image.

## If blocked
If image generation is unavailable, refused, or out of usage: stop, write the done note saying exactly what the tool returned, and list which rows were not generated. Do not switch tools. Do not claim an image exists unless its file is in the chapter folder.

## Gate
None for generation. Acceptance of the images is the checker's and then the owner's.
