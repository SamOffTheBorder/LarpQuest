# Review: F2 (`world_ledger` hidden in draft slice 8) and N2

Reviewer: Claude Opus subagent. Author reviewed: Claude Sonnet. Date: 2026-11-25.
Brief: `handoffs/2026-11-25-reviewer-f2-world-ledger-and-n2.md`. Done note reviewed: `handoffs/2026-11-25-done-f2-world-ledger-and-n2.md`.

## Verdict: REQUEST CHANGES

The draft SQL, the spec scenario and N2 are correct, and I approve them as written. Once applied, slice 8 does stop a session-client member from selecting `world_ledger` and `turn_config`, and it breaks nothing that works today.

Task 8.0 is not yet a correct inventory. Line 68 says the World Advisor's use of the ledger is "never returned to members". That is false: any member, including a player, gets an answer generated from the full ledger (finding 1). The required changes are text corrections in `tasks.md`, plus a separate app task to close the live path. Slice 8 does not touch that path, because it runs on the service role.

## Checks run

- I ran vitest from `apps/web` in PowerShell on four files: `src/lib/engine/premise-edit.test.ts`, `src/app/stories/[storyId]/world/premise-visibility.test.ts`, `src/app/stories/[storyId]/turn-panel-story.test.ts` and `src/lib/engine/world-advisor.test.ts`.
  - Output: `Test Files  4 passed (4)`, `Tests  17 passed (17)`, `EXIT=0`.
- Line endings, counted with `tr -cd '\r' | wc -c` against `wc -l`:
  - `premise-edit.ts`: 140 CR in 140 lines, so all CRLF.
  - `tasks.md`: CRLF.
  - The draft SQL, `spec.md`, `proposal.md` and `design.md`: LF.
- Not run, as the brief requires: no git, build, typecheck, database, network or model calls.

## Findings (ranked)

### 1. HIGH, fix-now. Approach is an owner decision. The World Advisor gives any member answers drawn from the full `world_ledger`. This is a pre-existing live path, and task 8.0 records it wrongly.

**How the path works:**
- `app/stories/[storyId]/world/actions.ts:44-56`: `askWorldAdvisorAction` checks only `requireUser()`.
- `lib/engine/world-advisor.ts:157-158`: `askWorldAdvisor` checks only `assertMember`.
- `world-advisor.ts:164-177`: it loads `getStory`, which returns the raw `worldLedger`, and passes it to `buildAdvisorContext`.
- `world-advisor.ts:134`: `buildAdvisorContext` serializes the whole ledger, including `premise` with its GM-private cast triggers and hook gates.
- `world/world-advisor-panel.tsx:96-103`: the form, and the answer that comes back (`state.request`), render for every member. `isGM` gates only the apply buttons (:54, :59).

**The surrounding code hides GM material everywhere else:**
- Chapters go through `stripGmNotes` (`world-advisor.ts:123`).
- Stored answers are GM-only (`world-advisor.ts:92-97`).
- The F1 fix routes members through `publicPremise()`.

The live answer to a player is the remaining gap. A player can simply ask what the premise's private triggers are, and nothing in the system prompt (`:140-153`) tells the model to withhold them.

**Effect on this change:**
- `tasks.md:68` and done-note line 33 both say this consumer is "server-only" and "never returned to members".
- `tasks.md:68` also says `context.ts:276` gets the ledger "from `getStory`". In fact `assembleContext` is fed by `turns.ts:1533` (narrator) and `chapter-revision.ts:152` (owner/GM only, `requireRole` at :76). That half of the line is acceptable by design: narration must honour the triggers. Only the source attribution is wrong.

**Required:**
- (a) Fix-now in `tasks.md:68`: list the advisor as a member-reachable consumer and name its replacement.
- (b) Fix-now: open a separate Builder task to close the path. It needs app code, which this job was told not to touch.

**Approach (owner decision):**
- **A.** For non-GM callers, give the advisor the ledger with `premise` replaced by `publicPremise(...)`. The other top-level keys are written by GM canon edits and advisor applies and may also be GM material. Option A therefore needs a decision on which keys players may see.
- **B.** Limit `askWorldAdvisor` and the panel's form to owner and GM. The system prompt already calls it a "senior GM assistant".
- I recommend B now, as the smallest closure that is certain to be safe. A can follow if the owner wants players to use the advisor.

### 2. LOW, fix-now. The 8.0 guard wording does not mention the existing guard (`tasks.md:62`).

"Add a guard or test that no `Story` object reaches a client component with `worldLedger` set" reads as though no guard exists. One already does:
- `app/stories/[storyId]/turn-panel-story.ts` (a `worldLedger?: never` type plus the `turnPanelStory()` projector) and `turn-panel-story.test.ts`;
- it is used at `page.tsx:148`, which is the only place a whole `Story` was ever passed to a client component.

The sentence should name that guard and say what is still missing, for example a test that no `'use client'` component takes a `Story`-typed prop. It should also add the advisor path from finding 1.

