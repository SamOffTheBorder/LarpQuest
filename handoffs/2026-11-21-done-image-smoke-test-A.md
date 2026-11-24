# Done note: image smoke test A

**By:** Codex A (Builder)  **Date:** 2026-11-21  **Handoff:** `handoffs/2026-11-21-codexA-image-smoke-test.md`

## Result
Done: the built-in image generation tool produced one style candidate, saved with its exact prompt and recorded in the manifest.

## What was done
- Generated one image with the built-in `image_gen` tool; original retained at `C:/Users/blaze/.codex/generated_images/01a20106-283a-7af2-a9fe-0b03420559af/exec-6643bbae-2f4b-4182-8463-93f3e00d9021.png`.
- Copied it to `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-a.png` and wrote the exact submitted prompt to `HunterXHunterLarp/visuals/_smoke-test/style-anchor-candidate-a.prompt.txt`.
- Appended the test row to `HunterXHunterLarp/visuals/manifest.md`.
- The image depicts a bright anime harbour market, cream buildings with coloured shutters, fish/anchor/compass signs, people working, a boy with a parcel, a woman mending a net, gulls, a moored airship and sailing ships.
- Prompt deviations: there are substantially more than four or five people; the view appears close to eye level rather than clearly above head height. The requested porter with a crate is not clearly identifiable: a crate is visible behind a foreground figure, but carrying it is ambiguous. Lighting direction is not unmistakably from the left. The image is approximately 16:9 rather than exact 16:9.
- No paid generation path, API key, CLI fallback, or third-party generator was used.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Valid PNG, pixel size and file size | pass | System.Drawing opened PNG: 1672 x 941 pixels, 3,014,107 bytes. |
| Exact prompt exists | pass | UTF-8 prompt file contains the style block, shot card and finish submitted to the built-in tool. |
| Manifest row | pass | Chapter none; file `_smoke-test/style-anchor-candidate-a.png`; slot style candidate; v1; Codex A; checker blank; status test. |
| Original retained | pass | SHA-256 of original and copy both `89F262655E8A4F82169202BC95175A8FC5B990F4042681B03985E300C0764A68`. |
| Saved image inspected | pass | Opened saved image with `view_image`; generated image was also displayed by the tool. |

## Failed or skipped
No generation or acceptance check failed. Independent review and owner selection are pending. The done-note template suggests appending a project log, but that was skipped because the handoff explicitly says not to touch anything else in the project.

## Questions for the owner
- Does this candidate suit the desired style anchor? The owner chooses later, as specified in the handoff.

## Review
**Reviewer:** pending, different agent.
- No independent review performed in this job.

## Next
Manager to arrange independent review and present candidates for the owner's style choice.
