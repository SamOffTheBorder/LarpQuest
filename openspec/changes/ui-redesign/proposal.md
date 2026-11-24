## Why

The owner asked for a StoryForge UI redesign and to "make everything more intuitive". Today's story pages grew one feature at a time. Each feature added a button to the story header or a card to a long column, so there is no story-level navigation and no grouping, and the primary action (take the turn) competes with about fifteen equal-weight buttons.

Current problems (read 2026-11-23; paths under `apps/web/src/`):

- **Navigation.**
  - The global header links only Stories and Universes (`components/app-header.tsx:29-36`).
  - The mobile menu is a `<details>` with four global links (`components/mobile-nav.tsx:8-22`).
  - Nothing names the story sections, so every sub-page carries its own "Back to story" button (`app/stories/[storyId]/entities/page.tsx:63`, `world/page.tsx:53`, `rules/page.tsx:92`, `settings/page.tsx:36`).
- **Story home.** The header row is a flex-wrap wall of about fifteen outline buttons (`app/stories/[storyId]/page.tsx:149-215`). They mix navigation (Entities, World, Rules, Settings, Voice Lab), tools (Search, Export, Consistency), creation (Add chapter) and destructive actions (Archive, Delete) at equal weight. After them come the preflight badge (`page.tsx:219-226`), the turn panel (`page.tsx:228-240`), the creator panel (`page.tsx:242`) and every chapter as a full Card, newest first (`page.tsx:244-341`).
- **Turn screen.** The turn panel is one Card holding the GM story action, per-character textareas, the locked and generating states, and the failed-and-retry block (`app/stories/[storyId]/turn-panel.tsx:244-246`, `:262-274`, `:284-293`, `:337-359`, `:364-423`). Status helper text sits at the bottom (`turn-panel.tsx:454-458`).
- **Entities.** One flat page: a creation picker above grouped grids of cards (`app/stories/[storyId]/entities/page.tsx:67-100`). There is no search, no filter and no "my characters" view.
- **World.** A stacked column of canon-fact form, schema editor, arc plan notice, armed beats, arc plan editor and advisor panel (`app/stories/[storyId]/world/page.tsx:55-83`). Authoring and reading are mixed in one scroll.
- **Rules.** Six long sections in one page: Progression, Hard rules, Canon rules, Canon exceptions, Capability ladder, Cause tags (`app/stories/[storyId]/rules/page.tsx:105`, `:145`, `:194`, `:260`, `:313`, `:354`).
- **Settings.** One column of unrelated cards: dice, chapter format, Voice Lab render mode, talkativeness, play rules and model settings (`app/stories/[storyId]/settings/page.tsx:33-55`).
- **Model pickers.**
  - "Model overrides" opens with three profile buttons (`app/stories/[storyId]/model-settings.tsx:118-160`).
  - The per-role pickers are hidden in a `<details>` labelled "Advanced role overrides" (`model-settings.tsx:190-191`).
  - Each picker is a native `<select>` mixing "Project default", a Claude optgroup and experimental models, with a separate effort select (`app/stories/[storyId]/role-model-picker.tsx:67-99`).
  - Nothing says which model a role resolves to now, or what it costs.

## What Changes

- **Story shell:** a persistent story layout with a section nav (Play, Chapters, Cast, World, Rules, Voice, Settings). It is a left rail on desktop and a top scrolling tab bar on mobile. It replaces the per-page "Back to story" buttons and the header button wall.
- **Story home = Play:** the current turn first, the latest chapter below it, and a compact chapter list linking to full chapters. Tools (Search, Export, Consistency) go in a "Tools" menu. Archive and Delete move to Settings, under a "Danger zone".
- **Turn screen:** a clear three-state layout (write actions, then waiting or generating, then result or retry), with each character's box labelled by owner and one primary submit.
- **Entities (Cast):** search and type filter, "Mine" and "All" toggles, creation in a dialog.
- **World:** a "Read" and "Author" split. Readers see canon and the arc plan; GMs get an Author section for the forms.
- **Rules:** an in-page table of contents with anchors, and collapsible sections.
- **Settings:** grouped sections (Play, Models, Voice, Danger zone) with an in-page table of contents.
- **Model pickers:** a single picker component that shows the resolved model and route (OpenRouter, Claude subscription, Ollama) and a cost hint (paid, free or subscription). The role list is visible by tier, not hidden in `<details>`.
- Built in small, reviewable steps (tasks.md). Each step ships independently behind no flag, and with no engine logic change.
- Not in this change: any new engine behaviour, any genre, universe or media-type conditional (sections come from data such as the entity schema), and any later-phase feature.

## Capabilities

### New Capabilities
- `ui-redesign`: story shell and section navigation, Play home, grouped settings, unified model picker, and the page layouts for turn, entities, world and rules.

### Modified Capabilities
<!-- none -->

## Impact

- Pages and components under `apps/web/src/app/stories/[storyId]/` and `apps/web/src/components/`. A new `app/stories/[storyId]/layout.tsx` for the shell.
- **Dependencies:** no new npm package. `@base-ui/react` 1.7.0 is already installed and already backs `select.tsx` and `dialog.tsx` (`components/ui/select.tsx:4`, `components/ui/dialog.tsx:4`). It ships `tabs`, `menu`, `tooltip`, `drawer` and `combobox` primitives (checked in `node_modules/@base-ui/react/`). Adding shadcn component files for tabs, dropdown-menu, tooltip and sheet is new UI code, but not a new dependency. It is listed as owner decision D6 because the brief asks for any component beyond those present to be flagged.
- No database change. No route or API change.
