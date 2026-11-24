# Done: review of dice Phase B part 2a (roll, check, override and settings services)

**Reviewer:** Claude Opus (not the author; the code was written by Codex on `gpt-6.1-sol`)  **Date:** 2026-11-22
**Handoff:** `handoffs/2026-11-22-reviewer-dice-phase-b2a-services.md`  **Task:** `dice-roll-system` 2.7 and 2.8, review 1

## Verdict

**APPROVE.** The services are correct and safe to build the 3.x pages on. Nobody can choose a result, act as someone else, read a hidden roll or get a second stored roll from a replay. There are no blocking findings. Three small fix-now items (F4, F6, F8) can go with task 3.1 or 3.4. Two owner decisions are listed (F1, F2).

## Findings (ranked)

| # | Severity | Where | Finding | Root cause | Disposition |
|---|---|---|---|---|---|
| F1 | Medium | `apps/web/src/lib/engine/dice.ts:138-146`, `:210-216` | **Configured checks read entity data that players can write.** Under RLS (`entities_update`), players can update `entities.data` for entities they control, and can claim an entity with `controlled_by IS NULL`. A configured check reads the raw field value, and the registry caps its contribution at ±100. In a story with no universe, `standaloneSchema` also takes a resource's `max` from that same data. A player can therefore raise their own stat before the GM rolls. | Entity data has always been trusted, and the dice now read it as an input to a result. Mitigations already in place: configured checks are GM-only; the receipt stores and shows `modifiers` (raw value and contribution); every edit leaves an `entity_history` row. | owner-decision: accept (GM reviews the stats shown on the receipt), or restrict the fields that checks read to GM-written ones in a later phase |
| F2 | Low-Medium | `apps/web/src/lib/engine/stories.ts:449-463` (write at `:460`) | **The hidden-audience setting is saved by a read, merge and write that is not atomic.** If another `turn_config` settings write runs at the same time, it can undo this change. Losing a change from `all_members` to `gm_only` would make *future* hidden rolls visible to every member. Rolls already stored are safe, because the audience is copied into each roll when it is inserted (migration 021). | Every `turn_config` writer in the project uses the same read-merge-write pattern (`mode-switching.ts`, `chapter-illustration.ts`, `world-authoring.ts` and others). There is no atomic `jsonb_set` RPC. | owner-decision: accept for now (rare, owner/GM-only, and a re-save fixes it), or add an atomic `set_turn_config_path` RPC later. If accepted, the 3.4 page should re-read and show the saved value after saving. |
| F3 | Low | `apps/web/src/lib/engine/dice.ts:105-113`, `:89-95` | **`listDiceRolls` makes 3 queries per roll** (role, events, overrides), so the cost grows with the number of rolls. It is correct, but the 3.3 roll log of a long turn or chapter will be slow. | Each roll is projected through `projectStored`, which re-reads the role and fetches that roll's children one at a time. | fix in 3.3: read the role once and fetch events and overrides with `.in('roll_id', ids)`, still through `projectRoll` |
| F4 | Low | `apps/web/src/lib/engine/dice.ts:96-113` | **`rollId` and `turnId` are not checked as uuids** in `getDiceRoll` and `listDiceRolls`. A malformed id reaches Postgres, which raises a 22P02 error that maps to `unavailable` rather than `invalid` or `not_found`. No data leaks. | The write paths parse ids with the `uuid` schema; the read paths do not. | fix-now (small): parse both with `uuid` before querying |
| F5 | Low | `apps/web/src/lib/engine/dice.ts:233-241` | **An override is not idempotent.** If the response is lost and the GM retries, the expected head has moved, so the retry gets `conflict`. Nothing is written twice. The receipt is correct after a reload. | The override takes no request id; the expected-head check is its only replay guard. | accept; the 3.2 page should reload the receipt when it gets a conflict |
| F6 | Low | `apps/web/src/lib/engine/dice.test.ts` (no test pins `p_hidden: false`) | **Test gap: mutation M2a survived.** Forcing `p_hidden: true` on every configured check went unnoticed. A bug that hid every check would pass. Hiding too much fails safe, so this is not a leak. | The configured-check tests assert `p_hidden` only when a test sets `hidden: true`. | fix-now (small): assert `p_hidden: false` for a non-hidden configured check |
| F7 | Info | `apps/web/src/lib/engine/dice.ts:202-230`, `:166-169` | **A GM can roll repeated binding checks** that are not attached to a submission (up to 20 per turn) and keep the one they like. Every roll is stored and visible in the audit trail. | This is by design: GMs are trusted, and the second-binding guard applies only to submission-attached checks. | owner-decision (awareness only); no change proposed |
| F8 | Low | `apps/web/src/app/stories/[storyId]/settings-actions.ts:351-382` | **The resolution action cannot clear the setting.** `resolutionModel` must be a string, so `setStoryResolution(…, null, null)` is reachable only from the engine. `'none'` can be saved, but that stores a model rather than clearing it. | The form parsing does not map an empty value to `null`. | fix-now (small, with 3.4): map an empty `resolutionModel` to `null`/`null`, or confirm `'none'` is the intended clear |
| F9 | Low (docs) | `openspec/changes/dice-roll-system/tasks.md:19` (and `:17`, `:27`) | **The task text says** "all future column/RPC adjustments belong in migration 020", but SQL changes went into the new migrations 021 and 022. That was the right call, since 020 was already applied. | Stale wording in the tasks. | Manager: update the wording when accepting |
| F10 | Known, carried | `apps/web/src/lib/supabase/database.types.ts:2571`, `:2733`, `:2885` | **The hand-written return types of `clone_universe`, `create_universe_with_version` and `publish_universe_version` lack `resolution_model: string` and `resolution_config: Json`.** The earlier reviewer found this too, and it is still present. | The types were not regenerated after migration 022. | Belongs to task 2.6 (unticked: "Regenerate database.types.ts"). It does not count against 2.7/2.8. |

