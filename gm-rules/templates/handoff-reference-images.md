# Handoff: reference images, <campaign> (<style anchors | character sheets | place>)

**From:** Manager  **To:** Builder (Codex <A or B>)  **Date:** <YYYY-MM-DD>
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** refs-<campaign>-<topic>

## Goal
Make the reference images listed below with the built-in image tool, so that later chapter images have something fixed to match. These are references, not chapter illustrations.

## Read first
- `gm-rules/image-workflow.md` (sections "One-time setup per campaign" and "Keeping things consistent")
- `<campaign>/visuals/style-bible.md`
- For character references: `<campaign>/visuals/characters/<name>/sheet.md` for each character listed
- If a style anchor is already approved: `<campaign>/visuals/style-anchor.png` (open it with `view_image` before generating)

## What to make

| # | File | Subject | Prompt |
|---|---|---|---|
| 1 | `<campaign>/visuals/<path>/<name>-v1.png` | <subject> | style bible block + the block or card below |
| 2 | <one row per image; add or remove rows> | | |

**Card for style anchors:** a neutral scene with no named character: <for example "a busy harbour street at mid-morning, three or four ordinary people at work, one airship moored in the distance">. Each candidate is its own row in the table and differs from the others only in finish (line weight, shading, saturation): `style-anchor-candidate-a.png`, `-b`, `-c`.

**Card for a character reference:** the character's appearance block, then: "Full figure, standing, neutral relaxed pose, facing three-quarters toward the viewer, plain light-grey background, even soft light, no props other than the signature items, no text."

## Scope
- **Do:** one generation per row with the built-in `image_gen` tool. Copy each result into the path given and write the exact prompt beside it as `<same name>.prompt.txt`. One corrective edit per image for a named defect, saved as `-v2`.
- **Do not touch:** anything outside the paths in the table and your done note. Do not rename a candidate to `style-anchor.png` or `ref-v1.png`; choosing is the owner's.
- **Do not** use the `image_gen.py` command-line fallback, an API key, Higgsfield or any other paid or third-party generator.
- **Work in:** the project folder. No git commands.

## Acceptance checks
- [ ] Each row has a PNG and a `.prompt.txt`, or a line in the done note saying why not.
- [ ] No more images than rows (plus at most one `-v2` each).
- [ ] The done note lists, per image, what matches the written description and what does not.

## Return format
Done note at `handoffs/<date>-done-refs-<campaign>-<topic>.md`.

## If blocked
If image generation is unavailable, refused or out of usage: stop and write the done note with what the tool returned. Do not switch tools. Do not claim an image exists unless its file is in place.

## Gate
REVIEW first: a different agent than the generator compares each image with its written description (the Manager arranges this). Then OWNER GATE: the owner (and, for a character, that character's player) chooses or rejects. Nothing becomes `style-anchor.png` or `ref-v1.png` until then.
