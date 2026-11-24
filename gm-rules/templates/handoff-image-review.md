# Handoff: check chapter images, <campaign> chapter <NNN>

**From:** Manager  **To:** Reviewer (Codex <B or A>, the account that did NOT generate these)  **Date:** <YYYY-MM-DD>
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** review-images-<campaign>-ch<NNN>

## Goal
Look at each image made for chapter <NNN> beside its references and give each a verdict the Manager can act on.

## Read first
- `gm-rules/image-workflow.md` (sections "Per chapter" and "Keeping things consistent")
- `<campaign>/visuals/style-bible.md`
- `<campaign>/visuals/chapters/ch-<NNN>/plan.md`
- The generator's done note: `handoffs/<date>-done-images-<campaign>-ch<NNN>.md`
- Every image in `<campaign>/visuals/chapters/ch-<NNN>/` and the `sheet.md` and `ref-v*.png` of each character and place in frame (open images with `view_image`)

## Scope
- **Do:** review only. For each image check:
  1. **Identity.** Hair, skin, build, age, signature item and outfit match the appearance block at the version the plan names. Nothing from the sheet's "never" list appears.
  2. **Distinctness.** Two characters in one frame can be told apart.
  3. **Place.** The location matches its description.
  4. **Style.** It sits with the style anchor: line, palette, finish.
  5. **Content.** The moment is the one in the plan. No readable text, watermark, extra limbs or extra people. Nothing shown that the plan marks as a spoiler.
  6. **Record.** For a `-v1`, the `.prompt.txt` matches the plan. For a later version, it holds the edit instruction, and that instruction addresses the defect the version was made for.
  7. **Cap.** No player has more than one slot, and there are at most two extras (`extra-1`, `extra-2`). Versions of a slot are not extra images.
  - For reference images there is no plan: check each one against its written description in the reference handoff and on the sheet, and skip check 7.
- **Do not touch:** the images, the prompts, the plan, the sheets. Do not generate or edit any image. You may change only the `status` and `checker` cells of this chapter's rows in `<campaign>/visuals/manifest.md`, and write your done note.
- **Work in:** the project folder. No git commands.

## Acceptance checks
- [ ] One verdict per image: **accept**, **fix** (name the exact defect and the smallest edit that would cure it), or **drop** (say why a fix will not help).
- [ ] Each finding is marked fix-now or owner-decision.
- [ ] Manifest status cells updated to `accepted`, `fix requested` or `dropped`.

## Return format
Done note at `handoffs/<date>-done-review-images-<campaign>-ch<NNN>.md` with a table: file, verdict, defect, suggested edit, fix-now or owner-decision.

## If blocked
If you cannot open the images, stop and say so. Do not give a verdict on an image you did not look at.

## Gate
The owner has the final say on any accepted image.
