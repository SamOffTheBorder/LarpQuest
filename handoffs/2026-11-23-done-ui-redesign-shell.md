# Done: UI redesign step 1 (story shell and section navigation)

**By:** Builder (Claude Sonnet)  **Date:** 2026-11-23  **Handoff:** `2026-11-23-builder-ui-redesign-shell.md`  **Tasks:** ui-redesign 1.1, 1.2, 1.3 (ticked in `openspec/changes/ui-redesign/tasks.md`)

## What was done
- **1.1 Shell.** New story layout loads title, status, turn, spend and the member's role once, and renders a story bar plus section navigation. Sections come from a static array `{ path, label, gmOnly }`; visibility depends on the role only (owner/GM see Voice and Settings; player and spectator do not; non-member sees none and `getStory` already 404s them).
- **1.2 Back to story removed** from the five pages (below). Unused `Link` / `buttonVariants` imports removed with them.
- **1.3 Mobile.** The shell nav is one `<nav>`: sidebar from `md` up, horizontally scrolling row under the story bar below that. `MobileNav` (header hamburger) now lists a "This story" group when the path is inside a story.
- No new `components/ui` files were needed (the nav is plain links), so D6 was not exercised.

## Files
New:
- `apps/web/src/lib/story-sections.ts` (section list, `visibleStorySections`, active matching, `storyIdFromPathname`)
- `apps/web/src/lib/story-sections.test.ts` (11 tests: owner, GM, player, spectator, non-member, order, active matching, pathname parsing)
- `apps/web/src/app/stories/[storyId]/layout.tsx`
- `apps/web/src/app/stories/[storyId]/story-nav.tsx` (client, uses `usePathname`)

Edited:
- `apps/web/src/components/mobile-nav.tsx`
- `openspec/changes/ui-redesign/tasks.md` (1.1 to 1.3 ticked)

"Back to story" removals (line numbers are where the page header now sits):
- `entities/page.tsx` header, around line 61 (button deleted, `h1` kept)
- `world/page.tsx` header, around line 48 (button deleted)
- `rules/page.tsx` header, around line 85 (button deleted)
- `settings/page.tsx` header, around line 33 (button deleted)
- `voice-lab/page.tsx` line 13 (wrapper div with the button deleted; `workspace.tsx` untouched)

`grep -n "Back to story"` over those five pages and `workspace.tsx`: no matches. I did not touch `page.tsx` (story home) or any file outside scope.

## Checks (real output)
```
npx vitest run src/lib/story-sections.test.ts
 Test Files  1 passed (1)
      Tests  11 passed (11)

npm run typecheck   (tsc --noEmit)
 (no errors; clean)
```
`git diff --stat -- apps/web/package.json apps/web/package-lock.json` is non-empty (package.json 13 lines, lock 10816 lines changed). Both were already modified before I started (git status at session start showed ` M` for both); I did not touch them. `npm run build` not run, per handoff.

## Design issues and deviations (listed, not silently changed)
1. **Chapters link 404s until task 2.1.** The design lists Chapters in the nav but `/stories/[id]/chapters` does not exist yet (only `chapters/new`). The link is present as designed. It is highlighted on `chapters/new` too (prefix match).
2. **Members and Archived Chapters have no nav entry.** The design's section list omits them, and they are currently reachable only from the story home header buttons, which step 2 removes. Needs a home (Tools menu or Settings) before 2.3 or they become unreachable. Other pages with their own "Back to story" (archive, baseline, chapters/new, consistency, export, members, search) were out of the handoff's five-page scope and keep theirs.
3. **Duplicate title and button wall on the story home.** `page.tsx` still renders its own title row and header buttons under the new story bar until step 2. Visible duplication in the meantime.
4. **Header hamburger shows member-level sections only.** The global header sits outside the story layout and has no role, so `MobileNav` inside a story lists Play, Chapters, Cast, World, Rules (the non-GM set). Voice and Settings appear only in the shell's scrolling row. Giving the header the role would need either a cookie or hoisting the role fetch into the root layout; not done.
5. **Story bar spend uses 2 decimals** (`$3.41`, as in the design diagram); the home page shows 4. The Tools menu in the design diagram is task 2.3 and is not in the bar yet.
6. **Layout errors bypass `error.tsx`.** A non-404 failure in the layout is caught by the parent boundary, not `[storyId]/error.tsx`, since layouts wrap error boundaries in the same segment.
7. Not verified in a browser (no process starts allowed); layout spacing on real pages (they carry their own `max-w` and padding inside the new content column) needs an owner look.

## Open questions for the owner
- Where should Members and Archived Chapters live (Tools menu, Settings, or a nav item)?
- Should the Chapters nav item wait for 2.1, or stay as a known 404 meanwhile?

## Review
REVIEW GATE: pending, a different model reviews before the next ui-redesign step.
