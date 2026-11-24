# Handoff: review dice Phase B part 3b-1 (dice settings on the story settings page)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 3.4, review 1

## Goal
Decide whether the dice settings form is correct and safe: only an owner or GM can change settings, the form cannot save something the registry would refuse, a pinned story's model cannot be changed, and the additive engine exports changed no behaviour.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-b3b-settings-page.md` (seven decisions and the Manager answer near its end, which narrows decisions 1, 3 and 6) and `handoffs/2026-11-22-done-dice-phase-b3b-settings-page.md`
- `openspec/changes/dice-roll-system/design.md` D1 and the Manager amendments; `specs/dice-resolution/spec.md` requirements "Configured resolution dispatch" and "Visible audited overrides and visibility settings"
- New and changed code under `apps/web/src`: `app/stories/[storyId]/dice-settings.tsx`, `dice-settings-data.ts`, `dice-settings.test.ts`, `dice-settings-page.test.ts`; the dice lines in `app/stories/[storyId]/settings/page.tsx`; in `lib/engine/resolution-models.ts` the new `NO_RESOLUTION_MODEL` and `RESOLUTION_CONFIG_SCHEMAS`; in `lib/engine/stories.ts` the new `DICE_HIDDEN_AUDIENCES` and `diceHiddenAudienceSchema` and the validation that now reuses it; the added test in `stories.test.ts`
- The accepted pieces it builds on (read only): `getStoryDiceSettings`, `setStoryResolution`, `setStoryDiceHiddenAudience` in `stories.ts`; `updateStoryResolutionAction`, `updateStoryDiceAudienceAction` in `app/stories/[storyId]/settings-actions.ts`
- `CLAUDE.md` constraints 1 and 7; `apps/web/AGENTS.md` (Next.js 16)

## Questions to answer
1. **Engine exports are additive.** `NO_RESOLUTION_MODEL`, `RESOLUTION_CONFIG_SCHEMAS`, `DICE_HIDDEN_AUDIENCES`, `diceHiddenAudienceSchema`: does each expose a value that already existed, with no change to what the registry or the settings functions accept or return? The audience validation in `stories.ts` "reuses the identical enum schema": is it exactly as strict as before (same values, same error path)? Does exporting the config schemas to a page that sends derived descriptions to the browser expose anything that should stay on the server?
2. **Who can do what.** The page is owner and GM only: is the gate the existing one, before any data is loaded? The form's actions are the two existing ones: does the form send any field they do not expect, and can a field in the form change who the actor is or which story is written? Pinned story: model and configuration shown read-only; if the form is forged to submit a model for a pinned story, what refuses it (the database function, per the accepted services) and what does the user see?
3. **Off.** Exactly one off choice, submitting an empty model and an empty configuration; a stored no-resolution model and an unset one both display off; the registry's no-resolution entry is not offered twice. Is it identified without a literal in the component?
4. **Configuration editing.** The choices and the described shape come from the registry at render time; the prefill for a newly chosen model is the registry's default; "required objects without defaults begin empty": can a user end up saving an invalid config (no: the action validates; confirm), and is the error shown next to the field with the user's text kept? The JSON schema guidance is generated from Zod: does it misdescribe any constraint in a way that would mislead a GM (the builder says refinements are not represented)? A change refused because a turn is in progress: shown as a normal message?
5. **Audience.** Two choices from the engine's list; the note that it applies to future rolls only; owner and GM only.
6. **After saving.** The form shows the effective settings from a fresh server read (route refresh plus a remount keyed on the server render): is there a path where the form keeps showing the submitted values although the save was partly lost (review finding F2 of the services review: the audience is saved by read, merge and write)? Is the remount key derived from the loaded settings so that a changed stored value always replaces the input?
7. **No model-specific literal (constraint 1)** in `dice-settings.tsx` and `dice-settings-data.ts`: run your own search for model slugs, check keys, stat names, tiers, grades and audience values.
8. **Server and client boundary.** `dice-settings-data.ts` and the page: no server-only module imported by a client component; nothing secret in props.
9. **Tests.** Which test fails if: the off choice submitted the registry's no-resolution slug instead of an empty model; a player could load the page; the pinned model were editable; the prefill ignored the registry default; the audience list in the form diverged from the schema? Name any that would not.
10. Is task 3.4 accurately ticked?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run "src/app/stories/[storyId]/dice-settings.test.ts" "src/app/stories/[storyId]/dice-settings-page.test.ts" src/lib/engine/stories.test.ts src/lib/engine/resolution-models.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** the full suite currently has one failing test, `src/lib/engine/export.test.ts:171`, caused by a text helper being rewritten in the dice turn panel fix round; it is being fixed in the exports job. That fix round is also editing `dice-actions.ts`, `dice-controls.tsx`, `dice-panel-data.ts`, `dice-request-id.ts`, `components/dice-roll-*` and `dice.ts`. Report failures located only there with their location and move on.
- **Do not:** edit any source, spec, migration or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b3b-settings-page-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; what still needs a browser; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
