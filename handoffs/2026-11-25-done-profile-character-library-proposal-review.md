# Review: OpenSpec change `profile-character-library`

Date: 2026-11-25. Reviewer: Claude Opus subagent. Author: Claude Sonnet.
Brief: `handoffs/2026-11-25-reviewer-profile-character-library-proposal.md`.
Review only: nothing in the change or the app was edited. No git, build, database, network or model calls.

**Verdict: REQUEST CHANGES.** The shape is right: a data-driven `character_like` flag, a read-time merge, owner-only library RLS, snapshot copies and three slices. But slice 1 cannot be built from its tasks and still deliver the Hunter x Hunter unblock:
- the merge misses two raw schema reads;
- `--base-fields-only` names a progression model that does not exist;
- the CLI already refuses the path the change opens;
- the change ignores the configured HxH importer, which already exists.

Slice 3 also has a confused-deputy hole in the service-role image copy.

## Checks run

```
$ openspec validate profile-character-library
Change 'profile-character-library' is valid
exit=0

$ openspec status --change profile-character-library
Change: profile-character-library
Schema: spec-driven
Progress: 4/4 artifacts complete
[x] proposal  [x] design  [x] specs  [x] tasks
All artifacts complete!
exit=0
```

Format checks:
- Every requirement in the five spec deltas uses SHALL or MUST.
- Every requirement has at least one scenario.
- Every scenario heading has exactly four hashtags: a grep for scenario headings of any other depth returned 0.

## Findings (ranked)

### F1. The merge does not reach two raw schema reads. Fix-now.

`design.md:36` and `tasks.md:5` apply `withBaseFields` on the `getUniverseVersion` and pinned-schema path. Task 1.3 only *lists* the raw reads in the done note; it does not fix them. Two production reads bypass the loader:
- `apps/web/src/lib/engine/turns.ts:1629-1672` (`loadUniverseContext`). It selects `entity_schema` raw and feeds generation, extraction and the validator context.
- `apps/web/src/lib/engine/dice.ts:211-214`. It parses `entity_schema` raw.

Result: an `ambitions` value validates in `createEntity` (`entities.ts:44-81` goes through `getUniverseVersion`). The entity page renders it, because the page uses the loader. But the extractor and the validator for the same story never see the field. That is the "validates in one path, absent in another" split the brief calls fix-now.

Fix:
- Put the merge inside `toUniverseVersion` (`apps/web/src/lib/engine/universes.ts:93-100`). It is the single choke point behind `getUniverseVersion` (`:475`), `getLatestUniverseVersion` (`:497`), and the returns of `createUniverse` (`:342`) and `publishUniverseVersion` (`:396`).
- Route `turns.ts` and `dice.ts` through it (or through an exported `parseEntitySchemaWithBase`).
- Name both files in task 1.3.
- Replace "list them in the done note" with a test that fails on any new `.select(...entity_schema...)` outside `universes.ts`.
- `memory-worker.ts:177` reads only `context_policy` and is fine.

### F2. `--base-fields-only` uses an unregistered progression model, and the derived model is unconstrained. Fix-now.

- `design.md:55` says a base-only universe uses the `generic` progression model. The registry has only `none`, `ability_unlock` and `gated_capability_ladder` (`apps/web/src/lib/engine/progression-models.ts:208-212`), and `DEFAULT_PROGRESSION_MODEL = 'none'` (`:214`). `createUniverse` calls `resolveProgressionModel` (`universes.ts:303`) and would throw. Use `none`.
- `design.md:57` takes the importer's progression model from the derivation result. But `schemaDerivationResultSchema.progression_model` is `z.string().min(1)` (`apps/web/src/lib/research/schemas.ts:92-96`).
- The derivation prompt offers six slugs that are not registered (`numeric_scaling`, `skill_tree`, `resource_cost`, `knowledge_state`, `relationship_web`, `reputation`). It also omits `gated_capability_ladder` (`apps/web/src/lib/research/prompts.ts:139-142`). A derived HxH schema could therefore abort at publish.

