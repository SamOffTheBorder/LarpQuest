# Handoff: image tool smoke test (Codex B)

**From:** Manager  **To:** Builder (Codex B)  **Date:** 2026-11-21
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** image-smoke-test-B

## Goal
Confirm that this Codex account can generate one image with the built-in image tool from an unattended job in this project, and save it where the new image workflow expects. One image only. It is a test and a style candidate, not a chapter illustration.

## Read first
- `gm-rules/image-workflow.md`
- `HunterXHunterLarp/visuals/style-bible.md`

## What to make

One image. The prompt is the STYLE BIBLE block v0 from `HunterXHunterLarp/visuals/style-bible.md`, pasted whole, followed by this card:

```text
SHOT: a busy harbour street in a mid-sized free port at mid-morning. Stacked three-storey houses in cream stucco with teal and rust-red shutters and hand-painted pictogram shop signs (a fish, an anchor, a compass, no letters). A row of stalls where weathered guides and boatmen wait for customers. Four or five ordinary people at work: a porter with a crate, a woman mending a net, a boy running with a parcel. Gulls. Beyond the rooftops, one large airship moored at a mast and the masts of sailing ships. Clear sky, strong sunlight from the left, long crisp shadows. Wide establishing view from slightly above head height, 16:9. No named characters.
```

Finish for this candidate: **softer line and more painterly shading** (lean toward the illustrated, film-quality end of the style bible).

## Scope
- **Do:**
  - Generate ONE image with the built-in `image_gen` tool using the prompt above.
  - Copy it from this account's `generated_images` folder to `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-b.png`. Leave the original where the tool put it.
  - Write the exact prompt you sent to `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-b.prompt.txt` (UTF-8).
  - Look at the saved image and describe what it shows.
  - Do NOT edit `HunterXHunterLarp/visuals/manifest.md`; another job is writing to it at the same time. The Manager adds your row.
- **Do not touch:** anything else in the project. No other images. No edits to the style bible or any rules file.
- **Do not** use the `image_gen.py` command-line fallback, any API key, Higgsfield, or any other paid or third-party generator. If the built-in tool is not available, stop.
- **Work in:** the project folder. No git commands.

## Acceptance checks
- [ ] `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-b.png` exists and is a valid PNG; report its pixel size and file size.
- [ ] The `.prompt.txt` exists and holds the exact prompt.
- [ ] The done note states: which tool made the image, the original path under the Codex home, whether any paid path was used (expected: none), and anything the image got wrong against the prompt.

## Return format
Done note at `handoffs/2026-11-21-done-image-smoke-test-B.md` (template: `~/.agents/templates/done-note.md`).

## If blocked
If image generation is unavailable, refused, or out of usage: stop, and write the done note with the exact message the tool returned. Do not switch tools. Do not claim an image exists unless the file is in place.

## Gate
None. The owner decides later whether any candidate becomes the style anchor.
