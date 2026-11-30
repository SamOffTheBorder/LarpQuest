# Handoff: review F2 (`world_ledger` hidden in draft slice 8) and the N2 cleanup

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Brief: `handoffs/2026-11-25-builder-f2-world-ledger-and-n2.md`.
- Done note: `handoffs/2026-11-25-done-f2-world-ledger-and-n2.md`.
- Finding F2 in `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md`.

## Files

- `openspec/changes/database-privacy-hardening/draft-migrations/20261124000008_stories_select_and_turn_config.sql`
- In `openspec/changes/database-privacy-hardening/`: `tasks.md` (section 8, new task 8.0), `proposal.md`, `design.md` and `specs/database-privacy/spec.md`.
- `apps/web/src/lib/engine/premise-edit.ts` (N2: one line deleted).

## Standard

Once slice 8 is applied:
- a signed-in member cannot read `stories.world_ledger` or `stories.turn_config` through the session client;
- nothing that works today breaks;
- task 8.0 is a correct, complete inventory for the later build.

## Questions

1. The builder says every app read of `stories.world_ledger` already uses the service role, and that no session-client `select('*')` on `stories` exists. Verify this independently. Grep `world_ledger`, `worldLedger`, `.from('stories')` and the column-list constants, and check which client each call site holds. Any miss is fix-now.
2. Is anything else broken by a column-level revoke? Check for each of these:
   - a `select` with no column list, or `select('*')`, on `stories` from the session client;
   - a security-invoker SQL function, view or RLS policy that reads `stories.*`, a `stories%rowtype` or either revoked column;
   - a Realtime `postgres_changes` subscription on `stories`;
   - an `.insert(...).select()` or `.update(...).select()` that returns the whole row.
3. The builder says `apply_world_advisor_edit` and `apply_gm_canon_edit` are security definer and are the only functions that read `world_ledger`. Confirm this against `supabase/migrations/`, and check that each function's `search_path` is pinned.
4. `getStory` returns the raw `worldLedger` to member-facing server code. Does any page or server action pass it to a client component or a member-visible response today? If so, that is a live leak and fix-now. Is the 8.0 guard wording enough for the later build?
5. Is the spec's new `#### Scenario: world_ledger refused` well-formed? Do the proposal, design and tasks agree with each other?
6. N2: is only the dead line gone, with behaviour unchanged? Were the line endings kept: CRLF for `premise-edit.ts` and `tasks.md`, LF for the draft SQL?

## Rules

- No build, database, git (not even read-only git), network, real model or agy calls.
- Never open `HunterXHunterLarp/` or any vault.
- Review only; do not edit the files under review.
- Run vitest in PowerShell.

## Return

Write the review at `handoffs/2026-11-25-done-f2-world-ledger-and-n2-review.md`. It contains:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.
