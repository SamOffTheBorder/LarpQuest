# Review: voice-lab-revamp backend, round 2

**Reviewer:** Claude Opus, as a subagent. The author was Claude Sonnet, a different model.
**Inputs:**
- `handoffs/2026-11-23-done-voice-lab-revamp-backend-2.md`
- `handoffs/2026-11-23-done-voice-lab-revamp-backend-review.md`

This was a read-only review. I wrote nothing except this note. I ran no db or supabase commands, no build, no git writes, did not read `.env*`, and did not start or kill any process.

## Verdict: APPROVE

Findings 3, 4 and 5 and the fast-free bug are all fixed correctly. There are no regressions in rules 6, 7 and 8, the auth order or the budget check. Every remaining item is either a test-strength nit or a carried-over owner decision.

## Point-by-point

### 1. Fast-free (`apps/web/src/lib/ai/performance-profiles.ts:57-71`)

**The three roles are now free.**
- `voice_caster` uses `bookkeeping` (line 68): local Qwen if available, otherwise the hosted free model.
- `character_designer` and `world_builder` use `hosted` (lines 62-63).
- `describeFastFreeModelConfig` (line 75) now counts `voice_caster` among the local roles.

**The two extra roles were correct and safe to change.** The builder went beyond the brief here. It was a missed update, not an intentional paid choice:
- **Git history.** Commit ee06fb7 added `character_designer` and `world_builder` to `roles.ts`. The same commit added `arc_planner` and `beat_checker` to the fast-free map but left these two out. Before the fix they fell through to the paid `LEGACY_DEFAULT_MODELS` value, sonnet-4.5 (`roles.ts:157` and `:162`).
- **Applying a preset strips `tiers`.** `settings-actions.test.ts:174` asserts this, so there was no tier rescue for missing roles.
- **Stated intent.**
  - The profile docstring calls it "quick, low-cost".
  - The `LOCAL_MODEL_PRESET` comment says presets "must not silently spend credits on rare background or authoring calls".
  - `fastDefaultModelConfig` already puts both roles on `openrouter/free`.
  - `premise`, the sibling authoring role, was already `hosted`.

**The "every role is set" test is derived from the role table.** `performance-profiles.test.ts:55` uses `[...CONFIGURABLE_TEXT_ROLES, 'premise']`.
- A role added to `CONFIGURABLE_TEXT_ROLES` but not to a hand-listed profile makes the test fail.
- `roles.test.ts:35` already asserts that `CONFIGURABLE_TEXT_ROLES` plus `premise` equals the union of all tier roles, so a new tier role cannot skip the list.
- It tests that each role is **set**, not that it is **free**. That is the right check for fast-free, but see F2 below.

### 2. Finding 3: voices list (`apps/web/src/lib/voice-lab/cast-voices.ts`)

**The voices list is fenced.** Line 115 passes `{ heading: 'Voices', untrusted: JSON.stringify(input.voices) }` through `untrustedSections`, the nonce fence. The test at `cast-voices.test.ts:163-173` asserts that the hostile label sits inside the fence.

**It is size-bounded:**
- at most 200 voices (`MAX_CAST_VOICES`);
- `id`, `label` and `group` at most 100 characters each (`MAX_VOICE_FIELD_LENGTH`);
- `entityIds` are `z.uuid()`, with at most 200 (line 41).

**The control-character regex is correct.** Line 29 is `!/[\u0000-\u001f\u007f]/.test(value)`.
- **No raw bytes.** A byte dump shows literal `\u` escape text. A `grep -P` for raw C0/DEL bytes across the reviewed files found 0.
- **Not too broad.** It matches only C0 controls (U+0000-U+001F) and DEL (U+007F). Accented, CJK and emoji voice names all pass.
- **No catastrophic backtracking.** It is a single character class with no quantifier, so it runs in linear time.

### 3. Finding 4: completeness (`cast-voices.ts:54-72`)

**Every completeness failure goes through the gateway's retry path.** The `superRefine` now adds `Missing assignment for "<id>"` for each requested character that has no assignment (lines 67-71). It sits alongside the unknown-entity, duplicate and unknown-voice issues. All of these become Zod failures inside `callStructured`, which gives one retry with the error appended, then `StructuredOutputError`, which maps to 502 (line 128).

**A usage row is written on every billed path.**
- Retry then success: covered at test line 124.
- Persistent failure: two failed usage rows (line 136).
- A billed error with cost 0 for a free model: line 146.
- A persistent partial output gives 502 after two calls and no partial success (lines 228-234).

### 4. Finding 5 (`apps/web/src/lib/voice-lab/cast-actions.test.ts`)

**The tests assert real behaviour.** They run the real `cast-actions.ts` and `cast-repo.ts` against a fake service-role client that records `from()` and `rpc()` calls. They assert:
- the exact RPC name and arguments;
- de-duplication;
- no `.from()` calls, so there is no direct delete;
- "not in cast" is reported as unchanged;
- refusal happens before any write, for both add and remove;
- an RPC error is surfaced;
- invalid input is rejected before any write.

**The untested-until-migration statement is accurate.** Nothing in the vitest suite executes the SQL, so the RPC's own checks, its `entity_history` rows (including `is_reversal` and `reverses`) and RLS remain unverified until the migration is applied. That residue is listed as F10.

### 5. No regressions

**Rule 6:** `callStructured` gets `role: VOICE_CASTER_ROLE` and `modelConfig` (lines 101-103). There are no hardcoded model strings.

**Rule 7:** the output is parsed through `buildAssignmentsSchema`, with one retry and then a typed error.

**Rule 8:** usage rows are written on success, on retry, on failure and on billed errors, as listed above.

