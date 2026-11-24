# Handoff: reference images, Hunter × Hunter LARP (character sheets)

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** refs-hxh-characters

## Goal
Make one reference image for each of the four player characters with the built-in image tool, so that later chapter images have something fixed to match. These are references, not chapter illustrations.

## Read first
- `gm-rules/image-workflow.md` (sections "One-time setup per campaign" and "Keeping things consistent")
- `HunterXHunterLarp/visuals/style-bible.md` (STYLE BIBLE block v1)
- `HunterXHunterLarp/visuals/style-anchor.png` (open it with `view_image` before generating anything)
- `HunterXHunterLarp/visuals/characters/vanitas/sheet.md`, `.../noah/sheet.md`, `.../zyaire/sheet.md`, `.../yuma/sheet.md`

## What to make

| # | File | Subject | Images to open with `view_image` first | Prompt |
|---|---|---|---|---|
| 1 | `HunterXHunterLarp/visuals/characters/vanitas/ref-candidate-v1.png` | Vanitas | style anchor; `GenImages/Photos/Sammy/IMG_2925.png` | STYLE BIBLE block v1 + Vanitas appearance block v1 + the card + the likeness line for Vanitas |
| 2 | `HunterXHunterLarp/visuals/characters/noah/ref-candidate-v1.png` | Noah | style anchor; `GenImages/Photos/Noah/IMG_7064.jpg`; `GenImages/Photos/Noah/Outfit.jpg` | STYLE BIBLE block v1 + Noah appearance block v1 + the card + the likeness line for Noah |
| 3 | `HunterXHunterLarp/visuals/characters/zyaire/ref-candidate-v1.png` | Zyaire | style anchor only | STYLE BIBLE block v1 + Zyaire appearance block v1 + the card |
| 4 | `HunterXHunterLarp/visuals/characters/yuma/ref-candidate-v1.png` | Yuma | style anchor only | STYLE BIBLE block v1 + Yuma appearance block v1 + the card |

Paste the style block and each appearance block word for word from the files. Do not retype them.

**The card (same for all four):**

```text
SHOT: character reference. One person only, nobody else in frame. Full figure from head to shoes, standing, neutral relaxed pose, facing three-quarters toward the viewer, plain light-grey background, even soft light, no props other than the items in the description, no text. Portrait orientation.
```

**Likeness line for Vanitas (row 1):**

```text
Likeness: base the face shape, eyes, brows and hairstyle on the person in the reference photo, redrawn as an anime character in this style and made to look fourteen years old, clean-shaven. Take nothing else from the photo: not the room, the phone, the pose or the clothes.
```

**Likeness line for Noah (row 2):**

```text
Likeness: base the face shape, eyes and hairstyle on the person in the reference photo, redrawn as an anime character in this style at fourteen years old. The second reference picture is for the clothes only (jacket with fur collar and red panels, zip vest, cross pendant, gloves, belt, leather trousers). Do not copy that picture's character: not the face, the blond hair, the facial scar, the pose or the drawing style.
```

The photos are of the players themselves and were supplied by them for this purpose. Rows 3 and 4 use no photo, by those players' choice: do not open any file under `GenImages/Photos/Tamarii` or `GenImages/Photos/David`.

Every sheet has a "Never" list. Read it and keep those things out of the image.

## Scope
- **Do:** one generation per row with the built-in `image_gen` tool. Copy each result into the path given (leave the original where the tool put it) and write the exact prompt beside it as `ref-candidate-v1.prompt.txt`. One corrective edit per image for a named defect, saved as `ref-candidate-v2.png` with its own `.prompt.txt`. Append one row per image file to `HunterXHunterLarp/visuals/manifest.md`: chapter `none`, the file, slot `character reference: <name>`, version, generator `Codex A`, checker blank, status `generated`.
- **Do not touch:** anything outside the four character folders, the manifest rows you add, and your done note. Do not name anything `ref-v1.png`; choosing is the owner's and each player's. Do not edit the sheets or the style bible. Do not copy, move or change the photos.
- **Do not** use the `image_gen.py` command-line fallback, an API key, Higgsfield or any other paid or third-party generator.
- **Work in:** the project folder. No git commands.

## Acceptance checks
- [ ] Each row has a PNG and a `.prompt.txt`, or a line in the done note saying why not.
- [ ] No more images than rows (plus at most one `-v2` each).
- [ ] The manifest has one new row per image file.
- [ ] The done note lists, per image: pixel size; what matches the appearance block and what does not; whether anything on the "Never" list appears; how many people are in frame; and whether any paid path was used (expected: none).

## Return format
Done note at `handoffs/2026-11-23-done-refs-hxh-characters.md` (template: `~/.agents/templates/done-note.md`).

## If blocked
If image generation is unavailable, refused or out of usage: stop and write the done note with what the tool returned, for each row. If the tool refuses a row because of the photo, make that row once more from the written description alone, say so in the done note, and go on to the next row. Do not switch tools. Do not claim an image exists unless its file is in place.

## Gate
REVIEW first: a different agent than the generator compares each image with its written description (the Manager arranges this). Then OWNER GATE: the owner and that character's player choose or reject. Nothing becomes `ref-v1.png` until then.
