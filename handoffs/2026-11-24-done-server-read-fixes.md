# Done: slice 3 server read fixes (database-privacy-hardening)

## Root cause and change per fix (all three confirmed broken by reading)
Note: the plan cites `lib/engine/search.ts` (the task text said `lib/search/search.ts`, which does not exist).

1. **Search** `apps/web/src/lib/engine/search.ts` (chapters read, was ~line 70): after the `search_story` RPC (session client, needs `auth.uid()`, raises "not a member" for non-members), chapters were read with the session client against `chapters_select`, which calls a revoked helper (42501). Now read with `createServiceRoleClient()`, scoped to story id and returned ids, same `hidden_at`/`archived_at`/`rolled_back_at` filters. `isGM` still comes from the server callers (`holdsRole` on the session user; route and page). GM-note stripping and player-safe snippets unchanged.
2. **Spending page** `apps/web/src/app/settings/spending/page.tsx`: session read of `usage_log` hit `usage_log_select` (revoked helper) and the error was dropped, so spent showed $0. Now the service role reads `usage_log` filtered by `user.id` from `requireUser()` (own rows only; no widening), and a read error renders "Could not load your spending" instead of $0.00.
3. **Story spend cap** `apps/web/src/lib/ai/spend-actions.ts` (`saveStorySpendCapAction`): session update of `stories` hit `stories_update` (`is_story_owner`, revoked). Now `isOwner(storyId, user.id)` (service-role membership read) must be true, then the service role updates `stories.spend_cap_usd`. Owner only (matches the owner-only policy and task 3.3). The old file comment said "owner and GM"; that was never what the policy enforced, so GM is refused. A membership read failure returns the generic error. Scope note: this edits one file under `src/lib/ai/`, which the brief marks read-only, but fix 3 requires it; nothing else there touched. The per-user cap action is unchanged (session client, `user_preferences`).

## Tests
- `src/lib/engine/search.test.ts`: mock moved to service role for chapters; new tests: chapters never read through session client, non-member gets nothing and no chapter read, hidden filter applied/hidden chapter returns no chapter hit; existing GM-note stripping tests still pass.
- `src/lib/ai/spend-actions.test.ts` (new): owner saves via service role; gm, player, spectator and non-member refused with no write; write failure reported.
- `src/app/settings/spending/page.test.tsx` (new): sums only the session user's rows (filter asserted); read failure shows an error state, not $0.00.

## Checks (apps/web)
- `npx vitest run`: Test Files 205 passed (205); Tests 2617 passed | 1 skipped (2618).
- `npm run typecheck`: exit clean, no errors.

## Other session-client accesses (not fixed; task 3.4 grep)
`createClient()` call sites in `apps/web/src` (non-test): no remaining session-client read of `chapters`, `stories`, `usage_log`, `chapter_images` or `chapter_videos`. Others, by file:line:
- `app/stories/[storyId]/creator-panel-data.ts:80` reads `creator_polls` (policy `can_read_creator_data`, a helper; verify it is executable by `authenticated`). Possibly broken, unverified.
- `lib/engine/stories.ts:288` reads `universes` (`universes_select`, 20260817000001). Likely fine unless that policy uses a revoked helper; not checked.
- `lib/engine/marketplace.ts:40` and `lib/engine/universes.ts:412` read `universes` similarly; same caveat.
- `lib/realtime/presence.ts:52,119` browser realtime on `submissions` (design live bug 5): not wired, owner question Q2.
- RPCs under session (fine by design, use auth.uid()): `invites.ts:225`, `marketplace.ts:67`, `ownership-transfer.ts:25`, `private-universe.ts:21`, `stories.ts` create_story, `membership.ts:242` leave_story.
- Own-row or auth only (not story-scoped): `auth.ts`, `auth-actions.ts`, `sign-in/actions.ts`, `auth/callback/route.ts`, `appearance/*`, `turn-prefs/*`, `spend-actions.ts:53` (user_preferences), `settings/spending/page.tsx:14` (user_preferences), `account-deletion-actions.ts:49`, `jobs-status-bar.tsx:74` (browser client).

## Not verified live
Nothing run against a database or browser; behaviour proven with mocked clients only. Did not run `npm run build`. Tasks 3.1-3.4 ticked in `openspec/changes/database-privacy-hardening/tasks.md`.