### 3. LOW, fix-now. "Only functions that read `world_ledger`" is inaccurate (SQL header `20261124000008_stories_select_and_turn_config.sql:25-28`; done-note lines 15-20).

`apply_world_advisor_edit` and `apply_gm_canon_edit` are the only functions that name the column. Other functions read or return the whole row:
- the `create_story` variants;
- `upgrade_story_universe_version`;
- `pin_first_universe_for_story`;
- `set_story_resolution` (`select * into s`).

All of these are security definer, so the conclusion holds. Suggested wording: "the only functions that name `world_ledger` are …; other functions that read or return the whole row (…) are also security definer."

### 4. NIT, fix-now. Stale line references in `tasks.md:65`.

- The `premise-edit.ts` service client is at :93, not :94.
- The write is at :134 (`.from` at :133), not :135. It moved by one line when N2 deleted a line.
- The read at :96 is correct.

### 5. NIT, fix-now. Two older passages still name only `turn_config`.

- `proposal.md:7`: the latent-exposure list.
- `design.md:111`: the heading "Finding 2: `stories_select` exposes all of `turn_config`", and its reader list at :117-127.

The fix bullets and the slice table already include `world_ledger` (`design.md:56`, :134, :359; `proposal.md:23`).

### 6. Process note, no action needed.

The builder ran one read-only `git diff --stat`, which was against the brief, and recorded it. It had no effect.

## Answers to the brief's questions

**Q1: Do all app reads use the service role? Confirmed.**
- Every `.from('stories')` in `apps/web/src` holds `createServiceRoleClient()`.
- The session `createClient()` appears only at `spend-actions.ts:53` (`user_preferences`) and `stories.ts:292` (`universes`).
- Helpers that take a client as a parameter are typed to the service-role client (`dice.ts:16`, `spend.ts:69`, `share-links.ts:226`).
- Every `world_ledger`/`worldLedger` hit appears in the inventory, apart from type files and `test-universes.ts`.
- There is no `select('*')` on `stories`; every `select('*')` hit is on a dice table or `gatekeeper_rulings`.

**Q2: Does anything else break? Nothing found.**
- No view reads `stories`.
- There is no Realtime subscription on `stories`. The browser client subscribes only to `research_jobs` (`jobs-status-bar.tsx`), a presence channel, and `submissions` inserts (`presence.ts:121-123`).
- Policy subqueries elsewhere use only `id`, `owner_id` and `universe_id`, and all three stay granted.
- `guard_story_resolution_columns` is an invoker trigger, but it fires on update, and UPDATE stays table-level.
- No session-client `.insert().select()` or `.update().select()` runs on `stories`.

**Q3: Are the ledger functions definer, with search_path pinned? Confirmed.**
- `apply_world_advisor_edit` is security definer with `set search_path = public, pg_temp` (`20260906000002:50-51`) and is granted to `service_role` only (:128).
- `apply_gm_canon_edit` is the same (`20260907000001:93-94`, :154).
- `_apply_ledger_operations` pins search_path and takes the ledger as a parameter.
- "Only readers" is inaccurate; see finding 3.

**Q4: Does the raw ledger reach a client? Not through any page today.**
- `page.tsx:148` passes `turnPanelStory(story)`.
- `page.tsx:97` and `world/page.tsx:39` pass `publicPremise()`.
- `world/page.tsx:76` sends `rawPremiseSections()` only inside `isGM` (`:38`, `:71`).
- The voice-lab snapshot returns only `title`, behind owner/GM.
- `layout.tsx` passes `title`, `status` and `currentTurn`.
- `requireEditableStory` in `world/schema-actions.ts` is not exported, so it is not a server action.
- The exception is a member-visible answer *derived from* the ledger: the World Advisor (finding 1).
- The 8.0 guard wording is not yet enough; see finding 2.

**Q5: Is the scenario well-formed, and do the documents agree?**
- `spec.md:62-64` `#### Scenario: world_ledger refused` uses exactly four hashtags, with WHEN and THEN. The requirement at :55-56 uses MUST, SHALL and MAY correctly.
- Tasks, design and proposal agree on the slice, apart from the nits in finding 5.
- Neither `draft-migrations/tests/` nor the design test table (`design.md:431-434`) has a slice 8 test, which matches 8.2.

**Q6: Is N2 the dead line only, with line endings kept? Confirmed.**
- `premise-edit.ts:114-122` now runs straight from the `if (original) … else if (submitted === stored) continue;` block into `const checked = section.safeParse(submitted);`.
- The deleted check could never be true there, so behaviour is unchanged.
- Line endings are kept: CRLF in `premise-edit.ts` and `tasks.md`, LF in the SQL.
- Without git I cannot prove that no other byte changed. The file reads consistently, and the four test files pass.

## Required before approval

1. Correct `tasks.md:68` (finding 1a), `:62` (finding 2) and `:65` (finding 4). Fix the SQL header wording (finding 3) and the two doc nits (finding 5) in the same pass.
2. The Manager opens a separate fix-now Builder task to close the advisor path (finding 1b), after the owner picks A or B.
