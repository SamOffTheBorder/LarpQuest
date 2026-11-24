# Done: UI redesign step 4 (Cast, World, Rules, Settings) — tasks 4.1 to 4.4

Builder: Claude Sonnet. Review gate: a different model reviews this.

## What was done
- 4.1 Cast: `entities/page.tsx` now renders a "New" button (Dialog) and a client `EntityBrowser` with name search, type filter and All/Mine toggle. Type options come from `universeVersion.entitySchema.entity_types` (labels from the schema); with no pinned universe they are the distinct types present in the data. No hardcoded types. Filtering logic is a pure function in `entities/entity-filter.ts` with tests.
- `entity-creation-picker.tsx`: same forms and `entityCreationOptions` export, now inside a Dialog opened by "New".
- 4.2 World: two headed sections with anchor links ("Canon & plan"; "Author" for GMs only). No tabs (not needed).
- 4.3 Rules: anchor table of contents; Hard rules, Progression and Canon exceptions are `<details open>` sections.
- 4.4 Settings: TOC and `<details open>` groups Play (title, dice, chapter format, talkativeness, play rules), Models (ModelSettings untouched), Voice (VoiceLabRenderSettings, as it exists), Danger zone (owner only, same card and buttons).
- `tasks.md` 4.1 to 4.4 ticked.

## Files
New: `entities/entity-browser.tsx`, `entities/entity-filter.ts`, `entities/entity-filter.test.ts`. Edited: `entities/page.tsx`, `entities/entity-creation-picker.tsx`, `world/page.tsx`, `rules/page.tsx`, `settings/page.tsx`, `openspec/changes/ui-redesign/tasks.md`. All under `apps/web/src/app/stories/[storyId]/`. No server action, package.json or other protected file touched.

## Before / after
| Page | Before | After | Same roles |
|---|---|---|---|
| Cast | Inline type select + form; grouped cards with AssignControl | "New" Dialog with same select and forms; search, type filter, Mine/All; same grouped cards and AssignControl | yes (picker visible to all members as before; actions enforce) |
| World | GM: fact form, schema editor, armed beats, arc editor, advisor. Player: ArcPlanView, advisor | Read section for all: ArcPlanView + advisor. Author section GM only: same four components | yes; GMs additionally see the read-only ArcPlanView (same data they edit) |
| Rules | Three flat sections | TOC + same three sections, collapsible, open by default | yes (everyone, unchanged data) |
| Settings | Single column | TOC + Play/Models/Voice/Danger zone groups, all open | yes (gm/owner only via requireRole; danger zone owner only) |

## GM-only confirmation
Unchanged gating code, confirmed by reading: World Author section sits inside `{isGM && ...}` and the TOC link to it too; Settings still calls `requireRole(['owner','gm'])` first and the danger zone is still `{owner && ...}` with its TOC link; Rules still passes GM-private rules only through `buildRulesReference(..., canSeePrivate)`, untouched. No browser walkthrough was done.

## Checks
- `npm run typecheck`: exit clean, no output after tsc.
- `npx vitest run`: Test Files 194 passed (194), Tests 2502 passed (2502). No failures outside my files.

## Not done / notes for the reviewer
- Not visually checked in a browser; `npm run build` not run (forbidden).
- Cast "Mine" means `controlledBy === current user`.
- The "New" Dialog may stay open after a successful create, depending on what the entity form actions do (redirect vs revalidate); I did not change the forms or actions. Owner to confirm in use.
- Dialog default width is `max-w-sm`; I overrode it to `sm:max-w-2xl` with scroll for the schema form.
- Design D6 wording puts Voice "render mode, casting model" in Settings; only what exists today is shown, as the handoff says.
- The Settings Danger zone card keeps its own title under the collapsible summary (duplicate heading); left as-is to keep the card unchanged.
