# Review: UI redesign step 2 (Play home, Chapters page, Tools menu, Danger zone, shell findings 4/5/7)

**Reviewer:** Claude Opus (author was Claude Sonnet)  **Date:** 2026-11-23
**Reviewed:** `handoffs/2026-11-23-done-ui-redesign-play-chapters.md` against `handoffs/2026-11-23-builder-ui-redesign-play-chapters.md` and the shell review findings 4, 5 and 7.
**Method:** I read the code and ran the tests and typecheck. I did not run the app, run a build or database commands, change anything in git, or click or trigger Archive or Delete.

## Verdict: APPROVE

There are no fix-now findings. Authorization is no weaker than on the old home page, the Danger zone is gated the same way on the server, and nothing from the old button wall was lost. The two dead deep links the builder flagged have since been fixed correctly by another job (see finding 3). The rest are low-severity notes and items to check on the owner walk.

## Findings (ranked)

1. **Low, owner-decision (follow-up, not the builder's file): Archive or Restore from Settings may not refresh the Settings page or the story bar right away.**
   - The problem is in `apps/web/src/app/stories/[storyId]/archive-actions.ts:29` and `:56`. Both call `revalidatePath(`/stories/${storyId}`)`, which is a literal page path. It does not cover `/stories/<id>/settings` or the story layout.
   - The Next 16 docs (`revalidatePath.md:19`) say a Server Function revalidation "Updates the UI immediately (if viewing the affected path)".
   - On the old home page you were viewing that path. On Settings you are not. So the button label (`archived` comes from the server prop) and the layout's Archived badge may stay stale until you navigate.
   - Data and authorization are unaffected. A second click calls archive again, and the engine still checks `isOwner`.
   - Check this on the owner walk. If it is stale, use `revalidatePath(`/stories/${storyId}`, 'layout')`, which is a one-line change in a file outside this builder's scope.

2. **Low, fix-later: some duplicate reads remain (finding 5 is mostly done).**
   - `page.tsx:67` and `chapters/page.tsx:41` still call `isOwner` when `role === 'owner'` already gives the same answer.
   - `listChapters` (`lib/engine/chapters.ts:141-146`) runs its own `assertMember` and `listMembers` internally.
   - The layout's duplicate user and story reads are now cached, and the role is one row. Fine as it stands.

3. **Info: both open issues are confirmed, and both are already fixed by a different job.**
   - The integration round 1 job (`handoffs/2026-11-23-done-integration-round-1.md`, files dated 21:08) fixed them after this builder finished (builder files are dated 21:00 to 21:05).
   - `chapter-import-actions.ts:43-45` now revalidates `/chapters` and redirects to `/stories/{id}/chapters#chapter-N`. Before, the anchor existed on the Play home only for the latest chapter, so the link was a real bug and medium severity. It is now resolved.
   - `lib/search/text.ts:71-75` (`chapterSearchHref`) now builds `/stories/{id}/chapters?q=...#chapter-N`, and `text.test.ts:26` was updated. Before, the Play home redirect repaired the link, so it was low severity. It is now resolved and the test passes (see Checks).

4. **Info: `layout.tsx:70` was edited after this builder, by another job.**
   - The `VoiceLabHost` line comes from the voice-lab render hotfix (`handoffs/2026-11-23-done-voice-lab-render-hotfix.md`). It is gated on the server to owner and GM, the same as the Voice page's `requireRole`. It does not affect this review.

5. **Info: test and runtime gaps (owner walk).**
   - There are no render tests for an owner seeing the Danger zone or Archived Chapters, or for a GM seeing Add chapter. The page tests mock the role as `player`.
   - Nobody has checked these at runtime:
     - the Base UI `Menu.LinkItem` rendering a Next `Link` (`@base-ui/react` 1.7.0 ships `menu/link-item/MenuLinkItem`);
     - the mobile menu closing on navigation.
   - Typecheck covers the props.

6. **Info: what the Members page shows non-managers.**
   - Any member sees the member list with username (or `Player <first 8 chars of user id>`) and role.
   - There are no emails: `listMembers` selects `user_id, role, joined_at, joined_via_invite` plus usernames.
   - Invites, share links and reports load only when `isManager` and are rendered only then. The ungated nav entry therefore matches the page gate, as the brief required.

## Check-by-check

### 1. Authorization
- **React.cache.** `story-context.ts` uses `cache()` from React.
  - The memo lasts for one server request, so nothing is shared across requests.
  - Every key that can differ between users includes `userId`. `getRequestUser` takes no arguments but reads that request's cookies.
  - A thrown error is cached and rethrown, never turned into success.
  - Within one render, membership is a single snapshot, so it cannot go stale in a way that matters.
  - Server actions do not use these caches; they run their own `requireUser` and the engine checks.
  - On a soft navigation the layout does not rerender, but each page runs its own gate.
- **Every page still gates itself.**
  - Layout: `getRequestStory` (`getStory` calls `requireMember`) leads to `notFound()`.
  - Play home: `page.tsx:44-54`.
  - Chapters: `chapters/page.tsx:29-37`.
  - Settings: `requireRole(['owner','gm'])`, then `notFound` (`settings/page.tsx:25,70`).
  - `getRequestRole` checks no membership on its own; it returns null for a non-member. It is only used after the story gate.
- **Chapters page reads.** It uses the same `listChapters(storyId, user.id)` as the old home.
  - That function filters `archived_at IS NULL` for everyone, and `hidden_at IS NULL` unless the caller is owner or GM (`chapters.ts:149-158`).
  - The GM-only parts of the card did not change. `chapter-card.tsx` is a verbatim extraction: `ChapterProse showGmNotes={isGM}`, hide and edit for isGM, rollback, archive and baseline for the owner.
- **Role gates.**
  - Add chapter: `isGM` (owner or gm), at `chapters/page.tsx:64`. `chapters/new` still calls `requireRole(['owner','gm'])`.
  - Archived Chapters: `owner`, at `chapters/page.tsx:72`. `archive/page.tsx:36` still checks `isOwner` and returns notFound.
  - Both match the old home.
- **Members entry.** `gmOnly: false`. The page admits any member through `getStory`, which matches. See finding 6.

### 2. Danger zone
- `settings/page.tsx:55-66` renders the existing `ArchiveButton` and `DeleteStoryButton`, and only when `owner` (from `isOwner`, `:32`). Those components and `archive-actions.ts` were not modified (mtimes 08-15 and 08-26).
- The delete dialog still requires typing the title (`delete-story-button.tsx:25,60`).
- The server still enforces ownership. Each action calls `requireUser`, then `archiveStory`, `restoreStory` or `deleteStory`. Those go through `setStoryStatus` or `deleteStory` in the engine, which check `isOwner` and throw `StoryNotFoundError` otherwise.
- A GM who reaches Settings does not see the card and could not use the actions anyway.
- I did not trigger either action.

### 3. Nothing lost
I compared against the HEAD home page. Search, Export, Entities, Members, Consistency, Rules, World, Settings, Add chapter, Voice Lab, Archived Chapters, All stories, Archive and Delete each have a new place with the same audience, matching the done note's table.
- The orphan grep is clean: Archive and Delete are imported only by Settings, `ChapterReader` only by Chapters, and the import form only by `chapters/new`.
- Caveat: the pre-job working tree had uncommitted work not in HEAD (dice, creator panel, `ChapterReader ?q`). I checked those against the current files rather than an exact diff. All of them are present: `DiceControls`, `CreatorPanel`, `ChapterReader`, `DiceRollLog`.
- One cosmetic change: spend now shows as `$x.xx` in the story bar (the old home showed four decimals and "spent"). This came from step 1, not a loss.

### 4. Play home
- `TurnPanel` gets the same props as before (storyId, story, turn, submissions, userId, claimedEntityIds, myCharacters, isGM, characterActionLabel, recentGenerationDurationsMs, dicePanel). `turn-panel.tsx` was not edited by this builder.
- Only the latest chapter is shown (`page.tsx:79-81`). Relevant entities and dice are loaded for that chapter only.
- **Redirect** (`page.tsx:41-43`): `/stories/${storyId}/chapters?q=${encodeURIComponent(query)}`.
  - It always starts with `/stories/`, so it is a same-origin path and not an open redirect, even if a decoded storyId contained `//`.
  - The query is encoded, and the fragment survives the redirect.
  - It runs before the auth check, but it only sends the visitor to a page that gates itself. That is harmless.

### 5. Shell findings
- **Finding 4:** `getStoryCostUsd(...).catch(() => null)` (`layout.tsx:47`). The bar renders without the figure. Done.
- **Finding 5:** cached user, story and role, and the role is a single `story_members` row. Done; see finding 2 for what remains.
- **Finding 7:** the `<details>` element is controlled by `openPath === pathname`, so navigation closes it without an effect. The panel `onClick` closes it. The `group` class was added and the X icon has `hidden group-open:block`. This looks correct; it has not been checked at runtime.

### 6. Next.js 16 and client/server boundaries
- `params` and `searchParams` are awaited.
- `story-context.ts` is `server-only`.
- `story-tools-menu.tsx` and `components/ui/dropdown-menu.tsx` are `'use client'`. The wrapper is around the installed `@base-ui/react/menu` (version 1.7.0, `package.json` `^1.7.0`).
- `package.json` mtime is 2026-11-22 09:06, before the job, so it is untouched.

### 7. Builder's open issues
See finding 3. Both were confirmed and are already fixed elsewhere. The fix is correct.

### 8. Scope
- Builder files are dated 2026-11-23 21:00 to 21:05 and match the done note's list. Editing `dice-settings-page.test.ts` is allowed as a test beside the builder's files.
- Files dated after 21:06 belong to other jobs: integration round 1, the voice-lab render hotfix, and the voice_caster tests.
- The Settings page diff against HEAD also contains other tracks' uncommitted changes (DiceSettings, claudeHealth, Back-to-story removed). Git cannot separate them. Only the Danger zone and the `isOwner` addition are this builder's.
- I found no builder edits to turn-panel internals, role-model-picker, model-settings, settings-actions, lib/ai, lib/voice-lab, api, voice-lab or supabase.

## Checks (run from `apps/web`)

`npx vitest run src/lib/story-sections.test.ts "src/app/stories/[storyId]/dice-settings-page.test.ts" "src/app/stories/[storyId]/chapter-dice-page.test.ts"`:
```
 Test Files  3 passed (3)
      Tests  22 passed (22)
```
The same three files plus `src/lib/search/text.test.ts` (for the finding 3 fix):
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  4 passed (4)
      Tests  33 passed (33)
   Start at  21:10:47
   Duration  309ms (transform 253ms, setup 0ms, import 509ms, tests 49ms, environment 0ms)
```
`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
```
There was no error output.

**Known out-of-scope voice_caster failures:** none are left. The full `npx vitest run` now gives:
```
 Test Files  192 passed (192)
      Tests  2472 passed (2472)
```
The roughly 10 voice_caster failures the done note listed (`settings-actions.test.ts`, `src/lib/engine/premise.test.ts`, `src/lib/engine/stories.test.ts`) have been resolved by the other track since the builder ran; those files are dated after 21:06.

## For the owner walk
- Archive and then Restore from Settings: does the button label and the Archived badge update without a reload? (Finding 1.)
- Tools menu: do the items navigate, and does the menu close?
- Mobile header menu: does it close on navigation and on a tap?
- As owner, the Danger zone and Archived Chapters appear. As a GM, Add chapter appears and the Danger zone does not.
