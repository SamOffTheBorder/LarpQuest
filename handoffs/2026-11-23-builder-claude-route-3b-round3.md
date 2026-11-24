# Handoff: Claude subscription route, story creation, round 3 (review findings)

**From:** Manager  **To:** Builder (the same Codex session as rounds 1 and 2)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half), round 3

## Goal
The independent review returned CHANGES NEEDED with two findings. Fix both as decided below, each with a test that fails first.

## Read first
- `handoffs/2026-11-23-done-claude-route-3b-creation-review.md` (findings 1 and 2, the guided hop list)
- `apps/web/src/app/stories/new/guided-actions.ts`, `page.tsx`, `intent-form.tsx`, `premise-model-grid.tsx`; `apps/web/src/app/universes/[draftId]/review/publish-button.tsx` and the action it calls; `apps/web/src/lib/research/drafts.ts`; `apps/web/src/lib/engine/premise-drafts.ts` (lines 200 to 250), `premise-schema.ts`; `apps/web/src/app/stories/new/[draftId]/actions.ts` and `review-controls.tsx`
- `apps/web/AGENTS.md` (Next.js 16: `searchParams` is async)

## Manager decisions (binding)
1. **Finding 1: the model choice made for a guided start follows the person to the story form.** After a research draft is published, the continuation link to story creation carries that research draft's id as a query value. The story creation page reads it on the server, loads the draft only if the signed-in user owns it (use the existing draft read function and its access rule; an id that is missing, malformed, not theirs or not found is ignored silently and the page renders as today), and starts the model section from the draft's stored preset and subscription choice: `'claude'` with its model and effort, `'local'`, or `'hosted'`. The section is then submitted with those values even if "More options" is never opened (today a closed section submits nothing, which silently means the hosted default: make the initial values travel as hidden fields while the section is closed). The person can still change them. With no query value the page behaves exactly as today, including today's closed-section default.
2. **Finding 2: switching a failed premise draft to another base preset clears the subscription choice.** In `switchDraftToLocalModelPreset` and in the free-OpenRouter switch beside it. Test the real retry action from a draft stored with the subscription preset (recommended mix and one model): it saves and retries on the local preset; same for the free-OpenRouter switch.
3. **Not a defect, recorded:** subscription model and effort fields sent without the subscription preset selected are discarded, not refused. That stays.
4. No model or effort name typed into screen files; lists and formatting come from the role exports. No new dependency, no migration.

## Scope
- **Do:** the files in "Read first" and their tests; a `## Round 3` section appended to `handoffs/2026-11-23-done-claude-route-3b-creation.md`.
- **Do not touch:** `roles.ts`, `gateway.ts`, `api-key.ts`, `turns.ts`, `apps/web/src/app/stories/[storyId]/`, `apps/web/scripts/`, docs, launchers, migrations, `package.json`, any `.env*` file. Do not tick tasks.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`. No network, model, database, build, dev server or git steps.

## Acceptance checks
- [ ] A test chain for finding 1: a research draft stored with the subscription preset and `opus@high`, the continuation link carries its id, the story form's initial values come from it, and submitting the form without opening "More options" reaches the premise action with the subscription preset and that choice. Plus: another user's draft id and a malformed id are ignored. Shown failing before the fix where there is a before (paste the line).
- [ ] The two recovery tests of decision 2, shown failing before the fix (paste the line).
- [ ] With no query value, the existing creation tests pass unchanged.
- [ ] Suite and typecheck totals pasted as they are.

## Return format
The `## Round 3` section: per finding, root cause in one line, file and line changed, test names, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the other, and write the question in the done note.

## Gate
None.
