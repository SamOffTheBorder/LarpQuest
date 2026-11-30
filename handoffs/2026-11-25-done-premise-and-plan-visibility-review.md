# Review: premise and plan visibility (2026-11-25)

Reviewer: Claude Opus 5.5 (subagent). Author: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-premise-and-plan-visibility.md`.

## Verdict: REQUEST CHANGES

The new code is sound. The allowlist reader is correct, the editor's auth and merge are correct, and the Next.js conventions are right. One fix is needed before members can rely on "GM text stays private" (F1). F1 was not introduced by this change, but it sits on the page this change edits and makes the new premise blurb moot as a privacy boundary. The builder's RLS finding is real in design but is **not exploitable today**. It becomes live when database-privacy-hardening slice 8 is applied, unless that draft is amended (F2).

## Checks run

PowerShell, from `apps/web`:

```
npx vitest run premise-visibility public-premise premise-edit "world/actions"
 Test Files  4 passed (4)
      Tests  14 passed (14)
   Duration  429ms
```

No build, database, git writes or model calls.

## Findings (ranked)

### F1. HIGH, fix-now (pre-existing, not introduced here): the full `world_ledger` is sent to every member's browser

- `apps/web/src/app/stories/[storyId]/page.tsx:145-147` passes `story={story}` to `TurnPanel`.
- `apps/web/src/app/stories/[storyId]/turn-panel.tsx:1` is `'use client'`, and its `story: Story` prop (line 52) is serialized into the RSC payload.
- `Story.worldLedger` (`apps/web/src/lib/engine/stories.ts:72`, filled at :123) is the raw ledger, including every cast `privateTrigger` and every hook `gate` written by `approvePremise` (`lib/engine/premise.ts:498`).
- So any member, players included, can read the GM-private triggers and gates in view-source or the network tab of the story main page. No direct Supabase call is needed. `TurnPanel` never reads `worldLedger` (a grep finds no use in any `.tsx` beyond the two new `publicPremise` calls).
- The `turn_config` arc plan does not leak this way: `Story` keeps only derived `turn_config` fields.
- **Fix:** pass `TurnPanel` a narrowed object without `worldLedger`, for example `{ ...story, worldLedger: {} }` or a `Pick` of the fields it uses, and narrow its prop type to match so it cannot come back. Add a test asserting the props given to `TurnPanel` carry no ledger. This is one line in a file this change already edits.

### F2. HIGH (latent), owner-decision: RLS on `stories` exposes `world_ledger` and `turn_config` by design. Today it is blocked only by a revoked helper.

The builder is right that the policy grants the whole row. The builder is wrong that a player can exploit it today.

- Policy: `supabase/migrations/20260812000001_stories_and_members.sql:74-75`, `stories_select ... using (is_story_member(id))`. It is row-level only. No migration adds a column grant or revoke on `stories`.
- Why it is not exploitable today: `supabase/migrations/20260813000001_harden_helper_functions.sql:28` revokes EXECUTE on `is_story_member` from `authenticated`. A plain RLS `USING` clause runs as the querying role, so a session-client `select` on `stories` fails with 42501 instead of returning rows. That behaviour is documented in `20260824000002_fix_create_story_overload_and_marketplace_rls.sql:22-48` and in the privacy plan (`handoffs/2026-11-24-done-database-privacy-hardening-plan.md`, root cause).
- Why it becomes live: the drafted `openspec/changes/database-privacy-hardening/draft-migrations/20261124000008_stories_select_and_turn_config.sql` changes `stories_select` to the granted `can_read_story` (lines 23-26), and its column grant (lines 49-64) excludes only `turn_config`. From then on, every member could `select('world_ledger')` and read the triggers and hook gates.
  - The `turn_config` part is already handled by that draft: the arc plan, beats, revision notes and `arc_plan_draft` are dropped from the grant, and slice 9 adds the manager store.
- Severity: high once slice 8 lands. Today the risk is nil through RLS, but F1 already leaks the same data.
- **Recommended direction (owner):**
  1. **Amend slice 8:** add `world_ledger` to the excluded-column array (line 58, `array['turn_config', 'world_ledger']`). Every app read of `world_ledger` already uses the service role (`stories.ts`, `turns.ts:1398`, `chapter-revision.ts:105`, `premise-edit.ts`), and both ledger RPCs are security definer. Cheapest and complete. Preferred.
  2. Also, for defence in depth: strip `privateTrigger` and hook `gate` in `resolveLedger` at approve time (`premise.ts:451-462`), plus a backfill over existing ledgers. Armed beats already hold the triggers (`premise.ts:535-541`), and `seedStarterArcPlan` uses the in-memory document, not the ledger. One cost: the narrator currently receives the triggers through the full-ledger dump (`lib/engine/context.ts:276`). Confirm that the armed-beat path is enough for the narrator before stripping. The backfill rewrites existing data, so it needs owner approval.
  3. A GM-only table for triggers is the heaviest option. It is not needed if (1) is applied.

### F3. MEDIUM, fix-now: the premise editor can overwrite a concurrent canon edit (lost update)

- `apps/web/src/lib/engine/premise-edit.ts:51-78` reads `world_ledger`, merges in JS, and writes the whole ledger back, with no lock and no version check.
- The other two `world_ledger` writers take `select ... for update` inside an RPC: `20260906000002_world_advisor.sql:83-86` and `20260907000001_gm_canon_edit.sql:117-120`. If a World Advisor apply or a GM canon edit commits between the editor's select and update, the editor silently erases it. The audit row in `world_advisor_requests.after_ledger` survives, so the edit is recoverable but not reapplied.
- Likelihood is low (owner/GM-only writers, usually one person), but the failure is silent.
- **Fix without a migration:** select `world_ledger, updated_at`, then update with `.eq('updated_at', readUpdatedAt).select('id')`. Treat 0 rows as a conflict ("The story changed; reload and try again"), or retry once. `stories.updated_at` is bumped by trigger (`20260812000001:119-121`). Add a test for the conflict path.
- Alternative (owner-decision): a small security-definer RPC that sets `world_ledger->'premise'` keys under `for update`. That needs a migration.

### F4. LOW, fix-now: editor prefill can delete or block sections it could not read

- `apps/web/src/app/stories/[storyId]/world/page.tsx:73-81` prefills the editor from `publicPremise`, which drops a section that is not a string or is over 20,000 characters (`public-premise.ts:29`). That box shows empty, and saving any other box deletes that section (`premise-edit.ts:68-72`).
- Separately, generated sections have no length cap (`premise-schema.ts`, `section(z.string().trim().min(1))`). A stored section over 8,000 characters makes every save fail validation (`premise-edit.ts:22`) until the GM trims it, and `maxLength={8000}` on the textarea does not truncate a longer `defaultValue`.
- **Fix:** prefill the GM-only editor from the raw ledger strings (strings only, no length filter), and either only write keys whose submitted value differs from the prefill, or raise the cap to match the reader. Unlikely in practice; a small change.

### F5. LOW, owner-decision: premise edits have no audit trail

GM canon edits and advisor applies record `before_ledger` and `after_ledger` in `world_advisor_requests`. Premise edits write nothing. The narrator reads the ledger, so these edits change narration. The builder is right that rule 3 (`entity_history`) covers entity state, not story config, so no project rule is broken. Whether premise edits should leave a before/after record like canon edits do is the owner's call.

### F6. NIT

- `premise-card.tsx:56` uses `key={member.name}`. Duplicate cast names give a React key warning. Use the index or `name + index`.
- The diff of `app/stories/[storyId]/page.tsx` also carries unrelated dice and illustration changes (`getStoryDiceEnabled`, `illustratorNote`) from other in-flight work. They are not this builder's, so judge them in their own review.

## Answers to the brief's questions

1. **Allowlist reader.** Correct. `publicPremise` (`lib/engine/public-premise.ts:50-79`) reads each allowlisted key through Zod and builds the output field by field. Cast items are re-built from `{name, description}` only. Hooks, `privateTrigger`, unknown keys, non-object or array premises, and legacy shapes (bare-string hooks, missing fields, non-string sections) all fall out or return null. No path through it reaches GM text. The leak is around it, not through it (F1, F2). One caveat: cast `description` is shown to all members. It is public by schema, but the builder's owner question 1 stands.
2. **Editor.**
   - Auth: correct and server-side in the engine. `requireRole(storyId, userId, ['owner','gm'])` runs before parsing or any read (`premise-edit.ts:43`), and the action calls `requireUser()` first (`world/actions.ts:248`). A client-supplied bound `storyId` is safe because the role check is per story.
   - Merge: keeps the other ledger keys, title, cast and hooks (`premise-edit.ts:67-76`), and the test covers this.
   - Empty box: removes only that key.
   - Race: yes (F3).
   - Narrator: `context.ts:276` dumps the whole ledger as JSON, so edits flow into narration and removed keys simply disappear. Nothing breaks.
3. **Next.js 16.** Correct. `actions.ts` is a `'use server'` module; the action is bound in a client component and used with React 19 `useActionState`; `revalidatePath` covers both pages; page `params` is awaited as a Promise. No `cookies()` or proxy issues.
4. **RLS finding.** Real in policy, not exploitable today, live after slice 8 as drafted (F2). Migrations: `20260812000001_stories_and_members.sql:74-75` (policy), `20260813000001_harden_helper_functions.sql:28` (the revoke that currently blocks it), and the draft `openspec/changes/database-privacy-hardening/draft-migrations/20261124000008_stories_select_and_turn_config.sql:23-64` (re-enables it with `world_ledger` still granted). Recommendation: add `world_ledger` to slice 8's excluded columns. Optionally also strip triggers and gates at approve time, plus a backfill, after confirming narrator needs.

## Required before approval

- F1 (narrow the `TurnPanel` story prop) and F3 (optimistic check on the premise write), each with a test.
- F4 is recommended in the same pass.
- F2 and F5 go to the owner.
