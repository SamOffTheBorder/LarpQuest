# Review: UI redesign step 1 (story shell and section navigation)

**Reviewer:** Claude Opus (different model from the author, Claude Sonnet)  **Date:** 2026-11-23
**Brief:** `2026-11-23-builder-ui-redesign-shell.md`  **Done note:** `2026-11-23-done-ui-redesign-shell.md`
**Scope of review:** `apps/web/src/app/stories/[storyId]/layout.tsx`, `story-nav.tsx`, `src/lib/story-sections.ts` and its test, `src/components/mobile-nav.tsx`, and the "Back to story" removals in five pages. Read-only; nothing fixed.

## Verdict: REQUEST CHANGES (one small fix-now)

The shell is correct and safe. Auth is not weakened, nothing leaks to non-members, visibility is role-only, and the Next.js 16 usage is right. One thing blocks it: the live nav has a dead **Chapters** link (finding 1). Hide that entry until task 2.1 and this becomes APPROVE. Nothing else needs fixing before the owner keeps using the site.

## Ranked findings

1. **fix-now: the Chapters nav item 404s on every story page.** See `src/lib/story-sections.ts:17`. `app/stories/[storyId]/chapters/` holds only `new/`, so `/stories/<id>/chapters` has no page. Smallest safe interim: drop or comment out the `{ path: '/chapters', ... }` row until 2.1 lands, and change `MEMBER_LABELS` in `story-sections.test.ts:21` to match. That is two lines, there is no new flag, and it also removes the entry from the mobile hamburger, which reads the same list. Task 2.1 puts it back with its page.

2. **owner-decision (must be settled before step 2.3, not now): Members and Archived Chapters have no nav entry.** `STORY_SECTIONS` in `story-sections.ts:15-23` follows the design, which leaves them out. Today they are still reachable from the story home's header buttons (`[storyId]/page.tsx`), so nothing is unreachable yet. Step 2.3 removes those buttons, so the owner must pick a home first (Tools menu, Settings, or a nav item). Not fix-now.

3. **owner-decision: spend is shown to every member, players and spectators included.** See `layout.tsx:39` and `:52`. This is not a new leak. The old story home already showed spend to every member (`page.tsx:79,146`, same `getStoryCostUsd`, no role gate), and the spec says the bar "MUST show ... the spend" without a role limit. What changes is reach: spend now shows on every story page, not only the home. If players should not see spend, gate it on `isGmRole(role)` in the layout. That is a one-line change and needs the owner's call.

4. **wait for step 2 (low): a failure in the layout bypasses `[storyId]/error.tsx`.** See `layout.tsx:34,37-40`. This is confirmed against `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md:96`: error.js "does not wrap the layout.js ... above it in the same segment". In practice:
   - A non-404 error from `getStory`, `listMembers` or `getStoryCostUsd` goes to the root `src/app/error.tsx`. That boundary still reports to Sentry, keeps the app header, and offers reset. The only loss is the story-specific "nothing has been lost" wording.
   - There is a new failure path. A `usage_log` read error (the spend total) or a username lookup error inside `listMembers` used to break only the story home. It now breaks every story page, Rules and Cast included.

   This is not fix-now: these are the same queries the home page already depended on. Hardening for step 2: make the spend non-fatal (catch, then hide the figure), or wrap the bar's data in a child component with its own boundary.

5. **wait for step 2 (cost): the layout adds about 6 database round trips to every full story-page render, and pages repeat part of the work.** See `layout.tsx:25-40`. In detail:
   - The layout makes these calls: `requireUser`; `getStory`, which is a membership check plus a select; `listMembers`, which is a membership check, a select of every member, and a usernames lookup, all only to find the caller's role; and `getStoryCostUsd`, which is a membership check plus every `usage_log` row for the story, summed in JS.
   - Every page then calls `requireUser` and `getStory` again. The story home also repeats `listMembers` and `getStoryCostUsd`. Nothing is wrapped in `React.cache`, so none of this is shared within a request.
   - Soft navigation between sections does not re-run the layout (layouts do not rerender, per `layout.md:154`), so the cost falls on hard loads, `router.refresh()` and server-action revalidation.

   Cheap wins for later:
   - read only the caller's role, for example with an exported single-row role read (the private `getRole` in `membership.ts:134`), instead of `listMembers`;
   - wrap `getStory` and `requireUser` in `React.cache` so the layout and the page share one result.

   This is not needed for the owner's local use.

6. **wait (low): the story bar can go stale.** Because the layout does not rerender on navigation, turn and spend only refresh when something calls `router.refresh()` or revalidates. `turn-panel.tsx` does call `router.refresh()` four times, so the main flow updates. A title rename from Settings should be eyeballed once during the owner walk (6.2).

7. **wait (low, mostly pre-existing): mobile hamburger polish.** See `mobile-nav.tsx:21-51`.
   - The `<details>` menu lives in the root layout, so it stays open after a client navigation. This was already true for its existing global links; it is now more visible.
   - `group-open:hidden` on the icon has no `group` ancestor, so the icon never swaps (pre-existing).
   - Inside a story it lists only the member set (no Voice or Settings), as the builder disclosed. Acceptable, because GMs have those entries in the shell row directly under the bar.

8. **info: the `/stories/<id>` pathname check is correct.** `storyIdFromPathname` excludes `new`, which is the only static sibling under `app/stories/`.

## The checks you asked about

