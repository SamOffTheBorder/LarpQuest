# Handoff: review image prompt privacy (image group 1)

**From:** Manager  **To:** Reviewer (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `image-generation-expansion` tasks 1.1 and 1.2, review 1; closes finding F2 of `2026-11-22-done-gm-only-rule-visibility-review.md`

## Goal
Decide whether anything a player cannot read can still reach an image prompt, a stored prompt, or an outside image provider, and whether payer, role and usage logging are now correct on every image call.

## Read first
- `handoffs/2026-11-22-builder-image-privacy-group1.md` and `handoffs/2026-11-22-done-image-privacy-group1.md`
- Finding F2 in `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`
- `openspec/changes/image-generation-expansion/design.md` (D1 and "Manager review of revision 2"), `specs/image-prompts/spec.md`
- Changed files: `apps/web/src/lib/engine/image-context.ts` and its test (new), `image-prompts.ts` and test, `chapter-illustration.ts` and test, `phase-8-exit-criterion.test.ts`, `apps/web/src/lib/ai/media-gateway.ts` and test
- Every caller of the changed functions, plus any other place that builds an image or video prompt (grep `generateImage`, `generateVideo`, `image_prompts`, `chapter_images`, entity portrait or voice-lab reference paths)

## Questions to answer
1. **Every image input path.** List every code path that sends text to an image or video model or to a model that writes image prompts, and every path that stores a prompt members can read. Does each go through `image-context.ts`? Name any that does not (regeneration, retries, queued legacy rows, entity portraits, video, admin or script paths).
2. **The projection.** Can GM notes survive stripping (unrecognised note formats, notes split across paragraphs, notes in a chapter summary or title)? Is the entity selection limited to same-story touched ids in the query itself, not only after loading? Are entity names always member-visible, or can a hidden or unrevealed entity's name reach the prompt because the chapter touched it?
3. **Output side.** The prompt writer's output is stored and rendered. Since its input is now public material only, is there any remaining route for private text into the output (previously stored prompts being reused, a retry that appends an error message containing raw input, logs)? What do existing stored rows contain and how would the Manager list affected ones?
4. **Payer, key and budget.** Is the story owner's id and key used on every text and render attempt; is a missing owner or key a refusal before any provider call; is the spend check applied before the call and can a null or changed owner bypass it? Does using the owner's key with platform fallback change who pays for stories that worked before (compare with `HEAD`)?
5. **Usage rows (constraint 8).** Is exactly one usage row written for every submitted attempt, including HTTP errors with billing data, missing image, remote URL, transport failure and invalid JSON, and never two for one attempt? Is the declared role correct on each (`summarizer` for prompt writing, `illustrator` for rendering)?
6. **Behavior changes.** The prompt writer no longer sees entity field data, so prompts carry appearance only when the prose states it. Is that the only functional loss? List every changed expectation in existing tests and whether each is justified by the privacy rule. Does illustration-off now skip work it should skip, and nothing else?
7. **Publication independence (constraint 2).** Can any new refusal or error in these paths delay, fail or roll back publication?
8. **Tests.** Which new tests would pass with the projection bypassed? Is the "fails on original code" claim credible from the log `handoffs/logs/2026-11-22-image-privacy-baseline.log`?
9. **Constraints 1, 6, 7.** Any genre, universe or media-type branch; any hardcoded model id; any structured output not parsed through Zod.

## Scope
- **Do:** read; run `npx vitest run src/lib/engine/image-context.test.ts src/lib/engine/image-prompts.test.ts src/lib/engine/chapter-illustration.test.ts src/lib/engine/phase-8-exit-criterion.test.ts src/lib/ai/media-gateway.test.ts --configLoader native --pool threads` and `npm run typecheck` from `apps/web`; also run the full suite and report it as observed (other jobs are mid-edit in bake-off, import and validator files). Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec or config file. No build, no `supabase` commands, no model calls, no network.

## Return format
Write `handoffs/2026-11-22-done-image-privacy-group1-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
