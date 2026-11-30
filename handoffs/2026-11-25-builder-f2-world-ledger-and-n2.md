# Handoff: hide world_ledger from members (draft slice 8) and remove a dead check

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The premise review (finding F2 in `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md`) found that members can select the whole `stories` row. `world_ledger.premise` holds GM-private text (private triggers, hook gates). The owner approved hiding `world_ledger` from signed-in users in the same draft migration that already hides `turn_config`. Nothing is applied to any database in this job.

## Read

- `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md` (F2, and the RLS section).
- `handoffs/2026-11-25-done-premise-fixes-review.md` (N2, line 148).
- `openspec/changes/database-privacy-hardening/draft-migrations/20261124000008_stories_select_and_turn_config.sql`
- `openspec/changes/database-privacy-hardening/tasks.md` section 8, plus `design.md`, `proposal.md` and the spec files under `specs/` wherever they describe slice 8 or `turn_config`.
- `apps/web/src/lib/engine/public-premise.ts` (the member-safe allowlist reader).

## In scope

1. **Draft migration** `20261124000008_stories_select_and_turn_config.sql`: add `'world_ledger'` to the excluded column array in the grant loop, so it reads `array['turn_config', 'world_ledger']`. Update the header comment to say members lose `world_ledger` too and why: GM-private premise triggers and hook gates. Check whether any database function reads `world_ledger`; grep `supabase/migrations/` for it. For each one, say in the comment whether it is security definer, as the comment already does for `turn_config`. Keep the file's existing line endings.
2. **Draft test** under `draft-migrations/tests/`, if a slice 8 test exists there: add the assertion that selecting `world_ledger` as `authenticated` raises 42501. If no slice 8 test exists, note that in the done note and change only tasks.md.
3. **tasks.md section 8:**
   - Extend 8.2 and 8.3 to cover `world_ledger`.
   - Add a new task before 8.1, named "move world_ledger reads off the session client". It lists every app read of `stories.world_ledger` with file:line and says which client each uses today: session (cookie) client or service role.
   - For each session-client read, name the replacement. Either it is a service-role read after the existing server-side membership or GM check, with members only ever receiving `publicPremise(...)` output; or the read is not needed.
   - Start from `apps/web/src/lib/engine/stories.ts:137` (the column list), `turns.ts:1398`, `chapter-revision.ts:105`, `premise-edit.ts`, `premise.ts` and `apps/web/src/app/stories/[storyId]/world/page.tsx`. Grep for more: `world_ledger`, `worldLedger`, `select('*')` on `stories`, and the column-list constant's users.
   - Do NOT change app code for this; it is a task list for the later build.
4. **Spec text:** where `design.md`, `proposal.md` or the spec files say only `turn_config` is hidden, add `world_ledger`. If a requirement covers the column revoke, add a scenario for `world_ledger`. Scenarios use exactly four hashtags (`#### Scenario:`).
5. **N2:** in `apps/web/src/lib/engine/premise-edit.ts`, delete the dead line `if (submitted === stored) continue;` (about line 123, just before `const checked = section.safeParse(submitted);`).
   - It can never be true there. In the `original` branch, `submitted !== shown` and `stored === shown`. The `else` branch already continued on equality.
   - Change nothing else in that file.

## Out of scope

- Applying any migration, running any SQL, or touching `supabase/migrations/`.
- App code other than the one N2 line.
- F5 and N1 (the owner is deciding those separately).
- No build, database, git (including stash), network or real model calls. Do not restart any process.

## Acceptance checks

Run these and paste the real output:
- From `apps/web`, in PowerShell: `npx vitest run src/lib/engine/premise-edit.test.ts src/app/stories/[storyId]/world/premise-visibility.test.ts`, then `npm run typecheck`.
- From the project root: `openspec validate database-privacy-hardening`.

## Return

Write the done note at `handoffs/2026-11-25-done-f2-world-ledger-and-n2.md`. It covers:
- what changed, with files;
- the full reader inventory: file:line, client, replacement;
- any database function that reads `world_ledger`;
- the check output;
- anything skipped.

If blocked, write the blocker there and stop.
