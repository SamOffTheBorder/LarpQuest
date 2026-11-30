# Handoff: show the story premise and plan on the site

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Goal

The owner wants every member of a story to see on the site where the story is heading and a short premise. Plan visibility already exists: "Story direction" (`ArcPlanView`) on the World tab, with GM-private arcs hidden. The premise is saved at story creation in `stories.world_ledger.premise` but is shown nowhere. Imported stories (the HxH story) have no premise at all.

## Read first

- `CLAUDE.md` (project rules 1-8, Next.js 16 notes) and `apps/web/AGENTS.md`.
- `apps/web/src/lib/engine/premise-schema.ts` (section keys, `effectiveContent`, `privateTriggerSchema`).
- `apps/web/src/lib/engine/premise.ts:447-605` (`resolveLedger`, `approvePremise`, `seedStarterArcPlan`).
- `apps/web/src/app/stories/[storyId]/world/page.tsx` and `world/arc-plan.tsx` (`ArcPlanView`, visibility handling).
- `apps/web/src/app/stories/[storyId]/page.tsx` (story main page) and `apps/web/src/lib/engine/stories.ts` (`worldLedger`).

## In scope

1. **Player-safe premise reader.** A pure function in `lib/engine` (for example `publicPremise(worldLedger)`) that returns only `title`, `tldr`, `setting`, `openingSituation` and `toneGuidance` as strings, plus cast names and their public descriptions. It must never return a cast member's `privateTrigger` or any field not on that allowlist. Parse through Zod, and return `null` when there is no premise. Build it as an allowlist: never copy the object and delete fields.
2. **Premise card on the World tab**, at the top of "Canon & plan", above "Story direction", visible to all members. When there is no premise, members see a short line saying so, and the GM sees a link to the editor below.
3. **Short premise on the story main page**: the tldr (or the first part of setting), with a link to `/stories/[storyId]/world#canon-plan` labelled for the premise and story direction. Keep it small and don't restyle the page.
4. **GM premise editor** in the World tab's Author section, for stories with or without a premise. It edits tldr, setting, opening situation and tone. It is a server action that checks GM or owner (same check as the page), validates with Zod, and merges into `world_ledger.premise` without touching other ledger keys or the cast. Note in a code comment that the narrator reads `world_ledger`, so these edits also steer narration. Writing an `entity_history` row is not needed: this is story config, not entity state. If a project rule says otherwise, follow the rule and say so in the done note.
5. **Story direction empty state**: when the arc plan is empty, `ArcPlanView` tells members the GM hasn't set a direction yet. It must not render the unsaved draft to players.
6. **Tests (vitest, colocated):**
   - `publicPremise` drops `privateTrigger`, drops unknown keys, handles a missing or malformed ledger, and respects rejected sections (they are absent);
   - the editor action rejects non-GM users and keeps other ledger keys;
   - a render or data test that no GM-private arc or trigger text reaches the member-visible output.

## Investigate and report (no fix unless trivial and in this scope)

`world_ledger.premise.cast` may hold `privateTrigger` text, and stories rows are readable by every member under RLS. Check whether a player can therefore read private triggers through a direct Supabase select. Report what you find with file and line references, and propose a fix (for example stripping triggers from the ledger at approve time, since armed beats already hold them). Do not write a migration.

## Out of scope

- No migration, no build, no database writes or resets, no git (including stash), no real model calls.
- Don't touch the arc plan editor's logic, armed beats, extraction, images or dice.
- No genre or universe conditionals (rule 1).
- Never open `HunterXHunterLarp/` or any campaign folder, and never quote GM-private text.

## Acceptance checks

- `npm test` for the touched test files, plus `npm run typecheck`, both from `apps/web`. Run vitest in PowerShell, because Bash vitest has an env error. Paste the real output.
- No new npm dependencies.

## Return

A done note at `handoffs/2026-11-25-done-premise-and-plan-visibility.md` with:
- what was done;
- the files changed;
- checks with their real output;
- the RLS finding;
- anything skipped;
- questions for the owner.

If you're blocked, write the blocker in the done note and stop.