**Auth order is unchanged** in `cast-voices-handler.ts` (file mtime 20:56, before this job):
1. 401 if there is no user.
2. `assertOwnerOrGm`, which returns 404.
3. The request schema, which returns 400.
4. The model call.

The server actions call `requireUser`, then `requireRole([owner, gm])`, then the write.

**The budget check is unchanged:** a 402 is returned with no fetch (covered in the test file).

**This job did not edit `cast.ts` or `cast-repo.ts`.**
- Both files, plus `cast-fallback.test.ts` and the snapshot route, have mtime 21:08:45. That matches the separate snapshot-fallback job.
- This job's files have mtimes 21:10-21:13.
- The added `VoiceCastQueryError` in `cast-repo.ts` belongs to the fallback job and is under its own review.

## Findings

| # | File:line | Finding | Disposition |
|---|---|---|---|
| F1 | `performance-profiles.ts:62-63` | When Ollama is available, `character_designer` and `world_builder` use the hosted free router, not local Dolphin. The local preset uses Dolphin for these roles for schema reliability. The current choice is free and consistent with `premise`, so it is acceptable. | owner-decision (optional): hosted vs `strict` for the authoring roles |
| F2 | `performance-profiles.test.ts:51` | The describe title says "all-free / all-local", but the list includes `fast default` and `claude subscription`. Fast default deliberately keeps `arc_planner` and `beat_checker` on paid haiku. The test only proves each role is *set*. For the fast-free cases, consider also asserting that no value is a paid id, for example that every value ends with `:free`, equals `openrouter/free`, or starts with `ollama/`. | fix-now (nit, optional) |
| F3 | `cast-voices.test.ts:223-226` | The unoffered-voice test asserts only status 200. It would pass even if no retry happened. Add `toHaveBeenCalledTimes(2)` and check that the retry message contains `Unknown voiceId`, as the sibling tests do. | fix-now (nit) |
| F4 | `cast-voices.test.ts:234` | `usage.calls.every(...)` has no length check, so it passes vacuously if no usage rows are written. Add `toHaveLength(2)`, as line 136 does. | fix-now (nit) |
| F5 | `cast-voices.test.ts:180` | The control-character case covers only `label`; `id` and `group` use the same refine but are untested. | fix-now (nit) |
| F6 | `cast-actions.test.ts:27` | The `requireRole` mock ignores its arguments, so the `['owner','gm']` role list is not asserted. There is also no add success-path test at the action level; only refusal and invalid input are tested for add. | fix-now (nit) |
| F7 | `cast-voices.ts:29` | The regex does not reject C1 controls (U+0080-U+009F), bidi overrides or zero-width characters. The values are fenced and length-capped, so this is acceptable. | info |
| F8 | `performance-profiles.ts:3,51-53` | The working-tree diff also contains the `filterExperimentalModelOptions` wrapping and the test at `performance-profiles.test.ts:45`. These come from another track and are not in this job's done note. The tests pass. Attribute them correctly when committing. | info (Manager) |
| F9 | `roles.ts:167` | Carried over from round 1 (finding 6): an older story config with no `voice_caster` override and no bookkeeper tier still resolves to paid haiku-4.5. | owner-decision |
| F10 | `supabase/migrations/20261123000030_voice_cast.sql` | The SQL behaviour is untested until the migration is applied: the add and remove RPCs' `entity_history` rows (`is_reversal`, `reverses`), the RPCs' own owner/GM and entity-in-story checks, and RLS on `voice_cast`. | Manager, after applying |

None of these blocks approval.

## Migration safety

**`supabase/migrations/20261123000030_voice_cast.sql` is safe for the Manager to apply locally with `supabase migration up`.** The file has not changed since the round 1 review (mtime 20:53).

**What it contains:**
- **RLS.** It enables RLS in the same migration, with a select policy through `can_read_voice_cast`.
- **RPCs.**
  - Security definer, with an owner/GM check.
  - Both write `entity_history` (append-only).
  - The removal row sets `is_reversal=true` and `reverses`.
  - Execute is granted only to `service_role`.
- **Columns.** Every `entity_history` column it writes exists in `20260812000002_entities_and_history.sql:27-36`.

**Conditions:**
- The empty-cast snapshot fallback is in place, under a separate review.
- Use `supabase migration up`. Do **not** use `db reset`.

**After applying, run:**
- `supabase/tests/rls_coverage.sql`, piped through `docker exec -i supabase_db_storyforge psql -U postgres -d postgres` if `db query` rejects the multi-statement file;
- `supabase db advisors --linked`.

Then exercise add and remove once to confirm the history rows (F10).

## Checks (run from `apps/web`, real output)

`npx vitest run src/lib/voice-lab src/lib/ai "src/app/stories/[storyId]/settings-actions.test.ts"` exited 0:
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  25 passed (25)
      Tests  550 passed (550)
   Duration  3.09s (transform 2.45s, setup 0ms, import 5.27s, tests 5.00s, environment 2ms)
```

`npm run typecheck` exited 0 with no errors:
```
> web@0.1.0 typecheck
> tsc --noEmit
```

**Errors in other builders' files:** none at the time of this run. Typecheck was clean, including `turn-panel.tsx` and the entities, world, rules and settings pages.

## Skipped by rule

- No full-suite vitest run. I ran the scoped command above; the builder reports a full run of 193 files and 2499 tests.
- No build, no db or supabase commands, no git writes, no `.env*` reads.

## Questions for the owner

1. **F9:** should older configs that have no `voice_caster` override fall back to a free model instead of paid haiku?
2. **F1 (optional):** under fast-free with Ollama available, should `character_designer` and `world_builder` use local Dolphin (`strict`) instead of the hosted free router?
