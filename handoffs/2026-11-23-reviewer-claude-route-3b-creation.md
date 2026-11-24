# Handoff: review choosing the Claude subscription when a story is created

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half), review 1

## Goal
Story creation had two base model presets, local and hosted. This job added a third, "Claude subscription (this computer)", with a model choice (or the recommended mix) and an effort choice, carried through the premise draft, the created story and every research stage. Decide that a story created this way runs every text role on the subscription, that stored drafts made before the change resolve exactly as they did, and that the server refuses bad input. Read only: you write one review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-3b-creation.md` (six binding decisions), `handoffs/2026-11-23-builder-claude-route-3b-round2.md`, and `handoffs/2026-11-23-done-claude-route-3b-creation.md` (both rounds)
- `openspec/changes/claude-subscription-route/design.md` (D1, D5) and the spec scenario "Preset at story creation"
- `apps/web/src/app/stories/new/premise-model-grid.tsx`, `intent-form.tsx`, `actions.ts`, `actions.test.ts`, `guided-actions.ts` and its test, `page.tsx`; `apps/web/src/lib/engine/premise-schema.ts`, `premise.ts`, `stories.ts`; `apps/web/src/lib/research/schemas.ts`, `pipeline.ts`, `model-preset.test.ts`; `apps/web/src/inngest/functions/run-research-pipeline.ts`, `rerun-research-stage.ts`, `run-research-pipeline.test.ts`; in `apps/web/src/lib/ai/roles.ts` only `subscriptionChoiceSchema` and `resolveCreationPreset`; `git diff` of each
- `supabase/migrations/20260818000001_universe_drafts.sql` and `20260827000001_story_premise_drafts.sql` (how the two drafts are stored)

## Questions to answer
1. **The path of the value.** From the form to `stories.model_config`, to the premise draft's model call, and to each research stage on first run and on re-run: list each hop with file and line. Is there any hop where the choice is dropped, so that a story the person asked to run on the subscription makes a call on OpenRouter or Ollama instead (a paid call the owner did not ask for)? Check the guided "one sentence" start and the blank-story form separately.
2. **One resolver.** Does every one of those places call `resolveCreationPreset`, or does any build a config another way? Is there a second list of role names?
3. **Stored drafts.** A premise draft and a research draft saved before this change (no subscription field; `useLocalModelPreset` true or false; research preset `'local'` or `'hosted'`): do they parse, and do they resolve to exactly the config they did before? Is that pinned by a test that compares against the unchanged local and hosted functions? Does any database constraint limit the stored preset value?
4. **Server validation.** Unknown model, unknown effort, subscription with local together, a subscription choice sent without the subscription preset selected: refused where, with what message, before anything is created? Can a crafted form post reach `createStory` or the premise generator with an unvalidated string?
5. **Overrides and media.** Per-role overrides chosen on the same form still win over the subscription base; media roles and the embedder are never set to a subscription string; the created config passes `modelConfigSchema`.
6. **Screen.** The third option, its two controls and help line; lists come from the role exports, no model or effort name typed into the screen files; nothing about Next.js 16 done wrong (`apps/web/AGENTS.md`).
7. **Constraint 1.** No branch on genre, universe or media type.
8. **Tests.** Name the test that fails if: the research re-run dropped the choice; the premise draft were generated with the hosted config; the action accepted an unknown effort; a stored `'local'` draft resolved differently. Name any that would not. Run the changed test files and the full suite.

## Known state of the tree
Another builder is in the middle of a fix round in `roles.ts` (the save-time schema refinement), `api-key.ts` and the preflight badge, writing failing tests first. At 12:48 AM that left 5 failing tests in `api-key.test.ts`, `roles.test.ts`, `roles-story-boundary.test.ts` and `deployment-preflight-badge.test.ts` and one typecheck error in `deployment-preflight-badge.test.ts`. Report what you see in those files; do not judge it. The bridge script is also being edited.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/inngest/functions/run-research-pipeline.test.ts src/app/stories/new/actions.test.ts src/app/stories/new/guided-actions.test.ts src/lib/research/model-preset.test.ts`, the full suite the same way, `npm run typecheck`. Write only the review note.
- **Do not:** edit any project file; run database commands, builds, model or network calls, git commands that change anything.

## Return format
Write `handoffs/2026-11-23-done-claude-route-3b-creation-review.md`: the hop list; ranked findings with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