Fix:
- Refine the importer's derivation result against `registeredProgressionModels()`, as `apps/web/src/lib/import/campaign-import-config.ts:31` already does. An alternative is to fall back to `none` with a dry-run note.
- Make the prompt list come from the registry.
- The research-pipeline publish path has the same latent bug. Log it separately as pre-existing.

### F3. Task 1.6 misses the CLI guard that blocks the derivation path. Fix-now.

`apps/web/src/lib/import/vault-universe.ts:423-426` already refuses a real run without `--schema-from-universe`, with the message "a new universe must not silently get the NarutoLarp schema". `vault-universe.test.ts:309-312` pins that behavior, and the usage text agrees (`apps/web/scripts/run-universe-from-vault.ts:1-9`).

So the premise is overstated:
- `proposal.md:11` says HxH would inherit chakra through the vault importer.
- `design.md:8` says the importer "defaults to" `buildNarutoLarpEntitySchema()`.

The Naruto default (`vault-universe-import.ts:27-29`) is reachable only by calling the library function directly, not from the CLI.

Task 1.6 (`tasks.md:8`) never mentions `parseVaultUniverseArgs` or its test. If it is built as written, the CLI still demands `--schema-from-universe`, so the new derivation step can never run from the command line, and slice 1 unblocks nothing. Fix:
- Name `vault-universe.ts` (the guard and the usage text) and `vault-universe.test.ts` in task 1.6.
- Replace the test with one that accepts a real run with neither flag (derivation) and one with `--base-fields-only`.
- Correct the premise in `proposal.md:11` and `design.md:8`.

### F4. Slice 3 copies images with the service role from a path the user controls. Fix-now (security).

`design.md:84` (D7 step 5) and `tasks.md:24` copy each library image with the service-role client from the `storage_path` held in `profile_character_images`. D6 (`design.md:70`) lets the owner insert and update those rows directly through RLS (`user_id = auth.uid()`), so `storage_path` is user-written text. A user could point a row at another user's `profile-character-images/<other_user>/...` object. The service-role copy would then read it into the attacker's story. The UUIDs make this hard to exploit, but the deputy trusts the wrong input. Fix:
- Before any service-role read, require `storage_path` to start with `<auth.uid()>/<character_id>/`.
- Better, also add a CHECK or RLS `with check` that ties `split_part(storage_path, '/', 1)` to `user_id`. An alternative is to allow no client writes to `profile_character_images` and insert only from the server action.
- Add a scenario: a row whose path points outside the owner's folder is refused.

### F5. The dry-run contract changes silently. Fix-now.

The vault dry run is documented and built to need no env or database and to print no note text (`apps/web/scripts/run-universe-from-vault.ts:8-9`). It returns before env, locality or any model call (`:20-22`). Task 1.7 (`tasks.md:9`) puts the derived schema, which needs a model call, into `--dry-run`. Fix:
- Either add a separate `--derive-preview` step, or state that `--dry-run` with derivation now needs env and the local model.
- In both cases, say what is printed: type keys, field keys, labels, field types, progression slug and merge notes. Never canon text.
- Keep the zero-env dry run for path checks.

### F6. Schema editor interaction is unspecified. Fix-now.

- **Saved versions store merged fields.** `publishSchemaEdit` reads through `getUniverseVersion` (`apps/web/src/lib/engine/schema-editing.ts:189`) and writes `p_entity_schema` (`:197`), so every edited version stores the merged base fields. That is harmless: the merge is idempotent and the version is a new append-only row. D3 should still state it.
- **Removed or renamed base fields.** `remove_field` and `update_field` (`schema-editing.ts:93-117`) can remove or rename a base key:
  - a removal reappears on the next read, so the editor shows a change that does not stick;
  - a rename leaves the old key re-added beside the new one, which duplicates the field and splits the data;
  - `schemaEditWarnings` (`:152-172`) knows nothing about base fields.

  Fix: reject remove, rename and retype of base keys. Allow label edits at most.
- **No `character_like` toggle.** The change gives the editor no way to set `character_like`, so a legacy type keyed other than `character` or `npc` can never opt in (see Q1). Add a toggle.
- **The first flag switches off the legacy lookup.** D2 (`design.md:30`): once any type carries a flag, the legacy lookup is off. Flagging `hero` therefore silently strips base fields from an existing `character` type. When the first flag is added, the editor must also write `character_like: true` on every type the legacy lookup currently matches.

