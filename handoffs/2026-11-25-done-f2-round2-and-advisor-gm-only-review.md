# Review: F2 round 2 text fixes and World Advisor owner/GM only

Date: 2026-11-26. Reviewer: Claude Opus subagent. Author under review: Claude Sonnet builder (`handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only.md`). Standard: Manager decision option B (asking the advisor is owner and GM only), round 1 findings 1a, 2, 3, 4 and 5, CLAUDE.md rules 1-8.

## Verdict: APPROVE

Part B closes the leak. `askWorldAdvisor` refuses a non-owner/GM caller on its first statement, before any read, model call or `usage_log` write. No other path gives a player text generated from `world_ledger`. Part A resolves round 1 findings 1a, 2, 3, 4 and 5 as the files stood when the builder wrote them. The findings below are small text and test fixes and do not block. A parallel build (F5, premise edit history) has since moved some of the cited lines and added two database functions. Those are recorded as drift notes, not as findings against this fix.

## Findings (ranked)

1. **Low, fix-now (text). The builder's own Part B edit made a line reference stale.** `tasks.md:62`, `tasks.md:68` and `design.md:128` cite `world-advisor.ts:177` as the line that consumes `story.worldLedger`. It is now `world-advisor.ts:180`. Part B replaced the one-line `assertMember` with a three-line comment plus `requireRole` (:158-161), which added 3 lines. `world-advisor.ts` was saved at 23:47:55 and `tasks.md` at 23:48:26, so the stale number came from this fix, not from F5. Fold it into the next text pass.
2. **Low, fix-now (test precision, optional).** `world-advisor-visibility.test.ts:113` uses an unspecific `rejects.toThrow()`. The test is still sound. The question `'what happened?'` is valid, so `requireRole` is the only statement before `getStory` that can throw. `getStoryCalls === 0` at :114 would fail if the check moved after `getStory`. A missing check would fail too, because nothing would throw. Tightening it to `.rejects.toThrow('Only an owner or GM')` would pin the cause.
3. **Nit, owner-decision (UX only).** The refusal text that reaches a non-GM is the raw `InsufficientRoleError` message (`membership.ts:129`), passed through by `messageFor` in `world/actions.ts`. It contains the caller's own user id, the story id and the allowed role names. It has no ledger content and no stack trace. `actions.test.ts:61` uses a friendly message (`'Only an owner or GM can do this.'`) that the real code never produces, so the test proves only that the message is passed through unchanged. Players never see the panel, so only a hand-crafted action call reaches this text. The options are to accept it as is, or to map `InsufficientRoleError` to a friendly message in `messageFor`.

## Drift notes (F5; not findings against this fix)

F5 wrote `supabase/migrations/20261125000010_story_plan_edits.sql` at 2026-11-26 00:00:41. It also saved `premise-edit.ts` at 00:00:59, `world/page.tsx` at 00:03:07 and `premise-edit.test.ts` at 00:03:40. All of these are after round 2's Part A writes at 2026-11-25 23:48:26.

- **`premise-edit.ts`:**
  - The service client is now :96, `.from('stories')` is :98 and the read `.select('world_ledger, updated_at')` is :99.
  - The write is now the RPC `apply_premise_edit` at :135. There is no longer a direct `.from('stories').update`.
  - Round 1 verified :93, :96, :133 and :134 against the file before F5, so the builder's numbers were correct when written.
  - Refresh `tasks.md:65` and the `premise-edit.ts:96` entry in `design.md:128`.
- **`world/page.tsx`:** the cited `publicPremise` line :39 is now :41, and the cited `rawPremiseSections` line :76 is now :80. These are cited at `tasks.md:62`, `tasks.md:67` and `design.md:128`.
- **SQL header (`20261124000008...sql:23-30`):**
  - The sentence "The only functions that name world_ledger are apply_world_advisor_edit ... and apply_gm_canon_edit" is no longer true. F5 added `apply_premise_edit` (:39; reads `world_ledger` at :64, writes it at :88) and `apply_arc_plan_edit` (:106; reads `turn_config` at :134, writes it at :153).
  - Both functions are `security definer`. Execute is revoked from `authenticated` and granted to `service_role` only (:98-99, :163-164).
  - The header's conclusion that the column revoke affects none of them still holds. Only the two lists need the new names: the `world_ledger` list at :26-27 and the `turn_config` list at :23-25. `tasks.md:69` needs the same update.
- **New table `story_plan_edits`.** It stores the premise subtree before and after each edit, which is `world_ledger` content. It is not a player path:
  - the app reader `listStoryPlanEdits` calls `requireRole` owner/GM (`story-plan-history.ts:118`);
  - the page fetches it only when `isGM` (`world/page.tsx:43`) and renders it inside `isGM` (:105).
  - Its RLS policy `story_plan_edits_select` (:29-30) calls `is_story_role`, a revoked helper, so today it fails closed rather than leaking. The database-privacy-hardening change should add this policy to its slice 10 inventory (remaining policy replacements). That belongs to F5's review or the privacy change, not to this fix.
- **Test count.** vitest now reports 27 tests where the builder reported 25. F5 edited `premise-edit.test.ts`.

## Answers to the brief's questions

