# Done note: image smoke test B

**By:** Codex, Builder lane  **Date:** 2026-11-21  **Handoff:** handoffs/2026-11-21-codexB-image-smoke-test.md

## Result
Done: generated and saved one provisional style-anchor candidate and its exact prompt.

## What was done
- Used the built-in `image_gen` tool once; no paid API, CLI fallback, or third-party generator was used.
- Copied the image to `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-b.png`, preserving the original at `C:/Users/blaze/.codex-b/generated_images/01a20106-2a73-7602-a3c7-83d44dac079c/exec-050dc51e-f958-4e40-8a67-965bf3b3f62d.png`.
- Saved the exact submitted prompt to `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-b.prompt.txt`.
- Viewed the saved image: a brightly lit, painterly anime harbour market with cream buildings and coloured shutters, fish/anchor/compass pictogram signs, a crate porter, a woman with a net, a running boy carrying a parcel, gulls, an airship and sailing ships. The scene contains substantially more than four or five people, and the sky has prominent clouds rather than being entirely clear. The 1672 × 941 dimensions approximate, but are not exactly, 16:9.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Image exists and is a valid PNG; size | pass | System.Drawing decoded PNG: 1672 × 941 pixels; 2,891,689 bytes. |
| Copy matches original | pass | Both SHA-256: `2175FCDBBC23F707257A632F460294ADA556EA57496AC8132DFFC45E0351D995`. |
| Prompt exists and matches submitted text | pass | UTF-8 file read back against the submitted prompt: `True`. |
| Tool, original, paid path and deviations recorded | pass | See above. |

## Failed or skipped
No generation or file checks failed. The manifest was deliberately not edited, as instructed. No second image or corrective edit was made.

## Questions for the owner
- Whether this candidate should become the style anchor is the owner's later decision.

## Review
**Reviewer:** Pending independent review.

## Next
Manager may add the manifest row and arrange independent review and the owner's style choice.