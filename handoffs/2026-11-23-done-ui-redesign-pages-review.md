# Review: UI redesign step 4 (Cast, World, Rules, Settings), tasks 4.1 to 4.4

Reviewer: Claude Opus, read-only, a different model from the builder (Claude Sonnet). Builder done note: `handoffs/2026-11-23-done-ui-redesign-pages.md`.

## Verdict

**APPROVE**, with the follow-ups below. The step causes no privacy regression. Every role gate is still enforced on the server. The type filter is driven by schema or data. The server actions and the create forms are unchanged. Both checks pass. None of the findings blocks this step. Finding 1 is a real leak, but it already exists unchanged at HEAD and this step did not cause it, so it should go to its own change.

All paths below are under `apps/web/src/app/stories/[storyId]/` unless stated otherwise.

## Ranked findings

1. **Pre-existing leak, not a regression: players receive armed and pending beats on shared arcs.** Owner-decision on routing, then fix-now as a separate change.
   - `world/page.tsx:61` passes `arcPlan` to `ArcPlanView`. `ArcPlanView` is a `'use client'` component (`world/arc-plan.tsx:493`), so the whole plan is serialized into the RSC payload.
   - For a non-privileged user, `getArcPlan` (`src/lib/engine/world-authoring.ts:237`) returns `stripPrivateArcs(plan)`. That function (`world-authoring.ts:431-433`) only drops arcs marked `gm_private`. It keeps unfired armed and pending beats on shared arcs.
   - `stripPrivateArcDirection` (`world-authoring.ts:440`) filters beats down to fired ones, but nothing calls it.
   - HEAD rendered the same component with the same data for players, so step 4 did not introduce this.
   - Fix: return `stripPrivateArcDirection(...)` for the player view, or strip beats before the data reaches `ArcPlanView`.

2. **Dialog caveat confirmed: after a create, the dialog stays open and shows no success signal.** Medium. Fix-now if done on the client; owner-decision if the actions should return a success status instead.
   - In `entities/actions.ts`, both `createSchemaEntityAction` (returning around line 151) and `createEntityAction` (returning around line 215) return `initialIdle` after `revalidatePath`. Neither redirects.
   - The Dialog in `entities/entity-creation-picker.tsx:33-69` therefore stays open with the form still filled. A second click on submit creates a duplicate entity.
   - Before this step the form was inline, so the new card appeared right next to it and the success was visible.
   - Client-side fix: control the Dialog's `open` state and close it when the form goes from pending back to idle with no error.

3. **The Rules and Settings collapsibles lost their h2 headings, and a TOC link does not open a collapsed section.** Low, fix-now.
   - In `rules/page.tsx:105, 147, 264` and `settings/page.tsx:45, 59, 71, 78`, a `<summary>` replaced the former `<h2>`. The h3 rule titles in Rules now sit directly under the h1, which breaks the heading outline for screen readers.
   - The TOC anchors point at the `<details>` element. Once a user collapses a section, its TOC link scrolls to it but does not open it.
   - Fix: put an `<h2>` inside each `<summary>`, for example `<summary><h2 className="inline ...">`. Optionally, add a small client `hashchange` handler that sets `open` on the target.
   - Keyboard use is fine otherwise: native `<details>`/`<summary>`, `<select>` and buttons all work.

4. **Danger zone title appears twice: in the summary at `settings/page.tsx:78` and in the CardTitle at line 81.** Cosmetic, owner-decision. Drop the CardTitle, or keep it as the builder chose.

5. **GMs also see the read-only `ArcPlanView` in "Canon & plan" (`world/page.tsx:61`).** No change needed. It is the same data GMs already edit under "Author", and it is harmless.

6. **Pre-existing type conditionals outside this builder's files.** Owner-decision, out of scope here.
   - `src/lib/entity-groups.ts` hardcodes `TYPE_ORDER = { character: 0, faction: 1, location: 2 }` and checks `type === 'character'` when sorting. EntityBrowser imports this helper.
   - `entities/entity-fields/new-schema-entity-form.tsx:41` checks `=== 'character'`. This file is unchanged since commit ee06fb7.
   - Both conflict with the "no conditionals on type" rule, and both predate this job. The builder's own new code adds no type conditionals.

7. **Pre-existing: `DiceSettings key={crypto.randomUUID()}` at `settings/page.tsx:48`** forces a remount on every server render. Note only. The builder only moved this line.

8. **Minor: with a pinned universe, a type that exists in the data but not in the schema gets no filter option** (`entities/page.tsx:54-59`). Search and "All" still show such entities. Low; one option is to merge in the distinct data types.

## Checks against the handoff

- **Privacy.**
  - Cast: `EntityBrowser` receives only `id, type, name, status, controlledBy` plus the members list (`entities/page.tsx:72-85`). These are the same fields HEAD already rendered for every member. `AssignControl` was already a client component that received the same props. `listEntities` applies no role filter, which is also unchanged.
  - World: the whole Author section (fact form, schema editor and model alert, draft notice, armed beats panel, arc editor) sits inside `{isGM && ...}` in the server component (`world/page.tsx:65-92`), and so does its TOC link (line 53). Non-GMs never receive these components or their props.
  - Rules: `canSeePrivate` and `buildRulesReference(...)` are unchanged, and the page is still entirely server components.
  - Settings: `requireRole(['owner','gm'])` is still the first call (line 25), and the Danger zone and its TOC link are still inside `{owner && ...}`.
  - The only leak found is finding 1, which already exists at HEAD.
- **Nothing lost:** I checked the builder's before/after table against the code and found no gaps. Every form, panel and button from before is still present, and the roles that can see each one are unchanged.
- **No universe conditionals:** type options come from `universeVersion.entitySchema.entity_types`, with labels from the schema. With no universe pinned, they are the distinct types found in the data. The new code (`entity-browser.tsx`, `entity-filter.ts`, `page.tsx`) contains no hardcoded type.
- **Server actions:** no action file was changed. The Dialog renders the same `NewEntityForm` and `NewSchemaEntityForm`, which submit the same field names to the same actions. The `entityCreationOptions` export is unchanged. The type select's label changed from "New entity" to "Type", and the DialogTitle now reads "New entity".
- **Builder's caveats:** the dialog staying open is finding 2 (medium). GMs seeing the arc plan view is finding 5 (fine). The doubled Danger zone title is finding 4 (cosmetic).
- **Next.js 16 and client/server boundaries:** `params` is awaited, the pages are server components, and only `entity-browser.tsx` and the existing picker and assign control are `'use client'`. Nothing that is server-only gets imported into a client file. The All/Mine toggle uses `role="group"` and `aria-pressed`, and the search input and type select have labels.
- **Scope:** the builder's listed files match what was edited.
  - `apps/web/package.json` and `package-lock.json` show as modified in `git status`, but they already had uncommitted changes before this job, so I cannot attribute them to this builder. The builder states it did not touch them, and nothing in the diff of the pages needs a new dependency.
  - `src/components/ui/dropdown-menu.tsx` is untracked and belongs to another builder's step.

## Check output (run from `apps/web`)

`npx vitest run "src/app/stories/[storyId]/entities"`:

```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web


 Test Files  5 passed (5)
      Tests  13 passed (13)
   Start at  21:20:06
   Duration  551ms (transform 217ms, setup 0ms, import 1.33s, tests 28ms, environment 0ms)

EXIT=0
```

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

Not done, as the handoff requires: no build, no browser walkthrough, no database or git write commands, and no process started or killed.
