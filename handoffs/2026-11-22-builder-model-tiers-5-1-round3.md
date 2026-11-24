# Handoff: experimental Jev option, round 3: scope answers to round 2

**From:** Manager  **To:** Builder (Codex, the author of rounds 1 and 2)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 5.1, round 3

## Goal
Round 2 stopped correctly on three things outside its scope. All three are now in scope, with the decisions below. Everything round 2 built stays.

## Manager decisions (binding)
1. **Bake-off test (`apps/web/scripts/model-bakeoff.test.ts:144`).** The fixture used the experimental id as a writer candidate, which the design never allowed (D7 and D8: Jev is a judge candidate only and is not routed to prose or extraction). Change the fixture's second writer to an ordinary placeholder id so the test asserts what it asserted before (two writer chapters).
2. **Bake-off script behaviour for a misplaced experimental candidate.** Read `apps/web/scripts/model-bakeoff.ts` and say what happens today when a candidate's model is refused by the resolver for its role: if the whole run aborts or the candidate silently disappears, change it so that the candidate is recorded as refused with the safe reason (in the report or manifest, the same way other per-candidate failures are recorded), no provider request is made for it, and the other candidates still run. Add a test: one experimental id listed for a writer role next to one ordinary writer: the ordinary one runs, the experimental one is reported refused, nothing is spent on it. An experimental id listed for a judge role is still run like any judge candidate (subject to the existing unknown-price rule, which you do not change). Touch only what this needs in that script.
3. **Free model guide (`apps/web/src/components/free-model-role-guide.tsx`).** Catalog entries that are experimental are left out of its recommendations through the same shared helper the pickers use. Test by static rendering: a catalog with the experimental id and one ordinary id shows only the ordinary one.
4. **Previews must not throw.** `resolveModel` keeps refusing with the typed error (it is what the gateway calls). Add one exported non-throwing companion in `roles.ts` for display purposes that returns the same resolution plus, when the choice is refused, a flag and the safe message instead of throwing. The settings screen's preview (`resolveInheritedModel` and the tier picker's preview call) uses the companion and shows the message inline next to the field; saving is still refused by the schema. Search for every non-gateway caller of `resolveModel` and `resolveInheritedModel` (components, pages, server actions that only display) and decide for each: a display path uses the companion, a path that leads to a provider request keeps the throwing one. List them in the done note. Test by static rendering that a forbidden typed value on a writer field renders the message and does not throw, and that the gateway path still throws.
5. After the rename you mention, the component test must be part of the full run you report.
6. Still out of scope: budget and usage code, defaults and presets, `settings-actions.ts`, `stories.ts`, anything under `lib/engine/`, dice and creator files, migrations.

## Scope
- **Do:** `apps/web/scripts/model-bakeoff.test.ts`, `apps/web/scripts/model-bakeoff.ts` (decision 2 only), `apps/web/src/components/free-model-role-guide.tsx` and a test, `roles.ts` and its test, the settings model components that preview a resolution (`model-settings.tsx`, `tier-model-picker.tsx`, `role-model-picker.tsx`) and tests; the done note.
- **Do not touch:** as in round 2, plus the dice files and `turn-panel.tsx`, `page.tsx` under `app/stories/[storyId]` (two other builders are working there; a failure located only in their files is theirs: rerun once, then report).
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`; from the repository root, `npx --no-install openspec validate model-tiers-and-pass-consolidation`; from `docs`, `npm run build` only if you changed a doc. No database commands, no registry access, no web app build, no dev server, no paid or network call, no git branch or commit steps.

## Acceptance checks
- [ ] The bake-off test passes again with its original meaning; the new refused-candidate test passes and fails if the refusal handling is removed (show once).
- [ ] Guide and preview tests as described.
- [ ] Full suite green (paste totals; if a failure remains in another job's files, name the file and rerun once), typecheck clean, spec valid.

## Return format
Append a "Round 3" section to `handoffs/2026-11-22-done-model-tiers-5-1-jev-option.md`, including the caller table of decision 4.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Manager answer to the block (2026-11-22, 7:54 PM)
Your caller table is accepted as the decision for each caller. The scope is widened by exactly this much:
- `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx` (line 83 area) and `apps/web/src/app/stories/[storyId]/world/page.tsx` (line 62 area): switch the display call to the non-throwing companion and show the safe refusal message where the effective model is shown. Only those lines and what they need.
- `apps/web/src/lib/ai/deployment-preflight.ts` and its test: use the companion; a refused role appears in the report through the report's existing structure (the same kind of entry it already uses for a problem with a role's model), so that the story page needs no change. Do not edit `apps/web/src/app/stories/[storyId]/page.tsx`: another builder is working in it. If the report cannot carry the refusal without a change in that page, make the preflight change, leave the page alone, and write the exact lines the page would need in the done note; the Manager will pass them on.
- `premise-model-grid.tsx`, `model-settings.tsx`, `tier-model-picker.tsx`: as you propose.
- `lib/engine/gatekeeper.ts`, `gateway.ts`, `media-gateway.ts`: unchanged, they keep the throwing resolver.
Then carry out decisions 1 to 5 of this handoff. General rule for the rest of this job: for a display-only caller you find later, use the companion and list it; stop only if a change would alter what a provider request does.

## Gate
None.