1. **Authorization: OK.**
   - Every `page.tsx` under `[storyId]` (14 files) still calls `requireUser()` and its own `getStory` / `requireRole` / `holdsRole`. None was changed apart from the button lines. Voice and Settings still `requireRole(['owner','gm'])` and 404 otherwise, so hiding their links is cosmetic only.
   - The layout is not the only gate. That matches the Next 16 auth guide (`authentication.md:1358-1366`): checks belong in the DAL, and here the DAL functions themselves enforce membership.
   - A non-member gets a 404, with no data. The layout's first data call is `getStory`, whose `requireMember` (`stories.ts:173-177`) throws `StoryNotFoundError`, which the layout turns into `notFound()`. Title, turn, spend and members are never read.
   - A signed-out user is stopped earlier, by `requireUser()`.
   - Route handlers under `[storyId]/turns/.../route.ts` are not wrapped by layouts, so they are unaffected.
2. **Role-only visibility: OK.** The sections are a static array filtered by `isGmRole(role)`, and nothing branches on genre, universe or media type. Tests cover owner, GM, player, spectator and non-member (null) at `story-sections.test.ts:25-43`.
3. **Next.js 16: OK.**
   - `params` is typed as a `Promise` and awaited (`layout.tsx:22,24`).
   - The layout uses no `cookies()` or `headers()` directly; `requireUser` already handles those.
   - `story-nav.tsx` and `mobile-nav.tsx` are `'use client'` and import only `story-sections.ts`. That file's only import is a type-only `import type { StoryRole }`, which is erased at compile time, so no server code reaches the client bundle.
   - The pathname is read client-side with `usePathname`, as `layout.md:240-242` requires.
   - Cost is covered in finding 5.
4. **Error handling:** finding 4. Real but low impact. Not fix-now.
5. **Mobile nav:**
   - The shell's `<nav aria-label="Story sections">` is a proper landmark. It sets `aria-current="page"` on the active link, its links are plain `<Link>`s reachable by keyboard, and the narrow row scrolls horizontally.
   - Outside a story the hamburger is unchanged. Inside a story it adds a "This story" group. That group is not its own landmark and has no current-page marker, which is minor.
   - The links have no custom focus ring, so they rely on the browser outline. Check this in the owner walk.
6. **Removals: OK.**
   - `grep "Back to story"` finds none on entities, world, rules, settings or voice-lab.
   - It still finds them on archive, baseline (2), chapters/new, consistency, export, members and search. Those were out of this step's scope.
   - `voice-lab/workspace.tsx` was last modified at 20:42, before this handoff was written (20:52), and its diff against HEAD is exactly the roster-fix work: `iframeRef`, `syncedRef`, `runningRef`, `createReadyRefreshGate`, `isVoiceLabReadyMessage`, `postVoiceLabRefresh` and the `frameKey` effect dependencies. Intact.
   - `voice-lab/page.tsx:13` lost only the wrapper `<div>` and its button.
   - Unused `Link` / `buttonVariants` imports were removed cleanly. The entities page still uses `Link` for its cards.
7. **Scope: OK.**
   - Files modified after the handoff by this track: `layout.tsx`, `story-nav.tsx`, `mobile-nav.tsx`, the five pages, `story-sections.ts` and its test, and `tasks.md`.
   - The other files modified in the same window belong to the model-picker and voice-lab-backend tracks: `lib/ai/model-cost-kind*`, `role-model-picker.tsx`, `model-settings.tsx`, `stories/new/premise-model-grid.tsx`, `lib/ai/roles.ts` and `lib/voice-lab/*`.
   - `package.json` and `package-lock.json` have no modification time after 20:50. Their diff against HEAD predates this job.
   - Caveat: git cannot separate this job's edits in the five pages from earlier uncommitted work in the same files (the pages carry other uncommitted changes against HEAD). The button removals themselves check out.
8. **The builder's design problems:**

| # | Problem | Fix before the owner keeps using the site? |
|---|---|---|
| 1 | Chapters link 404s | **Yes**: hide the entry until 2.1 (finding 1) |
| 2 | Members and Archived Chapters have no nav entry | No. Still reachable from the home buttons. Owner picks a home before 2.3 |
| 3 | Story home repeats the title | No. Cosmetic; step 2.2 rewrites the home |
| 4 | Header menu lacks the role | No. GM entries are in the shell row; revisit only if the owner asks |
| 5 | Error boundary | No. Harden in step 2 (finding 4) |

## Check output (run by the reviewer, from `apps/web`)

```
> npx vitest run src/lib/story-sections.test.ts
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  1 passed (1)
      Tests  11 passed (11)
   Start at  20:56:42
   Duration  201ms (transform 25ms, setup 0ms, import 40ms, tests 4ms, environment 0ms)
```

```
> npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit

src/lib/voice-lab/cast-voices.ts(108,12): error TS2322: Type '{ entityId: string; voiceId: string; reason?: string | undefined; }[]' is not assignable to type 'CastVoicesAssignment[]'.
  Type '{ entityId: string; voiceId: string; reason?: string | undefined; }' is not assignable to type 'CastVoicesAssignment' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
    Types of property 'reason' are incompatible.
      Type 'string | undefined' is not assignable to type 'string'.
        Type 'undefined' is not assignable to type 'string'.
```

Typecheck fails (exit code 2) with **one error, outside this job's scope**: `src/lib/voice-lab/cast-voices.ts:108`, which belongs to the voice-lab-revamp backend track that is mid-edit. There are no errors in any shell file. The builder's "clean" typecheck was true when they ran it; the error appeared after that, from the other track.

No build, database command, process control or state-changing git command was run.
