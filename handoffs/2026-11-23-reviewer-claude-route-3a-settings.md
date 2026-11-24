# Handoff: review the Claude subscription choices in a story's model settings, and the local deployment page

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 2.4 (settings half) and 2.5, review 1

## Goal
The owner asked to run every model on their Claude subscription and to pick the model and the effort themselves. This job added that to a story's model settings: a subscription group in each text role and tier picker with an effort control, and a one-click "Use my Claude subscription for everything". Decide that what is stored is exactly what was picked, that a player cannot do it, that nothing else in the saved configuration moves, and that the docs page says only what the code does. Read only: you write one review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-3-screens-docs.md` (decisions 1, 2, 4, 5, 6, 6a, 7), `handoffs/2026-11-23-builder-claude-route-3a-settings.md`, and `handoffs/2026-11-23-done-claude-route-3-screens-docs.md` (both rounds)
- `openspec/changes/claude-subscription-route/design.md` (D1, D5, D6, D3a) and the spec requirement "Choosing Claude subscription models and effort"
- `apps/web/src/app/stories/[storyId]/role-model-picker.tsx`, `model-settings.tsx`, `settings-actions.ts`, `settings-actions.test.ts`, `settings/page.tsx` and `git diff` of each; `apps/web/src/lib/ai/roles.ts` (the Claude exports, `mergeModelPreset`, `modelConfigSchema`); `docs/docs/architecture/local-deployment.md` (the new section)
- `apps/web/AGENTS.md` (Next.js 16)

## Questions to answer
1. **Stored value.** For a role and for a tier: model `opus` with effort `high`, model `opus` with "Default", a custom full id, switching from a subscription model back to an OpenRouter or Ollama model, clearing the override. State the exact string stored in each case and where it is composed. Can the effort control leave a stale `@effort` on a non-subscription model, or send an effort without a model?
2. **Showing a stored value.** `claude-code/opus@high`, `claude-code/claude-opus-5-5` (a full id not in the list), and a stored malformed string from before validation existed: what does the picker show for each, and does saving the form unchanged alter any of them?
3. **One-click preset.** Exactly which keys it writes and which it leaves (media roles, embedder, pass switches, tiers, per-role overrides set earlier, the story's OpenRouter key). Recommended mix versus one model and effort. Is it one write, with the engine's own authorization (owner or GM), refused for a player and for a non-member, and does the refusal come from the server and not only the screen?
4. **Server validation.** Every path in `settings-actions.ts` that can store a model string: is a malformed subscription string refused with the parser's message, including through a tier field and through the preset's model and effort inputs (values outside the two lists)? A subscription string for the artist or the embedder?
5. **Preflight beside the preset.** When is the bridge health checked, by which component, on the server only? Does the settings page still render when the bridge is down, when the environment has no bridge variables, and for a story with no subscription role (the builder changed an eager import to a lazy one after a failing test: read that change)?
6. **Literals and constraint 1.** Any model name, effort name or prefix typed into the screen files instead of coming from the exports? Any branch on genre, universe or media type?
7. **Docs page.** Check each statement in the new section against the code location the builder cites (launcher start, token, choosing model and effort, usage limit message, no cost recorded, pictures and memory search still need their own providers, memory search skipped without an OpenRouter key, the account details the Claude program adds to the model's context). Name any sentence that claims more than the code does. Note: the launcher's token line is being fixed in a separate job (it currently fails to set a token): say whether the docs sentence about the token will still be true after a fix that makes the bridge refuse to start without one.
8. **Tests.** Name the test that fails if: the effort were dropped from the stored string; the preset overwrote the illustrator; a player could apply the preset; `claude-code/sonnet@turbo` were stored. Name any that would not. Run the changed test file and the full suite.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads "src/app/stories/[storyId]/settings-actions.test.ts"`, the full suite the same way, `npm run typecheck`. Write only the review note.
- **Do not:** edit any project file; run database commands, builds, the docs build, model or network calls, git commands that change anything. Other builders are editing `roles.ts`, `api-key.ts`, the preflight badge, the bridge script and creation tests right now: a failure in those files is reported, not judged.

## Return format
Write `handoffs/2026-11-23-done-claude-route-3a-settings-review.md`: ranked findings with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
