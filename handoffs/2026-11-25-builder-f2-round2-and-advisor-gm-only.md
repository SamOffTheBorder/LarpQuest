# Handoff: F2 round 2 text fixes, and limit the World Advisor to owner and GM

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The Opus review of F2 (`handoffs/2026-11-25-done-f2-world-ledger-and-n2-review.md`) approved the draft SQL, the spec scenario and N2. It asked for text fixes in the change documents. It also found a live leak that existed before this work: any member, players included, can ask the World Advisor a question. The model gets the whole `world_ledger`, including the premise's GM-private triggers and hook gates, and the answer is shown to the asker.

**Manager decision (option B from the review):** limit asking the World Advisor to the owner and GMs. This is the smallest change that is certain to close the leak. The advisor's system prompt already calls it a "senior GM assistant", and stored answers are already GM-only. Giving players a filtered advisor (option A) is not part of this job.

## Read

- The review: `handoffs/2026-11-25-done-f2-world-ledger-and-n2-review.md`. Read all of it.
- The first brief and your earlier done note: `handoffs/2026-11-25-builder-f2-world-ledger-and-n2.md` and `handoffs/2026-11-25-done-f2-world-ledger-and-n2.md`.
- Part A: `openspec/changes/database-privacy-hardening/tasks.md`, `proposal.md`, `design.md` and `draft-migrations/20261124000008_stories_select_and_turn_config.sql`.
- Part B:
  - `apps/web/src/app/stories/[storyId]/world/actions.ts`, `actions.test.ts`, `world-advisor-panel.tsx` and `page.tsx`;
  - `apps/web/src/lib/engine/world-advisor.ts` and `world-advisor-visibility.test.ts`;
  - `apps/web/src/lib/engine/membership.ts` (`requireRole`);
  - `apps/web/src/lib/engine/chapter-revision.ts:76`, which shows the existing pattern: `requireRole(storyId, userId, ['owner', 'gm'])`.

## Part A: text fixes (review findings 1a, 2, 3, 4, 5)

1. **`tasks.md:68` (finding 1a).**
   - List the World Advisor as a consumer that members could reach. Say it is closed by part B of this job: asking is owner and GM only.
   - Correct the source of `context.ts:276`. `assembleContext` is fed by `turns.ts:1533` (the narrator) and `chapter-revision.ts:152` (owner or GM only), not by `getStory`.
2. **`tasks.md:62` (finding 2).**
   - Name the existing guard: `app/stories/[storyId]/turn-panel-story.ts` with `turn-panel-story.test.ts`, used at `page.tsx:148`.
   - Say what is still missing, for example a test that no `'use client'` component takes a `Story`-typed prop.
   - Mention the advisor path and its closure.
3. **SQL header, `20261124000008_stories_select_and_turn_config.sql:25-28` (finding 3).** Use this wording: the only functions that name `world_ledger` are `apply_world_advisor_edit` and `apply_gm_canon_edit`. Other functions that read or return the whole row are also security definer: the `create_story` variants, `upgrade_story_universe_version`, `pin_first_universe_for_story` and `set_story_resolution`. Check each claim against `supabase/migrations/` before writing it. The file is LF; keep it LF.
4. **`tasks.md:65` (finding 4).** The `premise-edit.ts` service client is at :93. The write is at :134, with `.from` at :133. Confirm these numbers in the file before writing them.
5. **`proposal.md:7`, and `design.md:111` with its reader list at :117-127 (finding 5).** Where these say only `turn_config` is exposed, add `world_ledger`.

Do not edit your earlier done note; it is a record. Keep each file's line endings: `tasks.md` is CRLF, and `proposal.md`, `design.md` and the SQL are LF.

## Part B: World Advisor, owner and GM only (finding 1b)

1. **`world-advisor.ts` `askWorldAdvisor` (about :157):** replace the `assertMember` check with `requireRole(storyId, userId, ['owner', 'gm'])`. It must run before `getStory` or any model call, so a refused caller costs no tokens and writes no `usage_log` row.
2. **`world/actions.ts` `askWorldAdvisorAction` (about :44-56):** keep `requireUser()`. A refused role must come back as a normal error state, the way this file handles other errors, not as an unhandled throw.
3. **`world-advisor-panel.tsx`:**
   - Render the ask form only when `isGM`.
   - If nothing else in the panel is meant for players, do not render the panel for them at all. Check `world/page.tsx` to see how the panel is mounted and what `isGM` means there.
   - Report what a player now sees in the done note.
4. Grep for every other caller of `askWorldAdvisor` or `askWorldAdvisorAction`. List them in the done note, and say whether each now goes through the role check.
5. **Tests:**
   - A player calling `askWorldAdvisor` is refused, with no `getStory` and no model call.
   - A GM and an owner still succeed.
   - The action returns an error state for a player.

   Extend the existing `world-advisor-visibility.test.ts` and `actions.test.ts` where that fits. Do not weaken or delete any existing assertion. If an existing test expects a player to get an answer, change only that expectation, and name the test in the done note.

## Out of scope

- Option A (a filtered advisor for players), the other ledger keys, and the stored-answers code, which is already GM-only.
- Applying any migration, running SQL, or touching `supabase/migrations/`.
- No build, database, git (including stash and read-only commands), network or real model calls. Do not restart any process.

## Acceptance checks

From `apps/web`, in PowerShell, run these and paste the real output:
- `npx vitest run src/lib/engine/world-advisor.test.ts src/lib/engine/world-advisor-visibility.test.ts "src/app/stories/[storyId]/world/actions.test.ts" src/lib/engine/premise-edit.test.ts "src/app/stories/[storyId]/turn-panel-story.test.ts"`
- `npm run typecheck`

Also report the line-ending counts, by byte read, for every file you changed.

## Return

Write the done note at `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only.md`. It covers:
- each fix with file and line;
- the root cause of the advisor leak, in one line;
- what a player sees now;
- the callers list;
- any existing test that changed;
- the check output;
- anything skipped.

If blocked, write the blocker there and stop.
