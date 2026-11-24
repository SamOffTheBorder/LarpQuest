# Handoff: spec for the image generation expansion

**From:** Manager  **To:** Spec author (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new OpenSpec change `image-generation-expansion`

## Goal
A validated OpenSpec change that makes images a regular part of a story instead of an off-by-default extra: characters that look the same from image to image, portraits, place art, a story cover, illustrations placed inside the chapter, and an on-demand "illustrate this" control, all inside the existing spend caps. You write the spec only; no application code.

## Owner's words (2026-11-22)
"We need to figure out ... an image generator. ... Make sure to incorporate more image generation."

## Read first
- `CLAUDE.md` (constraints 1, 2, 5, 6, 7, 8)
- `handoffs/2026-11-22-done-model-role-research.md` section 4.4 (image models, prices, and the finding that `generateImage` sends text only, so nothing keeps a character consistent today)
- `docs/docs/architecture/media-generation.md`, `spend-caps.md`, `rate-limiting.md`, `search-export-sharing.md`
- `apps/web/src/lib/ai/media-gateway.ts`, `apps/web/src/lib/engine/image-prompts.ts`, `chapter-illustration.ts`, the entity reference image code (`supabase/migrations/20260908000001_entity_reference_images.sql` and its readers), `apps/web/src/components/chapter-prose.tsx`
- `openspec/changes/character-editor-presets-and-gm-rolls/` (reference image upload) and `openspec/changes/voice-lab-chapter-rendering/` as format models
- `handoffs/2026-11-22-spec-model-tiers-and-pass-consolidation.md` (a sibling change moves image-prompt writing into a merged "chapter digest" pass and makes `illustrator` the renderer only; build on that, do not respecify it)
- `gm-rules/image-workflow.md` (the owner's table rule for hand-run campaigns: chapter images cap at players plus two)

## Design direction from the Manager (follow it; push back in the done note if the code makes part of it wrong)
1. **Reference images make characters consistent.** `generateImage` gains optional reference images. For a chapter image, the references are the stored portraits of the entities the prompt names (the prompt writer returns entity ids alongside each prompt), up to the model's limit, chosen by a stated priority. Per-model limits (how many references, sizes) live in a small capability table keyed by model id with a safe default, not in branches.
2. **Portraits.** A character gets a portrait from its sheet: a `Generate portrait` control on the entity page and the creation form, and an opt-in story setting to make portraits for the starting cast when a premise is approved. A generated portrait is stored through the existing reference image path and becomes that character's reference. Uploaded reference images keep priority over generated ones.
3. **Place art.** A location entity can have an establishing image, generated on request or the first time a chapter image is set there, then reused as a reference for later scenes in that place.
4. **Story cover.** One cover image at premise approval or on request, shown on the story card and share page.
5. **Style is data.** Each story has a style bible: a short style text plus an optional style reference image, applied to every prompt. Presets are rows in a table of data. No branch on genre, universe or media type (constraint 1), and the existing "manga-style" wording in prompts becomes one preset rather than a constant.
6. **Images inside the chapter.** Each image prompt carries an anchor (the paragraph it depicts), so the reader shows the image at that point in the prose with a gallery fallback. Specify how the anchor is stored and how it survives prose edits and rollback.
7. **On demand.** A member can ask for an illustration of a selected passage, subject to rate limits, the story's image setting and the budget.
8. **How many, and what it costs.** Illustration becomes on by default for new stories with a per-chapter cap whose default is the number of player characters plus two (the owner's table rule), a per-story monthly image budget inside the existing spend caps, and a pre-spend budget check on every image call. Existing stories keep their current setting. Show the price per image for the chosen model in settings. Every image call writes `usage_log`, including failures (constraint 8).
9. **Never in the way.** Every image is generated after publication from a queue, as today. No image step can delay or reverse publication (constraint 2); a failed image is visible only on its own row and is retryable.
10. **Storage and access.** New tables or columns get RLS in the creating migration, gated through `story_members`; storage objects follow the existing bucket policy pattern. Say how share links and exports treat the new images. GM-only content must not leak through an image prompt: prompts are built from member-visible chapter text and member-visible entity fields only.
11. **Safety.** Image prompts pass the story's content rating; a provider refusal is recorded as a failed image with the reason, without retry loops. Uploaded and generated reference images of real people are out of scope: say so, and keep the existing upload rules.
12. **Creator overlay hook.** Expose the latest chapter image through the same read path a stream overlay could use later; do not build the overlay here.
13. **Phasing.** (A) reference images in the gateway with the capability table and tests; (B) portraits and style bible; (C) anchors and in-chapter placement; (D) place art and cover; (E) on-demand illustration, budget and settings UI; (F) docs. Each phase mergeable alone.

## Deliverables
`openspec/changes/image-generation-expansion/` with `.openspec.yaml`, `proposal.md` (including an **Owner decisions** section with recommended defaults and a rough cost per chapter at the proposed cap for the candidate image models), `design.md` (data model, queue flow, reference selection, decisions with alternatives), `specs/<capability>/spec.md` deltas (requirements use SHALL/MUST, every requirement has at least one scenario, scenarios use exactly four hashtags), and `tasks.md` (numbered groups by phase, each task under two hours, each naming the files it touches, tests included, a docs task).

## Scope
- **Do:** read code and write the files above plus your done note.
- **Do not touch:** application code, migrations, other OpenSpec changes, campaign folders, `.env*`. No commits, no database commands, no model or image calls of any kind.

## Acceptance checks
- [ ] `npx openspec validate image-generation-expansion` exits 0 (paste the output).
- [ ] Every new table, column and storage path has its RLS or bucket policy described.
- [ ] A scenario states that no image step delays publication, and one that an image call is refused before spending when the budget is exhausted.
- [ ] No requirement or task introduces a conditional on genre, universe or media type; style variation is data.
- [ ] Each file path a task names either exists or is marked as new.

## Return format
Write `handoffs/2026-11-22-done-spec-image-generation.md` from `~/.agents/templates/done-note.md`: what you specified, the owner decisions with defaults, anything in the Manager's direction you changed and why, and the validate output.

## If blocked
Write the question in the done note and finish the rest on your recommended default.

## Gate
None for writing the spec. Implementation starts only after the Manager reviews it and after the sibling model change's digest pass exists.
