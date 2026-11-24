# Handoff: review the experimental Jev option (task 5.1)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 5.1, review 1

## Goal
Decide whether `typesafe/jev-router` can be chosen only where intended (the judge tier and judge-tier roles), is honestly labelled, and changes nothing for anyone who does not choose it.

## Read first
- `handoffs/2026-11-22-builder-model-tiers-5-1-jev-option.md` (eight binding decisions) and `handoffs/2026-11-22-done-model-tiers-5-1-jev-option.md`
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D1, D8 and both Manager amendment sections; `specs/model-tiers/spec.md` (the experimental Jev requirement)
- `apps/web/src/lib/ai/roles.ts` and `roles.test.ts`; `apps/web/src/app/stories/[storyId]/tier-model-picker.tsx`, `role-model-picker.tsx`, `model-settings.tsx`; `apps/web/src/app/stories/new/premise-model-grid.tsx` (must not offer it); `apps/web/src/app/stories/[storyId]/settings-actions.ts` (how a config is validated on save; read only); `apps/web/src/lib/ai/gateway.ts` (usage and budget; read only); `docs/docs/reference/model-roles.md`
- `CLAUDE.md` constraints 1 and 6

These files carry earlier accepted work from today (tiers, pass switches). There is no commit to diff against: identify the 5.1 additions from the done note and by reading.

## Questions to answer
1. **One table.** Is every use of the id, its allowed tiers, its label and its unresolved list read from the one table in `roles.ts`? Any model string or `=== ` comparison against it elsewhere in `apps/web/src` (search)?
2. **Schema.** Accepted for the judge tier and for an explicit override of each judge-tier role; refused for every other tier and every role outside the judge tier, with the issue at the right path. Check case and whitespace variants of the id, the id with a provider suffix or prefix, and whether any other save path (story creation, premise settings, performance profiles, presets, import, universe defaults, an API route) writes a model config without passing through this schema.
3. **Resolution.** With the judge tier set to Jev: do writer, bookkeeper, author and artist roles resolve exactly as before, for the legacy profile and each preset? With a judge-tier role explicitly overridden to another model, does the override still win? Does any fallback or "fast" path pick Jev without the user having chosen it?
4. **No default change.** Is the full resolved map for an empty config and for each preset pinned by a test against literal expected values (not against the function's own output)? Did any default, preset, profile or the embedder change?
5. **Pickers.** The option appears only on judge fields, with the experimental label and the unresolved list from the table; absent from every other row, from presets and from the story-creation grid. If a catalog list is filtered, can the filter hide a legitimately chosen saved value or break the display of a saved Jev selection? Is a saved Jev value on a judge field shown as selected after reload?
6. **Price honesty.** The builder found that a call whose provider response carries no cost is recorded as zero and that the cap checks recorded spend. Confirm or correct that reading with file and line. Does the help text and the docs section say what is true, without promising a cap that the code cannot enforce? (Changing the budget code is out of scope; report, do not fix.)
7. **Tests.** Which test fails if the schema check for tiers is removed, if the check for role overrides is removed, if the picker offered the option on the writer row, if a preset started resolving a judge role to Jev? Name any that would not.
8. **Docs.** Accurate against the code and D8; links root-relative without `/docs`; no brace outside a code span.
9. Task 5.1 was left unticked by the builder because its final suite run was not clean. Would you tick it?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run src/lib/ai/roles.test.ts --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads`, and `npm run typecheck`; from `docs`, `npm run build` if it works in your sandbox. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** another builder is changing `apps/web/src/lib/sentry-scrub.ts` and its test right now (failures or type errors located only there are theirs), and a reviewer runs short temporary mutation edits in `dice.ts`, `stories.ts` and `settings-actions.ts`. Report such failures with their location and move on; rerun once if a failure looks transient.
- **Do not:** edit any source, doc, spec or test; run database commands, the web app build, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-5-1-jev-option-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision, real check output, what was run versus read, and a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
