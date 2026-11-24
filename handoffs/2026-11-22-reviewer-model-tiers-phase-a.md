# Handoff: review model tiers Phase A (tier settings)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` Phase A review 1

## Goal
Decide whether the tier settings work is safe to keep: an existing story that never touches the new controls must resolve and call exactly the same models as before, the new precedence must be correct everywhere a model is resolved, and only an owner or GM can change it.

## Read first
- `handoffs/2026-11-22-builder-model-tiers-phase-a.md` (the brief) and `handoffs/2026-11-22-done-model-tiers-phase-a.md` (three rounds; Manager decisions are recorded in Rounds 2 and 3)
- `openspec/changes/model-tiers-and-pass-consolidation/` (Phase A requirements and tasks 1.1 to 1.5; the rest of the change is being revised by another job and is out of scope)
- Changed files: `apps/web/src/lib/ai/roles.ts`, `roles.test.ts`, `performance-profiles.ts`; `apps/web/src/lib/engine/stories.ts`, `stories.test.ts`, `premise.ts`, `premise.test.ts`, `premise-schema.ts`, `premise-schema.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `settings-actions.test.ts`, `model-settings.tsx`, `role-model-picker.tsx`, `tier-model-picker.tsx` (new); `apps/web/src/app/stories/new/premise-model-grid.tsx`; `docs/docs/reference/model-roles.md`, `docs/docs/architecture/turn-loop.md`
- Every caller of the role resolver (grep for the resolver's exported names in `apps/web/src`), and `CLAUDE.md` constraints 1, 6 and 7

## Manager decisions already made (do not re-open; do report if the code does not match them)
- Precedence: explicit role value, then tier value, then the version or preset default.
- Tiers: writer (narrator); judge (moderator, gatekeeper, validator, beat_checker); bookkeeper (extractor, summarizer); author (premise, character_designer, world_builder, arc_planner, researcher); artist (illustrator). The embedder is fixed. No pass switches in this phase.
- Modality checks reject only what can be verified offline; unknown, custom and local model ids are accepted and labeled unverified.
- Guided research does not carry tier choices yet (keeps `modelPreset`).
- The active-turn check before a profile or tier save is a read followed by a write; the race is accepted for Phase A and is fixed with the turn-loop phases.
- No DOM test environment exists and none was added; the browser keyboard exercise is a later Manager and owner step.

## Questions to answer
1. **No change for untouched stories.** For a `model_config` that is null, empty, a legacy per-role map, a legacy preset name, and each of the hosted, fast, local and all-free presets: does every role resolve to the same model id, fallback and options as on `HEAD`? Compare the code against `git show HEAD:apps/web/src/lib/ai/roles.ts` (and the `HEAD` versions of `stories.ts`, `premise.ts`, `performance-profiles.ts`); do not rely on the new tests alone. Name any role whose result changed.
2. **Precedence everywhere.** Is role over tier over default applied by one function that every call site uses, or is it re-implemented in settings, premise creation, blank creation or the UI in a way that can disagree? The done note says preset role maps used to shadow tiers and the merge now omits preset entries covered by a selected tier: is that correct for a partial tier selection, for a tier later cleared, and for a role explicitly set to the same value as the preset?
3. **Schema.** Are the new config keys parsed through a strict Zod schema, and do unknown keys and wrong types fail closed without dropping existing keys on save? Can a save from the settings form delete hidden or legacy keys it does not show? Zod 4 note in `CLAUDE.md`: a partial map must be a strict object with optional values.
4. **Authorization.** Can a player or spectator change tier, role, profile or clear settings through the server actions, by calling the action directly with another story's id, or by sending extra fields? Do the tests cover the direct call?
5. **Modality.** Can a text model be saved for the artist tier or an image model for a text tier when the id is in the known catalog? What happens at call time for an unverified id of the wrong kind: typed error and a `usage_log` row, or a crash?
6. **Constraint 1 and 6.** Any conditional on genre, universe or media type; any hardcoded model string at a call site outside the tier and default tables?
7. **UI logic.** `resolveInheritedModel`: does it give the same answer as the server resolver for every case (reuse or reimplementation)? Does the override count match what the server would store? Is the scoped clear action limited to the roles it names?
8. **Tests.** Which new tests would still pass if the precedence were reversed, or if the legacy defaults were changed? Name them. Is the guided-action regression test meaningful given that it simulates the published universe?
9. **Docs.** MDX hazards (braces outside code spans) and accuracy of `model-roles.md` and the `turn-loop.md` correction against the code.

## Scope
- **Do:** read; run `npm test -- --configLoader native --pool threads` and `npm run typecheck` from `apps/web`. Write only your done note and logs under `handoffs/`.
- **Do not touch:** any source, spec or config file. No build, no `supabase` commands, no model calls, no network. The tree is uncommitted and holds other jobs' work in progress (bake-off script and prompt extractions in engine modules, dice files, deployment files, GM-only visibility, `experiments/world-map/`): out of scope unless it breaks the questions above.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-phase-a-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, the real output of your checks, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat the verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
