# Handoff: revised reference images, Hunter × Hunter LARP (players' change requests)

**From:** Manager  **To:** Builder (Codex A)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** refs-hxh-v2

## Goal
Three players asked for changes to their characters' looks. The look sheets are already updated. Make one new reference image for each of the three new blocks with the built-in image tool. These are references, not chapter illustrations.

## Read first
- `gm-rules/image-workflow.md` (sections "One-time setup per campaign" and "Keeping things consistent")
- `HunterXHunterLarp/visuals/style-bible.md` (STYLE BIBLE block v1)
- `HunterXHunterLarp/visuals/style-anchor.png` (open it with `view_image` before generating anything)
- `HunterXHunterLarp/visuals/characters/vanitas/sheet.md`, `.../zyaire/sheet.md`, `.../yuma/sheet.md`
- For comparison only: the earlier `ref-candidate-v1.png` in each of those three folders, and `handoffs/2026-11-23-done-refs-hxh-characters.md`

## What to make

| # | File | Subject | Images to open with `view_image` first | Prompt |
|---|---|---|---|---|
| 1 | `HunterXHunterLarp/visuals/characters/vanitas/ref-candidate-v2.png` | Vanitas, look v2 | style anchor; `GenImages/Photos/Sammy/IMG_2925.png` | STYLE BIBLE block v1 + Vanitas **appearance block v2** + the card + the likeness line for Vanitas |
| 2 | `HunterXHunterLarp/visuals/characters/zyaire/ref-candidate-outfitb-v1.png` | Zyaire, Outfit B | style anchor only | STYLE BIBLE block v1 + Zyaire **Outfit B block v1** + the card |
| 3 | `HunterXHunterLarp/visuals/characters/yuma/ref-candidate-v2.png` | Yuma, look v2 | style anchor only | STYLE BIBLE block v1 + Yuma **appearance block v2** + the card |

Paste the style block and each appearance block word for word from the files. Do not retype them. Use the newest block named in the table, not the retired v1 blocks lower in the sheets.

**The card (same for all three):**

```text
SHOT: character reference. One person only, nobody else in frame. Full figure from head to shoes, standing, neutral relaxed pose, facing three-quarters toward the viewer, plain light-grey background, even soft light, no props other than the items in the description, no text. Portrait orientation.
```

**Likeness line for Vanitas (row 1):**

```text
Likeness: base the face shape, eyes, brows and hairstyle on the person in the reference photo, redrawn as an anime character in this style and made to look fourteen years old, clean-shaven. Take nothing else from the photo: not the room, the phone, the pose or the clothes.
```

The photo is of the player himself and was supplied by him for this purpose. Rows 2 and 3 use no photo, by those players' choice: do not open any file under `GenImages/Photos/Tamarii` or `GenImages/Photos/David`.

Points to check in each result (these are the players' requests):
- **Vanitas:** clearly a young teenager, not an adult; red streaks visible in dark hair; a small key tattoo on the left side of the neck; jacket with short tailcoat tails at the back; baggy cargo trousers; visibly scuffed, distressed boots; chains, scarf and gizmo bag still there.
- **Zyaire Outfit B:** no suit, tie or cape; draped asymmetric black leather jacket; long slim black jeans stacked over chunky black high-top sneaker-boots; **no brand names, logos or lettering anywhere**.
- **Yuma:** a Black boy with dark brown skin; a natural 4C afro, tightly coiled; drawn with care and dignity. Any caricatured feature or demeaning element is a hard failure: discard that image and say so.

Every sheet has a "Never" list. Read it and keep those things out of the image.

## Scope
- **Do:** one generation per row with the built-in `image_gen` tool. Copy each result into the path given (leave the original where the tool put it) and write the exact prompt beside it with the same name and `.prompt.txt` instead of `.png`. At most one corrective edit per image for a named defect, saved beside it with `-fix` added before `.png` (for example `ref-candidate-v2-fix.png`) and its own `.prompt.txt`. Append one row per image file to `HunterXHunterLarp/visuals/manifest.md`: chapter `none`, the file, slot `character reference: <name> v2` (Zyaire: `character reference: Zyaire Outfit B`), version, generator `Codex A`, checker blank, status `generated`.
- **Do not touch:** anything outside the three character folders, the manifest rows you add, and your done note. Do not overwrite or rename the existing `ref-candidate-v1.*` files. Do not name anything `ref-v1.png` or `ref-v2.png`; choosing is the owner's and each player's. Do not edit the sheets or the style bible. Do not copy, move or change the photos.
- **Do not** use the `image_gen.py` command-line fallback, an API key, Higgsfield or any other paid or third-party generator.
- **Work in:** the project folder. No git commands.

## Acceptance checks
- [ ] Each row has a PNG and a `.prompt.txt`, or a line in the done note saying why not.
- [ ] No more images than rows (plus at most one `-fix` each).
- [ ] The manifest has one new row per image file.
- [ ] The done note lists, per image: pixel size; each "points to check" item as met or not met; whether anything on the "Never" list appears; how many people are in frame; any visible text or logos; and whether any paid path was used (expected: none).

## Return format
Done note at `handoffs/2026-11-23-done-refs-hxh-v2.md` (template: `~/.agents/templates/done-note.md`).

## If blocked
If image generation is unavailable, refused or out of usage: stop and write the done note with what the tool returned, for each row. If the tool refuses row 1 because of the photo, make that row once more from the written description alone, say so in the done note, and go on. Do not switch tools. Do not claim an image exists unless its file is in place.

## Gate
REVIEW first: a different agent than the generator compares each image with its written description (the Manager arranges this). Then OWNER GATE: the owner and that character's player choose or reject. Nothing becomes an approved reference until then.