### Rules that exist only in TypeScript (acceptable)

The RPCs are granted to `service_role` only, so the TypeScript layer is the only caller. These TypeScript rules have no SQL equivalent. Each is stricter than the database, and each is correct:
- outcomes limited to the five grades;
- an objective required on a configured check;
- a submission's entity must equal the request's entity;
- the privileged-role check in `overrideDiceRoll` before the RPC. The RPC re-checks this itself (migration 020).

I found no place where TypeScript is looser than the database.

## Answers to the questions

1. **Authorization.**
   - The actor comes only from `requireUser()` in the actions; a form field `actorId: 'spoof'` is ignored (tested, settings-actions.test.ts:335-339).
   - `prepare` (dice.ts:152-180) checks the role first, before any key lookup, random draw or write:
     - spectators are refused;
     - a configured check needs owner or GM;
     - a player must control the entity (`controlled_by`);
     - a submission must belong to the turn and match the entity;
     - an existing binding is a conflict.
   - Override: owner or GM, checked before the RPC.
   - Reads: `viewerRole` returns not_found for a non-member.
   - Settings: the role is enforced by `set_story_resolution` (DR403) and by `requireRole` for the audience setting.
   - So a player cannot roll for a character they do not control, attach a check to another submission, read a hidden roll or override anything. A spectator or non-member can only read what they may read.
2. **The result cannot be chosen.**
   - Faces come from `secureRandomSource` (node:crypto `randomInt`).
   - `outcome`, `target`, `modifiers`, `successCount` and the modifier total come from the registry.
   - `binding` is a constant.
   - `hidden` is a GM-only request field: players cannot reach configured checks, and free rolls send `false`.
   - The schemas are strict, so unknown keys, prototype keys and numeric strings are rejected; notation goes through the Phase A parser.
   - The dry run and the real run go through identical validation, and every bound is independent of the faces (pool size, modifier bytes, schema fields). The real roll therefore cannot fail a bound after the draw.
   - On an RPC error the drawn faces go out of scope: they are not returned or logged, and errors carry no cause.
