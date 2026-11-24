REVIEW GATE: the owner approves this proposal, and decision D6 (new component files) in `handoffs/2026-11-23-done-ui-redesign-voice-lab-revamp-plan.md`, before any implementation handoff is written. Each step below is one small PR, reviewed by a different model than its author.

## 1. Shell (unblocks the rest)

- [x] 1.1 `app/stories/[storyId]/layout.tsx` with the story bar and section nav (role-based visibility only); tests for the section list.
- [x] 1.2 Remove the per-page "Back to story" buttons (entities, world, rules, settings, voice-lab).
- [x] 1.3 Mobile section row; update `components/mobile-nav.tsx` to include the story sections when inside a story.

## 2. Play and Chapters

- [x] 2.1 Chapters page: move the chapter cards and ChapterNav there; Add chapter lives there.
- [x] 2.2 Play home: preflight warning, turn panel, latest chapter, link to Chapters.
- [x] 2.3 Tools menu (Search, Export, Consistency); Danger zone in Settings (Archive, Delete).

## 3. Turn panel

- [x] 3.1 Three-state layout and labelled character boxes; keep all existing logic and tests green.

## 4. Pages

- [x] 4.1 Cast: search, type filter from schema, Mine/All, creation in a Dialog.
- [x] 4.2 World: Read and Author sections.
- [x] 4.3 Rules: table of contents and collapsible sections.
- [x] 4.4 Settings: Play, Models, Voice, Danger zone groups with a table of contents.

## 5. Model picker

- [x] 5.1 Picker shows the effective model, route and cost kind (from the prefix table); tests.
- [x] 5.2 Model settings grouped by tier, per-role list visible, presets explained.

## 6. Verification

- [ ] 6.1 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` after each step.
- [ ] 6.2 Owner walk on desktop and phone widths.
