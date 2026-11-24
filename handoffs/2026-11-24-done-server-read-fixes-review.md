# Review: slice 3 server read fixes (database-privacy-hardening)

Reviewer: Claude Opus (subagent, read-only). Author under review: Claude Sonnet. Reviewed against `handoffs/2026-11-24-done-server-read-fixes.md`, `openspec/changes/database-privacy-hardening/design.md` (section 10, slices 7 and 8), the current migrations and `STORYFORGE_BUILD_PLAN.md`. Each fix was reviewed as security code because the service role bypasses RLS.

## Verdict: APPROVE

All three fixes are correct and none adds a new exposure. Every service-role access sits behind a server-side identity check: the RPC membership check, `requireUser()` plus a filter on the session user id, or `isOwner()`. Neither the story id nor the user id can be swapped by the caller. The findings below are pre-existing gaps or small follow-ups. None blocks this change.

## Findings

| # | File:line | Finding | Class |
|---|---|---|---|
| F1 | `supabase/migrations/20261122000001_search_story_visibility.sql` (search_vector from 20260823000003:14-19); `apps/web/src/lib/search/narrative.ts:73-75` | **Pre-existing existence oracle, not introduced here.** The chapter vector and the RPC match include GM-note prose. When a stemmed or variant term matches only inside a GM note, `playerSafeChapterSnippets` finds no literal match in the notes, so it does not return null. The player then gets a chapter hit with a neutral 200-char lead-in from the stripped prose. `chapter-search/route.ts:15` also returns `turnNumber` and `hitCount` for that hit. The text of the GM note never reaches a player; only the fact that the term occurs there leaks. Draft slice 7 (`draft-migrations/20261124000007_search_without_gm_notes.sql`) fixes this in the database. | owner-decision (schedule slice 7) |
| F2 | `apps/web/src/lib/engine/search.ts:80-81`; RPC entity branch | **Pre-existing.** Entity rows pass the RPC `ts_headline(entities.data #>> '{}')` to every member, players included, with no player filter. If entity `data` holds GM-only fields, a player can read them through the snippet. Slice 7 does not change this. The sibling change player-privacy-and-profiles owns it. | owner-decision (sibling change) |
| F3 | `apps/web/src/app/api/stories/[storyId]/chapter-search/route.ts:13` | The route has no app-level membership check; the `search_story` RPC is the only non-member guard. That is acceptable: the RPC raises before any service-role read, and `search.test.ts:94-99` asserts that no chapter read happens for a non-member. The page (`search/page.tsx`) also gates on `getStory`. As cheap defence in depth, an `assertMember`/`holdsRole` check before `searchStory` in the route (or inside `searchStory`) would mean a future RPC regression cannot open the service read. | fix-now (low priority, optional) |
| F4 | `apps/web/src/lib/ai/spend-actions.ts:72` | `storyId` is checked only for being non-empty, not validated as a uuid. This is safe: `isOwner` filters it as a value, and a non-owner or junk id returns "Only the story owner can set its cap." before the write. A `z.string().uuid()` check would be tidier. | fix-now (nit) |
| F5 | `apps/web/src/lib/ai/spend-actions.ts:66` | `saveStorySpendCapAction` has no callers in `apps/web/src` apart from its test, so no UI sets a story cap yet. The fix is correct but cannot be exercised by an owner in the app. | owner-decision (is a story-settings form wanted?) |
| F6 | `apps/web/src/app/settings/spending/page.tsx:9-10` | Stale comment: "the owner or GM sets them from story settings." The action is owner-only. | fix-now (nit) |
| F7 | `apps/web/src/app/settings/spending/page.tsx:19-25` | The `user_preferences` read error is ignored, so a failed read shows the default cap as if the user had none. This is pre-existing, the read is own-row and runs on the session client, and nothing leaks. | fix-now (nit) |
| F8 | `apps/web/src/lib/ai/spend-actions.test.ts` | The tests cover owner save, refusal of gm/player/spectator/non-member with no write, and write failure. They do not cover input validation (negative, above 100000, more than 2 decimals, '' stores null) or `isOwner` throwing (which should give the generic error with no write). The code handles all of these correctly by reading. | fix-now (test gap) |
| F9 | `apps/web/src/lib/engine/search.test.ts:107-112` | The title says "a player never gets a hidden chapter or GM notes", but the test only asserts that the `hidden_at` filter is applied and that an empty read drops the chapter. The GM-note claim is covered by separate tests at :131 and :138. | fix-now (rename, nit) |
| F10 | `apps/web/src/lib/engine/universes.ts:412` (comment) | **Pre-existing.** The comment says "owned or public", but `universes_select` (20260824000002:71) also admits universes of stories the user is a member of. The comment is wrong; the access itself is fine. | fix-now (nit) |

## Check 1: search