3. **Replay.**
   - The hash is SHA-256 over sorted-key canonical JSON. Free rolls use the canonical notation. Zod applies the defaults before hashing. Unicode is not normalized, but the objective is free text that is hashed and stored exactly as given, so that is acceptable.
   - Lost response: returns the stored receipt with no new draw (tested).
   - Changed input: conflict.
   - Actor lost their role: replaying a check, hidden, binding or submission roll is forbidden; a replay of their own free roll is allowed.
   - Concurrent first requests: two candidate draws, one row stored (the unique key and DR409), and both callers see the stored row. This is not exploitable, because the losing candidate is never returned.
4. **Hidden rolls.**
   - Every function that returns a roll goes through `projectRoll`, via `projectStored`.
   - The hidden branch is an explicit allowlist: `{kind, id, createdAt, events}`. Each event carries only the public reason.
   - The audience is taken from the roll's stored snapshot, not from current settings.
   - Overrides on a hidden roll are not even fetched for a non-privileged viewer.
   - Error messages are fixed strings mapped from DR codes; the test for "SECRET" text passes.
5. **Database contract.** The signatures in the live database match the TypeScript calls exactly: all 25 arguments of `record_dice_roll`, plus `record_dice_override` and `set_story_resolution` (read-only query). The bounds match migrations 020 to 022. DR403, DR404, DR409, DR422 and DR429 map to forbidden, not_found, conflict, invalid and limit; anything else maps to unavailable.
6. **Constraint 1.** There is no branch on model, genre, universe, check key or field name outside the registry. The only lookup is `Object.hasOwn(model.checks, key)`, which is generic. The pinned path reads `.eq('version', story.universe_version)`, and mutation M6 confirms the tests catch a read of the latest version instead. Standalone schema inference is consistent with the design, with the limit described in F1.
7. **Settings.** The registry validates before the RPC (M5 is caught). Pinned-story and active-turn refusals come from the database and map to safe errors. Clearing works in the engine but not through the action (F8). The audience write can lose a concurrent change (F2). The actions use only the session user; malformed JSON gives a generic error with no write (tested).
8. **entity_history.** Nothing in this part changes entity state (no resource is spent), so no row is needed.
9. **Tests.** See the mutation table. The dice action tests assert the exact arguments (`diceWrites` equality), not just that a mock was called. The override test asserts the expected-head arguments. The concurrency test relies on the mock returning the existing row for a duplicate key; that is acceptable, because the SQL unique key is tested in `supabase/tests/dice_resolution.sql`.
10. **Types.** Run with the TypeScript checker (scratchpad `cmp-types.cjs`):
    - Arguments that are nullable in the hand-written file but not in the generated one: `set_story_resolution.p_model`, nine `record_dice_roll` arguments (`p_check_key`, `p_difficulty`, `p_entity_id`, `p_objective`, `p_outcome`, `p_resolution_model`, `p_submission_id`, `p_success_count`, `p_target`), `record_dice_override.p_expected_head` and `save_universe_version.p_universe_id`. These are deliberate: supabase gen cannot express null on plpgsql arguments, and the SQL accepts null.
    - Real gap: F10.
    - Everything else is identical: all other arguments, the `save_universe_version` return, and the Row, Insert and Update types of `dice_rolls`, `dice_roll_overrides`, `dice_roll_events`, `universe_versions` and `stories`.
11. **Ticks and what the pages need.** Tasks 2.7 and 2.8 are accurately ticked, apart from the wording in F9. The pages will need:
    - 3.1: nothing missing; the actions wrap the six functions.
    - 3.2: reload on conflict (F5).
    - 3.3: `listDiceRolls(storyId, actor, turnId)` exists, but it is N+1 (F3).
    - 3.4: `getStoryDiceSettings` returns `readOnly` for pinned stories; a clear path is needed (F8).
    - 3.5: the export must reuse `projectRoll` (it is not exported from dice.ts today, so 3.5 will need it exported or wrapped).