### F7. The configured HxH importer already exists and the change ignores it. Owner-decision, plus fix-now.

`apps/web/scripts/run-import.ts:46-47` routes to `importConfiguredCampaign` when `selectCampaignImporter(plan) === 'configured'` (`campaign-cli.ts:68-69`). The HxH config (`apps/web/src/lib/import/campaign-config-hxh.test.ts`) already defines a curated schema:
- types `character`, `faction` and `location`;
- Nen fields and no chakra;
- `progressionModel: 'gated_capability_ladder'` with cause tags;
- `description` as text.

The change never mentions this path.

- **Owner-decision:** which path the HxH universe uses. Recommendation: the configured path. It works today and needs only the base fields. Vault derivation stays the path for new universes with no curated config.
- **Fix-now (either way):** put the write-side merge in `createUniverse` and `publishUniverseVersion` (`universes.ts:289-310`, `:357`), not only in `research/publish.ts` and the vault importer. All four callers are then covered:
  - `campaign-importer-configured.ts:94`
  - `research/publish.ts:95`
  - `vault-universe-import.ts:59`
  - `campaign-importer.ts:254`

  Also merge before the configured importer validates entity data against the config schema (`campaign-importer-configured.ts:82`).

### F8. Account deletion leaves library images in storage. Fix-now (privacy).

- The library spec ("Library limits and lifecycle") and `design.md:73` say account deletion cascades the library. The cascade removes rows only.
- `apps/web/src/lib/engine/account-deletion.ts` touches `story_members` and `stories` and never removes storage objects.
- Private character images under `profile-character-images/<user_id>/` would outlive the account.

Fix:
- Add a slice 2 task: account deletion removes the user's folder in `profile-character-images` before deleting the user.
- Add a scenario to the lifecycle requirement.

### F9. Spectators could use the library. Fix-now.

- D7 (`design.md:80`) gates on `assertMember`, "the same gate `createEntity` applies".
- `createEntity` (`apps/web/src/lib/engine/entities.ts:186`) and its callers (`apps/web/src/app/stories/[storyId]/entities/actions.ts:146`, `:210`) check membership only.
- `openspec/specs/member-roles/spec.md:22` says a spectator MUST NOT modify any story data.
- Brief decision 5 asks the change to respect who may create characters.

Fix:
- Require role `owner`, `gm` or `player` in D7.
- Add a "spectator refused" scenario to "Use a library character in a story".
- Log the pre-existing gap in `createEntity` separately for the Manager.

### F10. Control of the copied entity is unspecified. Owner-decision.

D7 never says what `controlled_by` the new entity gets. With the `createEntity` default it is unclaimed. Under `entities_update` (`supabase/migrations/20260820000003_entity_control_rls.sql:10-21`), any member may then edit it until someone claims it.

Decide one of:
- the copy is claimed by the user who brought it, when that user is a player and the claim rules allow it;
- the copy stays unclaimed and the user claims it afterwards.

### F11. Minor items. Fix-now.

- **Task 1.5 (`tasks.md:7`) should name the call.** Make it "via `callStructured` with `schemaDerivationResultSchema`" (refined per F2). `callStructured` already does the one retry and throws `StructuredOutputError` on the second failure (`apps/web/src/lib/ai/gateway.ts:158`, `:644`). The task as written mentions the retry but not the typed error.
- **No spec requirement that every reader sees base fields.** The entity-schema delta covers validation only (`specs/entity-schema/spec.md:15-21`). Add a scenario: the validator and extraction context for a story on an old version include the base fields. That also backs F1. `design.md:44` promises a grep check that the spec never requires.
- **D3 should name the §2.4 exception.** `STORYFORGE_BUILD_PLAN.md:156-158` pins versions so that canon edits never retroactively affect a story. The read-time merge does change the effective schema of every pinned version. The change is additive, optional text only, and the stored field wins on a clash, so no data is invalidated. But stories already in progress will now show these fields to the extractor and generator, which may fill them. Say so in D3 as a deliberate exception.
- **D6's bucket analogy is wrong** (`design.md:71`). It says "as slice 9 does", but slice 9's `profile-avatars` allows co-member and moderator reads (`openspec/changes/player-privacy-and-profiles/tasks.md:75`). Write "own folder for every operation".
- **The save-to-library direction needs the clash skip too.** Under "stored wins", a story type may hold a base key with a non-text type. D8 (`design.md:87-94`) validates library `data` with the base Zod validator, so one such value would fail the whole save. Skip and report the key, as D7 does.
- **`notes` as a base key** assumes it is the "freeform notes" key that `character-generator` reserves but does not name (`openspec/changes/character-generator/proposal.md:19`). Align the key name with that change before either ships.
- **"Readable images" in D8 means every image in the story.** `entity_reference_images` has no visibility column (`supabase/migrations/20260908000001_entity_reference_images.sql:16-23`; `20261125000001_reference_image_aliases_batches.sql:10` adds only `is_primary`). That is correct today. Note it, so a future GM-only image flag is honored here.