- **Cross-story or hidden chapters: not possible.** The RPC (session, membership-checked) and the service read use the same `storyId`. The ids come only from RPC rows of kind `chapter`. The service read re-applies `.eq('story_id', storyId)`, `.in('id', ids)` and null `hidden_at`, `archived_at` and `rolled_back_at` (`search.ts:73-75`), and chapters missing from that read are dropped (`:83`). A caller cannot inject ids.
- **isGM is server-derived at both call sites:** `chapter-search/route.ts:13` (`holdsRole(storyId, user.id, ['owner','gm'])`, with user from `requireUserForApi`) and `search/page.tsx:50` (holdsRole). `searchStory` defaults to non-GM (`search.ts:54`).
- **Player snippets come from note-stripped prose.** `playerSafeChapterSnippets` works on `narrativeSearchText` (built on `extractGmNotes(...).cleanedProse`) or on the summary, and players get `snippet: ''`, so they never see the RPC headline for a chapter (`search.ts:84-92`).
- **The RPC itself:** it excludes hidden, archived and rolled-back chapters. It does return GM-note text in the chapter `snippet` (`ts_headline(coalesce(summary, prose))`), and the app discards that for players. It matches on GM-note text (F1). The entity snippet is unfiltered (F2).
- **Non-member guard:** the route relies on the RPC only; the page also uses `getStory`. Judged acceptable, with the optional hardening in F3.

## Check 2: spending page

- Usage is read with the service role, filtered `.eq('user_id', user.id)` where `user` comes from `requireUser()` (`page.tsx:13,21`). There is no other filter input and no other table, so nothing beyond the caller's own rows is exposed.
- A read error renders "Could not load your spending. Try again shortly." with no `$0.00` and no error text (`page.tsx:39-42`). Confirmed by `page.test.tsx:47-52`, and `page.test.tsx:44` asserts the exact `user_id` filter.

## Check 3: story spend cap

- The flow is `requireUser()` then `isOwner(storyId, user.id)` (a service-role `story_members` read with role='owner') and only then the service-role update (`spend-actions.ts:70-95`). A failed membership read returns the generic error.
- **Story id swap:** the same `storyId` goes to both the owner check and `.eq('id', storyId)`, so a caller cannot check against one story and write another.
- **Input:** `capSchema` trims; '' stores null (clears the cap); otherwise the regex `^\d+(\.\d{1,2})?$` blocks negatives, exponent notation, NaN and Infinity, then min 0 and max 100000 apply. Parsing happens before any database access.
- **Update scope:** only `{ spend_cap_usd }`.
- **Intent (owner-decision to confirm):** the old `stories_update` policy used `is_story_owner` (20260812000001), so it was owner-only and never GM. The build plan's role table (`STORYFORGE_BUILD_PLAN.md:377-378`) gives the Owner "keys, billing" and does not list billing for the GM. Design slice 8 keeps the owner-only meaning (`can_read_private_story(id) and owner_id = auth.uid()`). Owner-only therefore matches the plan. The old "owner and GM" comment was wrong. Allowing GMs would be a new owner decision.
- **Edit to read-only `src/lib/ai/spend-actions.ts`:** the git diff shows only the new imports, the doc comment and the body of `saveStorySpendCapAction`. `saveUserSpendCapAction` is unchanged. The other modified files under `src/lib/ai/` (`roles.ts`, `roles.test.ts`, `performance-profiles.ts`) have modification times of 12:58-12:59 AM, before the builder's work, so they are not part of this fix. The edit is confined.

## Check 4: other session-client accesses (local DB state: 20261124000001 applied, table policies not yet replaced)

| Call site | Table / policy | Verdict |
|---|---|---|
| `apps/web/src/app/stories/[storyId]/creator-panel-data.ts:80` | `creator_polls`; `creator_polls_select ... using (can_read_creator_data(story_id, creator_id))`. The helper is granted to authenticated and service_role (20261123000014:75,81), and select is granted on the table (:84). | Fine |
| `apps/web/src/lib/engine/stories.ts:288` | `universes`; `universes_select` (20260824000002:71): `is_public or owner_id = auth.uid() or is_story_member_for_universe(id)`. The helper is security definer and granted to authenticated (:66-67), with no later redefinition or revoke. | Fine |
| `apps/web/src/lib/engine/marketplace.ts:40` | `universes`, same policy | Fine |
| `apps/web/src/lib/engine/universes.ts:412` | `universes` joined with `universe_versions!inner`; `universe_versions_select` (20260824000002:80) has the same shape and the same granted helper | Fine (comment nit F10) |

These verdicts come from reading the migrations; nothing was run against the database. The builder's "possibly broken" note on creator-panel-data is resolved: the helper is granted.

## Check 5: tests and engine rules

- The tests do what they claim, except for the naming nit in F9 and the gaps in F8. `search.test.ts`: the session-client `from()` throws and counts reads (asserted 0 at :104); a non-member produces no chapter read (:98); the exact service-read chain is asserted (:116-119). `spend-actions.test.ts`: the session client throws, and non-owners produce no update. `page.test.tsx`: the user filter and the error state are asserted.
- There are no genre, universe or media-type conditionals in the changed code.

## Checks run (from apps/web)

`npx vitest run src/lib/engine src/lib/ai src/app/settings "src/app/api/stories/[storyId]"`, exit 0:
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  91 passed (91)
      Tests  1524 passed | 1 skipped (1525)
   Start at  03:51:23
   Duration  3.25s (transform 6.67s, setup 0ms, import 15.56s, tests 10.12s, environment 8ms)
```

`npm run typecheck`, exit 0:
```
> web@0.1.0 typecheck
> tsc --noEmit
```

Not run, per the brief: the full suite, the build, and any database or live verification. The behaviour was confirmed by reading and through mocked clients only.
