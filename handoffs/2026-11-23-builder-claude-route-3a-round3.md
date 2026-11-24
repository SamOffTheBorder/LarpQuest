# Handoff: Claude subscription choices in model settings, round 3 (review findings)

**From:** Manager  **To:** Builder (the same Codex session that built the settings screen)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 2.4 (settings half) and 2.5, round 3

## Goal
The independent review returned CHANGES NEEDED: two findings to fix, one test gap, one docs sentence. Fix them as decided below, each with a test that fails first.

## Read first
- `handoffs/2026-11-23-done-claude-route-3a-settings-review.md` (findings 1 to 3 and the answer to question 7)
- `apps/web/src/app/stories/[storyId]/settings-actions.ts` (lines 40 to 50 and 200 to 220), `settings-actions.test.ts`, `role-model-picker.tsx`, `docs/docs/architecture/local-deployment.md` lines 69 to 75

## Manager decisions (binding)
1. **Finding 1: the one-click preset keeps the picture tier.** `tiers.artist` is preserved exactly as stored (not turned into an explicit illustrator). Every other tier is still removed, because the preset sets every text role explicitly. Tests: for both forms of the preset, a config with `{ tiers: { artist: 'custom/image' } }` and no explicit illustrator resolves the illustrator to `custom/image` before and after.
2. **Finding 2: preset inputs are validated before any branch.** The model must be empty (recommended mix) or one of `CLAUDE_CODE_MODELS`; the effort must be empty or one of `CLAUDE_CODE_EFFORTS`; an effort sent with an empty model is refused (the screen disables that control, so only a crafted request sends it); a field that is not a string is refused. Refusals return the existing message "Choose a Claude subscription model and effort." and write nothing. Tests for `{ model: '', effort: 'turbo' }`, `{ effort: 'high' }` with no model, an unlisted model, and a non-string value.
3. **Finding 3: the composition is a tested pure function.** Move the picker's value composition (mode, model, effort, custom text in; stored string out) and the reverse (stored string in; mode, model, effort, custom text out) into a small pure helper file beside the picker, used by the picker, with table tests: listed model with each effort and with Default; a tier field; custom full id with and without effort; switching to an OpenRouter and to an Ollama option leaves no `@effort`; clearing gives the empty string; a malformed stored string comes back as custom text unchanged.
4. **Docs:** the sentence about memory search being skipped without an OpenRouter key says it applies when the story's memory search model is an OpenRouter model, which is every memory search model today.

## Scope
- **Do:** `settings-actions.ts`, `settings-actions.test.ts`, `role-model-picker.tsx`, the new helper file and its test, `local-deployment.md` (that one sentence); a `## Round 3` section appended to `handoffs/2026-11-23-done-claude-route-3-screens-docs.md`.
- **Do not touch:** `roles.ts`, `api-key.ts`, `deployment-preflight-badge.tsx` and its test, `gateway.ts`, `turns.ts`, `apps/web/scripts/`, story creation and research files, launchers, migrations, `package.json`, any `.env*` file. Other builders are editing several of these now. Do not tick tasks.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`; from `docs`: `npm run build` with `NO_UPDATE_NOTIFIER=1`. Failures in files other agents are editing (`api-key.test.ts`, `roles.test.ts`, `claude-bridge.test.ts`, the preflight badge test) are reported, not fixed.

## Acceptance checks
- [ ] A test per decision 1 to 3, each shown failing before its fix where there is a before (paste the failing line).
- [ ] Changed test files pass; suite totals, typecheck and docs build results pasted as they are.

## Return format
The `## Round 3` section: per finding, root cause in one line, file and line changed, test names, real check output, anything not done as decided.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