## Manager decisions (builder brief 1-9)

| # | Decision | Status |
|---|---|---|
| 1 | Base fields defined once; data-driven detection; reuse `backstory` and `description` | Met (`design.md:16-32`). Editor gaps in F6. |
| 2 | Derivation; clash rule; Naruto fallback removed; `--schema-from-universe` optional | Partly met. The fallback removal is incomplete (F3), the progression model is unconstrained (F2) and the configured path is ignored (F7). |
| 3 | Pick (a), (b) or (c) with reasons; append-only | Met, option (a) with reasons (`design.md:34-44`). The merge does not reach every reader (F1). |
| 4 | Owner-only RLS by `auth.uid()`, departure named; private bucket; RLS in the creating migration | Met (`design.md:70-71`, `tasks.md:14`). See F4 and F8. |
| 5 | Snapshot to story, `entity_history`, respects who may create characters | Met except for spectators (F9) and control (F10). |
| 6 | Story to library: base fields and images only | Met (`design.md:87-94`). Type skip in F11. |
| 7 | Slice 6 appearance default unchanged | Met (`design.md:96-98`). |
| 8 | Model calls follow rules 6-8 and reuse the derivation role | Met (`design.md:100-102`). Task wording in F11. |
| 9 | Three independently shippable slices | Met (`design.md:104-108`). |

## Answers to the handoff questions

1. **Detection and rule 1: keep, with changes.** `LEGACY_CHARACTER_TYPE_KEYS` is a constant table consulted by key, with no genre, universe or media branch, so rule 1 holds. The engine already keys on `character`: `turns.ts:1691` and `prompts.ts:145-147`. The stored schemas built today use `character`: `universe-builder.ts:94` and the HxH config.

   Test fixtures show that other keys occur: `hero` (`dice.test.ts:248`, `export/character-sheet.test.ts:17`), `ninja` (`premise.test.ts:569`) and `actor`. A research-derived universe published before this change may well use such a key, and it would get no base fields. The change offers no way to opt such a type in. Add the editor toggle and the first-flag rule (F6).
2. **One choke point: no** (F1). These readers go through the loader and would see the merge:
   - the validator (`entities.ts:44-81`);
   - the entity pages and form;
   - `export/visible-sheet.ts`;
   - the schema editor (`schema-editing.ts:189`);
   - `premise.ts`, `world-authoring.ts` and `world-advisor.ts`;
   - the vault importer;
   - the character generator. It is planned to read through `entities.ts` (`character-generator/tasks.md:20`).

   These miss it: extraction, generation and validator context (`turns.ts:1629`), and dice (`dice.ts:211`). The fix is to merge inside `toUniverseVersion` and route both raw reads through it.
3. **Schema editor.** An edited version stores the merged fields. That is acceptable but must be stated. A user can currently delete or rename a base field, with confusing or duplicating results. Block it (F6).
4. **Key clashes.**
   - No real clash in today's schemas: `description` is text in the Naruto builder, the HxH config and the base set; `backstory` is text and reused by design.
   - "Stored wins" is safe for reads.
   - The library-to-story copy is safe because it checks key and type.
   - The story-to-library copy also needs the type skip (F11).
