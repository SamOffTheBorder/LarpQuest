## Context

StoryForge uses Next.js 16 App Router, Tailwind and shadcn components on `@base-ui/react`. The UI components present are badge, button, card, dialog, input, select, skeleton, sonner and textarea (`apps/web/src/components/ui/`). Story sub-pages are separate routes with no shared story layout, so each repeats a title row and a "Back to story" link (for example `apps/web/src/app/stories/[storyId]/world/page.tsx:48-54`).

## Goals / Non-Goals

**Goals:** one obvious place for each thing; the primary action visible without scrolling; fewer equal-weight buttons; model choices that show what they resolve to and what they cost.

**Non-Goals:** visual rebranding (theme presets and fonts stay); engine changes; new data.

## Decisions

### D1. Story shell layout
A new `app/stories/[storyId]/layout.tsx` loads the story title, turn, spend and the member's role once, then renders:

```
+--------------------------------------------------------------+
| StoryForge   Stories  Universes                     [user]   |  global header (unchanged)
+--------------------------------------------------------------+
| Hunter x Hunter LARP        Turn 12 · $3.41   [Tools v]      |  story bar
+-----------+--------------------------------------------------+
| Play      |                                                  |
| Chapters  |   page content                                   |
| Cast      |                                                  |
| World     |                                                  |
| Rules     |                                                  |
| Voice     |   (GM only)                                      |
| Settings  |   (GM only)                                      |
+-----------+--------------------------------------------------+
mobile: story bar + horizontally scrolling section tabs under it
```

The section list is a static array of `{ href, label, gmOnly }`. Visibility uses the member's role only, never genre, universe or media type. The "Back to story" links (`entities/page.tsx:63`, `world/page.tsx:53`, `rules/page.tsx:92`, `settings/page.tsx:36`) are removed in the same step that adds the shell.

Alternative: keep the pages and add a breadcrumb only. Rejected, because it leaves the header button wall in place.

### D2. Play home
```
[ Preflight warning, only when something is wrong ]
+-------------------- Turn 12 ----------------------+
|  your character's action box   [Submit]           |
|  status: waiting on 2 of 4 players                |
+---------------------------------------------------+
Latest chapter (Chapter 11)  [Read aloud] [Edit]
  prose ...
Earlier chapters: 10 · 9 · 8 ...  -> Chapters page
```
- Today's chapter cards (`page.tsx:244-341`) move to a Chapters page, which keeps ChapterNav (`apps/web/src/app/stories/[storyId]/chapter-nav.tsx:107-112`).
- The header buttons (`page.tsx:149-215`) split as follows:
  - navigation goes to the shell;
  - Search, Export and Consistency go to the Tools menu;
  - Add chapter goes to the Chapters page;
  - Archive and Delete go to the Settings danger zone;
  - All stories is already in the global header.
- The owner baseline link that "costs model spend" (`page.tsx:332`) keeps its cost label.

### D3. Turn panel states
The turn panel keeps its logic (`apps/web/src/app/stories/[storyId]/turn-panel.tsx`). Its layout becomes three visually separate states, each with one primary button:

- **Write:** the GM story action (`turn-panel.tsx:262-274`) and character boxes (`:284-293`). Each box is labelled "<Character> · <player>".
- **Waiting/generating:** `turn-panel.tsx:337-359`.
- **Failed:** `turn-panel.tsx:364-423`. It shows "Your submissions are saved" (rule 4) and a single Retry.

The status helpers (`turn-panel.tsx:454-458`) move to the top of the card.

### D4. Cast (entities)
- A search input and a type filter, with types from `entitySchema.entity_types`, i.e. data.
- "Mine" and "All" toggles.
- The grid of cards stays (`apps/web/src/app/stories/[storyId]/entities/page.tsx:79-100`).
- The creation picker (`entities/page.tsx:67-71`) opens in a Dialog from a "New" button.
- Voice Lab cast membership shows as a badge when the voice-lab-revamp change lands.

### D5. World
There are two sections. "Canon & plan" (read) holds ArcPlanView or ArcPlanEditor in read mode, plus the advisor requests. "Author" (GM) holds the canon fact form, the schema editor, armed beats and arc plan editing (`apps/web/src/app/stories/[storyId]/world/page.tsx:55-83`). With D6 they are tabs; without it they are two headed sections with anchor links.

### D6. Rules and Settings
- Both get an in-page table of contents (anchor links) and collapsible sections using the `<details>` pattern already used for "Read rule" (`apps/web/src/app/stories/[storyId]/rules/page.tsx:180`).
- Settings groups:
  - **Play:** dice, chapter format, talkativeness, play rules.
  - **Models:** model settings.
  - **Voice:** render mode, casting model.
  - **Danger zone:** archive, delete.
- These replace the single column (`apps/web/src/app/stories/[storyId]/settings/page.tsx:33-55`).

### D7. Unified model picker
- `RoleModelPicker` (`apps/web/src/app/stories/[storyId]/role-model-picker.tsx:67-99`) becomes a component that shows:
  - the current choice, and "resolves to <model> via <route>" when inherited, computed by the existing `previewModel` and `resolveModelChoice` (`apps/web/src/lib/ai/roles.ts:443-462`);
  - a cost tag: "paid (OpenRouter)", "free model", "subscription (Claude)" or "local (Ollama)", derived from the route prefix table (`roles.ts:486-487`, `:538-545`);
  - the model list grouped by route, and the effort choice inline for Claude models.
- The native select stays as the fallback until D6 approves a combobox. The base-ui combobox is installed, but no shadcn file wraps it yet.
- `model-settings.tsx` shows roles grouped by tier, with the per-role list always visible. The profiles (`model-settings.tsx:123-160`) move under a "Quick presets" row with one line each saying what they change.
- The illustrator picker keeps its current restrictions (`role-model-picker.tsx:46`, `model-settings.tsx:207-215`) until codex-image-route is decided.

### D8. Components
Only existing components are used unless owner decision D6 approves new shadcn files (tabs, dropdown-menu, tooltip, sheet, combobox). All of these wrap `@base-ui/react` primitives that are already installed, so no `package.json` change is needed. Without approval:
- the Tools menu uses a Dialog or `<details>`;
- the mobile section nav is a scrolling row of links;
- the World split uses headed sections.

## Risks / Trade-offs

- Moving chapters off the home page changes the reading habit. Mitigation: the latest chapter stays on Play.
- A shared layout fetches the story once more per navigation. It is cheap, but the build must confirm no dynamic-API misuse (Next 16 async APIs).
- Each step touches pages that other open changes may also edit. Build in small PRs and rebase.