1. **The role gate.**
   - **Order:** `requireRole(storyId, userId, ['owner', 'gm'])` at `world-advisor.ts:161` is the first statement in `askWorldAdvisor`. It runs before:
     - question validation (:162);
     - `getStory`, `listEntities` and `listLiveChapterProse` (:167-171);
     - `getUniverseVersion` and `buildAdvisorContext` (:178);
     - `resolveStoryApiKey`, `createUsageRecorder`, `createBudgetGuard` and `callStructured` (:190-194);
     - the request insert (:231).

     A refused call therefore costs no tokens and writes no `usage_log` row.
   - **Role names:** `'owner'` and `'gm'` match `StoryRole` (`membership.ts:77`) and the `story_members` check constraint `role in ('owner', 'gm', 'player', 'spectator')` (`20260812000001:28`). Spectators are refused too.
   - **Other paths:**
     - `askWorldAdvisor` and `buildAdvisorContext` have no other callers outside tests.
     - Stored answers: `listWorldAdvisorRequests` returns `[]` to non-GMs without reading the table.
     - `applyWorldAdvisorEdit` calls `requireRole` at :256.
     - The other `world/` actions are owner/GM gated in `world-authoring.ts`.
     - The arc-planner context (`world-authoring.ts:507`) contains no ledger.
     - `schema-actions.ts` sends only `entitySchema`.
     - No API route serialises a `Story`; the voice-lab snapshot route returns only `title`.
     - `story_plan_edits` is GM only (see the drift notes).
     - `context.ts:276` is fed only by the narrator (`turns.ts:1533`) and by owner/GM chapter revision (`chapter-revision.ts:152`, which calls `requireRole` at :76).
   - **Out of scope:** the narrator turning the full ledger into published prose is the accepted design (`tasks.md:63`).
2. **The panel.**
   - `isGM` is computed in the server component at `world/page.tsx:40`: `owner` (from `isOwner`, which checks role `owner`) or member role `gm`. That is the same set as `['owner', 'gm']`, and the owner counts.
   - The server check alone is enough: the action reaches `askWorldAdvisor`, which calls `requireRole` whatever the UI shows.
   - In `world-advisor-panel.tsx:82-90` the hooks run before the `!isGM` early return, so hook order stays stable.
3. **The action.** `messageFor` returns only `error.message`, never a stack. The refusal happens before any read, so the message cannot contain ledger content (finding 3 covers the wording).
4. **Tests.**
   - The `getStory` mock increments `getStoryCalls` (:65) and the `callStructured` mock increments `modelCalls` (:75). Both are reset in `beforeEach` (:106-107), so a call would be recorded.
   - Honouring the role in the `requireRole` mock (:58-60) mirrors `membership.ts:172` and is strictly stronger than the old no-op, so it hides nothing.
   - The context test now sets role `gm` (:128) and still makes the same five assertions.
   - The `listWorldAdvisorRequests` tests use the unchanged `holdsRole` mock.
   - No assertion was weakened.
5. **Part A.**
   - **Line numbers:** these spot checks are correct: `turns.ts:1533`, `chapter-revision.ts:152`, `context.ts:276`, `turns.ts:1398`, `chapter-revision.ts:105`, `premise.ts:498`, `stories.ts:137`, `page.tsx:97` and `page.tsx:148`. The `premise-edit.ts` numbers have drifted (F5; see the drift notes).
   - **SQL header:** the function list matched `supabase/migrations/` when it was written, and F5 has since made it incomplete (see the drift notes).
   - **`world_ledger` naming:** `proposal.md:7` and `:23`, and `design.md:56`, `:111`, `:128`, `:135` and `:360`, now name `world_ledger` alongside `turn_config`. The places that still name only `turn_config` are about `turn_config` itself and are correct as they are: `design.md:117` (the `turn_config` reader list), `:136`, `:141-142`, section 4 at `:277-290`, and `proposal.md:52`.
   - **Finding 2:** `tasks.md:62` names `turn-panel-story.ts`, `turn-panel-story.test.ts` and `page.tsx:148`, and records the missing `'use client'` / `Story` prop test.
   - **Finding 1a:** `tasks.md:68` now correctly names the sources of `context.ts:276`.
6. Checks: see below.

## CLAUDE.md rules 1-8

| Rule | Result |
|---|---|
| 1 | No genre, universe or media conditionals were added. |
| 6 | The advisor still declares role `researcher` and resolves its model as before. |
| 7 | The Zod parsing is unchanged. |
| 8 | Authorised calls still write `usage_log` through `createUsageRecorder`. A refused call makes no model call. |
| 2-5 | Not touched. |

## Checks run (real output)

- **OpenSpec validate:** from the project root, `openspec validate database-privacy-hardening` printed `Change 'database-privacy-hardening' is valid` and exited 0.
- **vitest:** from `apps/web` in PowerShell, `npx vitest run src/lib/engine/world-advisor.test.ts src/lib/engine/world-advisor-visibility.test.ts "src/app/stories/[storyId]/world/actions.test.ts" src/lib/engine/premise-edit.test.ts "src/app/stories/[storyId]/turn-panel-story.test.ts"` printed `Test Files  5 passed (5)` and `Tests  27 passed (27)`, and exited 0.
- **Typecheck:** from `apps/web`, `npm run typecheck` (`tsc --noEmit`) exited 0.
- **Line endings:** counted LF bytes and CR bytes per file. Every file matches the brief and the builder's note.

  | File | LF / CR | Ending |
  |---|---|---|
  | `tasks.md` | 101/101 | CRLF |
  | `proposal.md` | 56/0 | LF |
  | `design.md` | 459/0 | LF |
  | SQL draft | 75/0 | LF |
  | `world-advisor.ts` | 291/291 | CRLF |
  | `world-advisor-visibility.test.ts` | 157/157 | CRLF |
  | `actions.test.ts` | 75/0 | LF |
  | `world-advisor-panel.tsx` | 121/0 | LF |
  | `world/actions.ts` | 269/269 | CRLF |

  `world/actions.ts` was unchanged by this fix (last modified 2026-11-25 02:48, before round 2), so its existing CRLF is correct.
- **Not run, per the rules:** no build, database, SQL, git, network, model or agy calls.
