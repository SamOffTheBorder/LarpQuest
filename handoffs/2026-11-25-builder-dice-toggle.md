# Builder handoff: dice on/off switch, off by default (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-dice-toggle.md

## Why

Owner, 2026-11-25: "make the dice section a togglable option thats off for now". Dice should be switchable per story and off everywhere until the owner turns it on.

## Read first

- `apps/web/src/app/stories/[storyId]/dice-settings.tsx`, `dice-settings-data.ts`, `dice-actions.ts`, `dice-controls.tsx`, `dice-panel-data.ts`, `chapter-dice-data.ts`, `turn-panel.tsx`, `settings/page.tsx`, `settings-actions.ts` (+test), `page.tsx`, `chapter-card.tsx`, `chapters/page.tsx`
- `apps/web/src/lib/engine/dice.ts`, `dice-binding.ts`, `context.ts`, `gatekeeper.ts`, `resolution-models.ts`, `stories.ts`
- `apps/web/src/components/dice-roll-log.tsx`, `dice-roll-view.ts`
- How the illustration switch is stored and shown (`turn_config.media.illustration`, `illustration-switch.tsx`): follow the same pattern.

## Scope

1. A per-story flag `stories.turn_config.dice.enabled` (no migration; Zod-validated). Missing or invalid means **off**, so every existing story is off now.
2. A "Dice" switch in story settings, owner/GM only, next to the illustration switch. The existing dice resolution settings card shows only when dice is on. Turning dice off deletes nothing: the resolution model, config and past rolls stay stored.
3. When off: no dice controls in the turn panel, no dice panel on the story page, no dice roll log on chapter cards or the chapters page, and the dice server actions refuse with a clear "Dice is turned off for this story" message (server-side check, not only hidden UI). The engine must not add dice checks, bindings or roll context to prompts, gatekeeping or turn plans for that story. Past rolls already shown in published chapters' prose are untouched.
4. When on: behaviour exactly as today.
5. Project rule 1: this is a feature flag read from story config, not a genre/universe/media branch. Keep the check in one helper (for example `isDiceEnabled(turnConfig)`) and call it at the entry points rather than scattering conditionals inside the dice engine.
6. Tests: default off for missing/invalid config, settings validation and owner/GM-only save, actions refuse when off, context/gatekeeper add no dice material when off and the same as before when on, UI hides dice when off.

## Out of scope

Migrations (including the unapplied `20261123000024_dice_turn_plans.sql`), image files (`chapter-images*`, `image-prompts*`, `chapter-illustration*`), the agy bridge, reference-image files, entity pages.

## Rules

Project rules 1-8. No `.env*` reads, no build, database or supabase commands, no real model calls, no new dependency, no git, never open campaign folders. Another Builder may be editing the agy bridge and the import script.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. List every place that now checks the flag.

## If blocked

Write the done note saying what blocked you, then stop.
