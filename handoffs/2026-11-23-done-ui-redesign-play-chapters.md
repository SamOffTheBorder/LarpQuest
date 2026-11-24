# Done: UI redesign step 2 (Play home, Chapters page, Tools menu) plus shell review items

**By:** Builder (Claude Sonnet)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-ui-redesign-play-chapters.md`
Tasks 2.1 to 2.3 ticked in `openspec/changes/ui-redesign/tasks.md`. Needs review by a different model (REVIEW GATE) before step 3.

## What was done
- **2.1 Chapters page** (built first): `apps/web/src/app/stories/[storyId]/chapters/page.tsx`. Any member may open it (same gate as the old home: `getStory` membership check). Newest-first list with `ChapterReader` and `ChapterNav`, reading `?q=`. "Add chapter" shown to owner and GM (same gate as before, still checked again by `chapters/new`). "Archived Chapters" link shown to the owner only.
- Chapter card extracted unchanged into `chapter-card.tsx` so the Play home and the Chapters page share one card.
- **2.2 Play home** (`page.tsx`): preflight badge (GM), `TurnPanel`, `CreatorPanel`, latest chapter only (D10), "All chapters (N earlier)" link. The button wall, duplicate title and spend line are gone (the layout shows title and spend). An old search link `/stories/<id>?q=...` redirects to `/stories/<id>/chapters?q=...`.
- **2.3 Tools menu**: `story-tools-menu.tsx` in the story bar (Search, Export, Consistency, every member, as before) on a new `components/ui/dropdown-menu.tsx` (wrapper over the installed `@base-ui/react/menu`; no package change). `STORY_TOOLS` is in `lib/story-sections.ts`. Danger zone card (Archive, Delete) added at the end of `settings/page.tsx`, owner only (`isOwner`). The existing `ArchiveButton` and `DeleteStoryButton` are reused untouched, so their actions, confirmations and role checks are unchanged. I did not trigger either.
- **Finding 4**: layout spend is `getStoryCostUsd(...).catch(() => null)`; the bar renders without the figure on failure. There is no username lookup in the layout, so nothing else to guard.
- **Finding 5**: layout and pages use `story-context.ts` (`getRequestUser`, `getRequestStory`, `getRequestRole`, all `React.cache`). Role is a single-row `story_members` read, not `listMembers`.
- **Finding 7**: `mobile-nav.tsx` is controlled by `openPath === pathname` (navigating closes it with no effect) plus click-to-close on the panel; added the missing `group` class and `group-open:block` on the X icon.
- **Manager decisions**: Members is a `STORY_SECTIONS` entry (before Voice), `gmOnly: false`, because the Members page admits any member (manager-only data inside it is gated by `isManager`). Tests updated.

## Files
New: `src/app/stories/[storyId]/{chapters/page.tsx, chapter-card.tsx, story-context.ts, story-tools-menu.tsx}`, `src/components/ui/dropdown-menu.tsx`.
Changed: `[storyId]/page.tsx` (rewritten), `[storyId]/layout.tsx`, `[storyId]/settings/page.tsx` (Danger zone only), `src/components/mobile-nav.tsx`, `src/lib/story-sections.ts` and `.test.ts`, `[storyId]/chapter-dice-page.test.ts` (repointed to Chapters page, plus Play home and redirect tests), `[storyId]/dice-settings-page.test.ts` (its membership mock needed `isOwner`, plus two button stubs, because the Settings page now calls `isOwner`), `openspec/changes/ui-redesign/tasks.md`. `chapter-nav.tsx` needed no change. Note: `layout.tsx`, `story-sections.*` show as untracked in git (step 1 files were never committed).

## Before / after
| Control | Old place | New place | Who sees it |
|---|---|---|---|
| Search, Export, Consistency | Home buttons | Tools menu in story bar | every member |
| Entities | Home button | Cast section | every member |
| Rules, World | Home buttons | Sections | every member |
| Members | Home button | Members section (new entry) | every member (page gate) |
| Settings, Voice Lab | Home buttons | Sections | owner, GM |
| Add chapter | Home button | Chapters page | owner, GM |
| Archived Chapters | Home button | Chapters page link | owner |
| All stories | Home button | Header nav (step 1) | signed in |
| Archive story, Delete story | Home buttons | Settings, Danger zone | owner |
| Chapter cards and chapter list | Home (all chapters) | Chapters page; Play home shows latest only | every member (hidden chapters per `listChapters`) |
| Title, turn, spend | Home header | Story bar (layout) | every member (unchanged) |

## Caching is per request, not shared across users
`React.cache` memoises for the lifetime of one server render only; Next creates a fresh cache per request, so nothing persists between requests or users. In addition every key includes the user id (`getRequestStory(storyId, userId)`, `getRequestRole(storyId, userId)`), so even within a request two users could not collide. `getRequestUser` wraps `requireUser`, which reads that request's cookies. Authorization is not weakened: each page still calls `getRequestUser` then `getRequestStory` (the first call runs `getStory`'s own membership check; a failure throws and is not cached as success). I did not test concurrent users at runtime (no running server per the never list); this is from the React.cache semantics and code reading. In vitest `cache` just calls through.

## Checks (from `apps/web`)
`npx vitest run src/app/stories/[storyId]/dice-settings-page.test.ts src/app/stories/[storyId]/chapter-dice-page.test.ts src/lib/story-sections.test.ts`:
```
 Test Files  3 passed (3)
      Tests  22 passed (22)
```
`npm run typecheck`: `tsc --noEmit` exited clean, no errors (final run).

Full `npx vitest run`: `Test Files 3 failed | 188 passed (191); Tests 10 failed | 2455 passed (2465)`. The failures are all outside my scope, from the other builder's in-progress `voice_caster` role work: `settings-actions.test.ts` (expected model config lacks `"voice_caster": "ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M"`), `src/lib/engine/premise.test.ts`, `src/lib/engine/stories.test.ts`. I did not touch or fix them. One earlier full run also had `dice-settings-page.test.ts` failing; that was caused by my Settings edit and is fixed.

## Not done / skipped
- No visual check in a browser and no running of the app (never list). The mobile menu close behaviour and the Tools dropdown (Base UI `LinkItem` rendering a Next `Link`) are untested at runtime; only typecheck and unit tests cover them. No component test for either.
- No test that an owner sees Danger zone or Archived Chapters, nor that a GM sees Add chapter (the page test mocks role as `player`).
- `npm run build` not run (never list).

## Design problems and open questions
1. **Dead-ish deep links I could not fix (files not mine):** `src/lib/search/text.ts:74` builds `/stories/{id}?q=...#chapter-N`. The Play-home redirect repairs it (fragment survives), but better to point search straight at `/chapters`. `chapter-import-actions.ts:43` redirects to `/stories/{id}#chapter-N`; that anchor exists on the Play home only when the imported chapter is the latest. Needs a one-line change to `/chapters#chapter-N`.
2. The home redirect runs before the auth check (it only redirects to the Chapters page, which gates itself); harmless, but flagging it.
3. Mobile header menu lists the "every member" sections only (header does not know the role), so GM-only sections (Voice, Settings) are reachable on mobile only via the story shell's own section row. Pre-existing from step 1.
4. Spend figure still shown to all members (left as instructed; owner decision).
5. The layout's Tools menu appears for every member including spectators, matching the old buttons.
6. The Danger zone sits at the bottom of a long Settings page; the owner may want it nearer the top or a jump link.
7. Members entry shows to spectators and players, who see little on that page; follows the page's own gate as instructed.
