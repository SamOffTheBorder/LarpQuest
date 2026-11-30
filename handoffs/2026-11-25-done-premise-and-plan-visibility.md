# Done: premise and plan visibility (2026-11-25)

Builder: Claude Sonnet. Needs review by Claude Opus (different author).

## What was done

1. `publicPremise(worldLedger)` (and `premiseBlurb`): pure, Zod-parsed allowlist reader. Each field is parsed on its own and the output is built field by field. It returns `title`, `tldr`, `setting`, `openingSituation`, `toneGuidance` and cast `{name, description}` only. It returns `null` when nothing is displayable. Rejected sections are absent in the ledger, so they are absent in the output.
2. Premise card (`PremiseCard`) at the top of "Canon & plan" on the World tab, above Story direction, for all members. With no premise, members see "No premise has been written for this story yet." and the GM also gets a link to `#author`.
3. Story main page: a small blurb (tldr, else the start of the setting) with a link "Premise and story direction" to `/stories/[storyId]/world#canon-plan`. Nothing else restyled.
4. GM premise editor (`PremiseEditor`) in the Author section, backed by `setPremiseAction` and `setPremiseSections` in `lib/engine/premise-edit.ts`.
   - It checks `requireRole(['owner','gm'])` first, then validates with Zod (trim, max 8,000 characters per section).
   - It merges only the four sections into `world_ledger.premise`; an empty box removes that section. Title, cast, hooks and other ledger keys are untouched.
   - The comment that the narrator reads `world_ledger` is in the file header.
   - No `entity_history` row. No project rule requires one for story config; rule 3 covers entity state changes.
5. `ArcPlanView` empty text is now "The GM hasn't set a direction for this story yet." The page already passes only the stripped live plan to `ArcPlanView`; the draft goes only to the GM-only `ArcPlanEditor`. I did not change the editor logic.

## Files

New:
- `apps/web/src/lib/engine/public-premise.ts` and `public-premise.test.ts`
- `apps/web/src/lib/engine/premise-edit.ts` and `premise-edit.test.ts`
- `apps/web/src/app/stories/[storyId]/world/premise-card.tsx`
- `apps/web/src/app/stories/[storyId]/world/premise-editor.tsx`
- `apps/web/src/app/stories/[storyId]/world/premise-visibility.test.ts`

Edited:
- `world/page.tsx`
- `world/actions.ts` (new `setPremiseAction`)
- `world/action-state.ts` (new `PremiseEditActionState`)
- `world/arc-plan.tsx` (one string)
- `apps/web/src/app/stories/[storyId]/page.tsx`

## Checks (run in PowerShell from apps/web)

```
npx vitest run premise-visibility public-premise premise-edit "world/actions"
 Test Files  4 passed (4)
      Tests  14 passed (14)
npm run typecheck
> tsc --noEmit        (no errors)
```

Tests cover:
- `publicPremise` drops `privateTrigger`, hook gates and unknown keys, and handles a missing or malformed ledger and malformed fields.
- The editor rejects a non-GM and writes nothing, and keeps other ledger keys, title, cast and hooks.
- The rendered premise card HTML and `stripPrivateArcDirection` output contain no GM-private marker text.

Not run: `npm run build` and the full suite (not asked for).

## RLS finding (read from code only; no live database test)

A player can read the private triggers by a direct select.

- `supabase/migrations/20260812000001_stories_and_members.sql:74-75`: `create policy stories_select on stories for select using (is_story_member(id));`. This is row-level only.
- A grep of all migrations found no revoke or column grant on `stories`, so every column is readable. By contrast, `20261124000005_chapter_media_rows.sql:53-88` shows column grants used on other tables.
- `lib/engine/premise.ts:498` (`approvePremise`) writes `world_ledger: toJson({ premise: resolveLedger(document) })`. `resolveLedger` keeps each kept cast member's `privateTrigger` and each hook's `gate`.
- So any member with the anon key and their JWT can run `from('stories').select('world_ledger')` and read every cast `privateTrigger` and hook gate. The app-side stripping in `publicPremise` does not stop this.
- Broader leak, same cause: `stories.turn_config` holds `arc_plan` (gm_private arcs, unfired beats, `revisionNote`) and `arc_plan_draft`. `getArcPlan` and `stripPrivateArcDirection` strip these only in the server read path, so a direct select exposes them too.

Proposed fix (no migration written):
- Short term: strip `privateTrigger` (and hook `gate`) in `resolveLedger` at approve time. Armed beats already hold the triggers via `addPrivateArmedBeat`. Check that the narrator does not depend on the ledger copy.
- Real fix: move GM-private data (arc plan, draft, triggers) out of member-readable `stories` columns into a manager-only table or column, or revoke select on those columns and grant the rest per column, as done for `chapter_images`. This needs the app's reads to use the service role (they mostly do). Existing stories already hold triggers in their ledgers and would need a backfill.

## Skipped or open

- No browser or render check of the pages (no build or dev server per brief).
- I did not add an action-level test beyond the engine test; the action only wraps `setPremiseSections`.
- Premise `title` is optional in the reader; the card falls back to the story title.

## Questions for the owner

1. Should the cast list (names and descriptions) show to all members? It does now, since the brief allowed it. Descriptions are public text, but the owner may want to review them.
2. Approve the RLS fix direction: strip at approve time now, and a separate privacy slice for the `stories` column split?
