# Done note: refs-hxh-characters

**By:** Codex A (Builder)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-codexA-refs-hxh-characters.md`

## Result
Done: four v1 reference candidates and their exact prompts are saved, awaiting independent review and owner/player choice.

## What was done
- Generated one candidate each using the built-in image tool and copied the results, leaving the originals in the tool's directory: `HunterXHunterLarp/visuals/characters/{vanitas,noah,zyaire,yuma}/ref-candidate-v1.png` and matching `.prompt.txt` files.
- Appended four generated rows to `HunterXHunterLarp/visuals/manifest.md`. No candidate was promoted to `ref-v1.png`.
- Generator observations below are for handoff only, not the required independent review. Each image is 1024 × 1536, contains one person, and used no paid path.

| Candidate | Matches and visible departures | Never list |
|---|---|---|
| Vanitas v1 | Dark layered hair, black clothes, white scarf, silver chains and rings, stud, and brown tool bag are visible. The trousers look loose rather than slim; the scarf is wrapped rather than worn loosely, and the face/build may read older than fourteen. | No facial hair, weapon, literal feathers, wings, halo or phone visible. |
| Noah v1 | Dark braids, fur collar, red panels, black vest, gloves, cross, belt and boots are visible. Hair appears somewhat shorter than collarbone length, and the face/build may read older than fourteen. | No blond or straight hair, facial scar, weapon, hat or hood visible. |
| Zyaire v1 | Dark locks, black suit and cape, white shirt, red tie, and arms behind head are visible. Tailcoat back is obscured by the cape; the figure does not clearly read as compact and muscular or twelve. The gold cape fasteners may be read as jewellery. | No white hair, crown, red cape or weapon visible; gold fasteners warrant review against the jewellery prohibition. |
| Yuma v1 | Afro, open black suit, white shirt, black tie, dark cord and gold inverted pendant are visible, with a subdued expression. The pendant reads as a flat triangle rather than clearly three-dimensional; the figure may not read as very thin. | No cape, red tie, weapon, carefree smile or apparent demeaning imagery visible. |

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| PNG and prompt per row | pass | PowerShell image inspection: `vanitas 1024x1536 prompt=True`, `noah 1024x1536 prompt=True`, `zyaire 1024x1536 prompt=True`, `yuma 1024x1536 prompt=True`. |
| No more images than allowed | pass | One v1 per row; no v2 generated. |
| Manifest row per image | pass | Four appended rows, one for each v1, checker blank, status `generated`. |
| Per-image observations and paid path | pass | Listed above; built-in tool only, no paid API or third-party path used. |

## Failed or skipped
- Initial Vanitas tool invocation with relative paths failed before generation: `AbsolutePathBuf deserialized without a base path at line 1 column 3043`. The absolute-path invocation succeeded.
- Corrective edits were not made; visible departures are recorded for the independent reviewer. Review and owner/player selection are pending gates.
- The done-note template's suggested history-log append was skipped because the handoff expressly limits writes to the four character folders, the added manifest rows, and this done note.

## Questions for the owner
- After independent review, should the owner and each player choose or reject their respective candidate? In particular, Zyaire's gold cape fasteners need a judgement against the no-jewellery rule.

## Review
**Reviewer:** Manager (Claude), 2026-11-23, looked at all four images beside their sheets.
- Vanitas v1: accept. Matches the block; reads sixteen rather than fourteen (owner-decision).
- Noah v1: accept. Braids reach the jaw, not the collarbone; reads a little older than fourteen (owner-decision).
- Zyaire v1: accept. Two gold cape clasps appear, not on the sheet; either add them to the sheet or ask for plain black (owner-decision, with Tamarii). Build is hidden by the cape.
- Yuma v1: accept. Gold jacket buttons and belt buckle are additions; pendant reads correctly; no demeaning imagery (owner-decision on the buttons, with David).
- Nothing from any "Never" list appears. One person per frame. Style sits with the anchor.

## Next
Manager to arrange independent image review, then present eligible candidates to the owner and each player for the owner gate. Do not promote any candidate before those gates.