5. **Model calls in the importer.**
   - Config comes from `localModelConfig()` for `--model-preset local`, otherwise the default (`vault-universe-import.ts:55-70`). The brief's "story's model config" cannot apply, because no story exists yet, so the universe creation config is the correct substitute.
   - `usage_log.story_id` is nullable (`supabase/migrations/20260812000006_api_keys_and_usage.sql:28`), and `createUsageRecorder(null, ownerId)` has precedent (`research/publish.ts:95`, `vault-universe-import.ts:59`).
   - `researcher` is the existing derivation role (`research/pipeline.ts:45`, `run-research-pipeline.ts:188`, `roles.ts:15`, `:103`).
   - The retry is in the tasks; the typed error is implicit. Name `callStructured` (F11).
6. **Naruto builder kept in two files: correct.**
   - `campaign-importer.ts` and `dry-run-report.ts` are `lib/import` tooling for the legacy Naruto campaign. They are selected only when the plan is not configured (`campaign-cli.ts:68-69`, `run-import.ts:46-47`; `dry-run-import.ts:12`, `:20`).
   - They are not engine code. Neither the vault importer nor the configured importer can reach them.
7. **Library security.**
   - The owner-only RLS justification is sound and named (`design.md:70`).
   - Bucket paths are scoped by the first folder equal to `auth.uid()`, but the slice 9 analogy is inaccurate (F11).
   - The copy runs `requireUser`, then `assertMember`, then reads the row through RLS, then copies with the service role. The order is right, but the path trust is wrong (F4) and spectators are not excluded (F9).
   - The save direction reads through the user-scoped client. There is no image visibility column today (F11).
   - The export delta covers the new tables. Deletion cascades rows but leaves storage objects (F8).
8. **Spec deltas.**
   - `entity-schema`, `research-pipeline` and `account-data-export` all exist under `openspec/specs/`.
   - All deltas are ADDED, and their requirement names clash neither with the existing specs nor with player-privacy's "Field visibility" delta. No archive conflict.
   - No duplication with player-privacy. That change has no `account-data-export` delta; its task 6.3 adds the profile-settings row in code.
9. **Cross-references.**
   - `character-generator` names a new role `character` (`proposal.md:25`, `tasks.md:3`); `roles.ts` has `character_designer` (`:19`, `:106`). This change calls neither role, and D10 handles the mismatch correctly. Player-privacy's task 4.9 uses `character_designer`; that is its own inconsistency, not this change's.
   - Slice 4 (`visibility`, `entity_private_fields`) and slice 6 (`appearance_description`) are referenced conditionally and line up.
   - The slice 9 analogy is wrong (F11).
10. **Slice 1 tasks: not complete.** Missing:
    - `turns.ts` and `dice.ts` (F1);
    - `none` instead of `generic`, and progression-model constraints (F2);
    - `vault-universe.ts` and its test (F3);
    - the dry-run env contract (F5);
    - editor guards (F6);
    - the write-side merge in `createUniverse` and `publishUniverseVersion` for the configured path (F7).

    Tests to add:
    - the CLI accepts a real run with neither flag;
    - a derivation failure aborts before any write;
    - a base-only universe publishes with `none`;
    - the extraction context includes base fields;
    - a configured HxH universe stores base fields with no chakra.
11. **Owner questions:** see below.

## Owner questions (`proposal.md:65-70`)

1. **Library caps of 50 characters, 8 images and 5 MB: agree.** The Manager can settle these without the owner. They are easy to tune later, and the DB-side cap check in `design.md:72` is the right enforcement.
2. **Stored field wins and the copy skips the key: agree.** Extend the skip-and-report to the save-to-library direction (F11).
3. **Skip controller-visible fields on save: agree.** It is the safe default and needs no owner input. An opt-in can come later if players ask for it.
4. **HxH via local derivation with a dry-run review: change.**
   - The real owner question is which path HxH uses: the existing configured importer with `campaign-config-hxh`, or vault derivation (F7). Recommendation: the configured path plus base fields.
   - If the owner still wants derivation: the preview needs env and a local model call (F5), and the progression model must be constrained to registered slugs (F2).