## Mutation table

Each mutation was a temporary edit, run against the focused suite (3 files, 96 tests), restored from a copy, and checked by sha256 before the next one.

| # | Mutation | Result |
|---|---|---|
| M1 | Remove the privileged check in `overrideDiceRoll` (dice.ts:237) | **Caught**: 1 failed ("passes the expected override head and refuses player overrides") |
| M2a | `p_hidden: true` in `configuredDiceCheck` (dice.ts:224) | **SURVIVED**: 96/96 passed (F6) |
| M2b | `p_outcome: 'success'` in `configuredDiceCheck` (dice.ts:224) | **Caught**: 3 failed |
| M2c | `p_hidden: true` in `freeDiceRoll` (dice.ts:195) | **Caught**: 1 failed |
| M3a | Free-roll replay returns freshly drawn faces (dice.ts:188) | **Caught**: 1 failed (canonical replay test) |
| M3b | Configured-check replay returns altered faces (dice.ts:207) | **Caught**: 1 failed (lost-response recovery test) |
| M4a | Add `objective` to the hidden projection (dice.ts:71) | **Caught**: 2 failed (player and spectator projection) |
| M4b | Always fetch overrides for a hidden roll (dice.ts:92) | Survived, harmless: `projectRoll` still drops them for a non-privileged viewer (defence in depth only) |
| M5 | Skip `resolveResolutionModel` in `setStoryResolution` (stories.ts:439) | **Caught**: 1 failed |
| M6 | Read the latest universe version instead of the pinned one (dice.ts:122) | **Caught**: 2 failed |

**Hashes:** the final sha256 of `dice.ts` (1f730fd5…8e19c38), `stories.ts` (be5cd0fb…ab89700f4) and `settings-actions.ts` (4ba3e9bf…2679d5) **equal the starting ones** (`diff` against the saved start hashes printed `HASHES_EQUAL`). No source, test, spec or migration file was left changed.

## Real check output (from apps/web)

- Focused suite (before the mutations): `Test Files 3 passed (3)` / `Tests 96 passed (96)`, exit 0. This matches the done note.
- `npm test`: `Test Files 142 passed (142)` / `Tests 1858 passed (1858)`, exit 0. The done note says 1847; the 11 extra tests come from other work landing in the tree today (the sentry-scrub files were being edited at the same time).
- `npm run typecheck`:
  - First run: exit 1, with errors only in `src/lib/sentry-scrub.test.ts` (TS2339 and TS2322). That file was being edited by another agent at that moment: its mtime was 19:40:50, during my run. It has nothing to do with dice.
  - Two re-runs a minute later: clean. The second of them recorded `TC_EXIT=0`.

## Verified by running vs by reading

- **Running:**
  - the focused suite, the full suite and the typecheck;
  - the ten mutations and the hash checks;
  - read-only SQL: the live function signatures, that migrations 020 to 022 are applied, the live `record_dice_roll` body, and the RLS policies and grants on `entities`;
  - the TypeScript-checker comparison of the hand-written and generated types.
- **Reading:**
  - authorization order;
  - where each value comes from;
  - the dry-run and real-run equivalence;
  - the error and log paths;
  - canonical hashing;
  - the absence of model, genre and universe branching;
  - the mapping of DR codes to typed errors;
  - the settings race;
  - the absence of entity state changes;
  - what the 3.x pages need.

## Not checked

- I did not run concurrent first requests against the real database; the uniqueness path was judged by reading migration 021 and the SQL test file.
- I did not try the F1 and F2 exploits against a running app (no dev server, per scope).
- I did not judge the done note's eight implementation choices one by one beyond what the questions above cover. Choices 3 (concurrent draws) and 4 (standalone inference) are covered under Q3 and Q6/F1.
