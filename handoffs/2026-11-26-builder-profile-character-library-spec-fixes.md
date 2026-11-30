# Handoff: profile character library spec, round 2 fixes

To: Builder (Claude Sonnet subagent). Spec documents only. Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The Opus review asked for changes: `handoffs/2026-11-25-done-profile-character-library-proposal-review.md`. Read all of it. Fix every finding, F1 to F11, using the Manager decisions below where the review offered options. Your round 1 brief and done note are `handoffs/2026-11-25-builder-profile-character-library-proposal.md` and `handoffs/2026-11-25-done-profile-character-library-proposal.md`.

The owner told the Manager to settle open questions without them unless they are needed. The decisions below are the Manager's. Record them in the spec as decided, not as questions.

## Files you edit

Everything under `openspec/changes/profile-character-library/`, and nothing else:
- `proposal.md`, `design.md` and `tasks.md`;
- `specs/*/spec.md`. You may add a capability folder if a finding needs one, for example `specs/account-deletion/spec.md` for F8.

All of these files are CRLF. Keep them CRLF, and write any new file as CRLF.

## Manager decisions

1. **F7: how a universe gets its schema at import.** The vault universe importer takes exactly one schema source on a real run:
   - `--schema-from-universe <id>`: copy a stored universe's schema (exists today).
   - `--schema-from-config <path>`: new and generic. Read a campaign import config (the `storyforge-import.json` format) through `loadCampaignImportConfig` in `lib/import/campaign-import-config.ts`; it is already validated against the progression and resolution registries. Use only `config.universe`: `entitySchema`, `progressionModel`, `progressionConfig`, `resolutionModel` and `resolutionConfig`. Never read `storyDefaults` or `sources`, and import no chapters or characters. The universe name still comes from `--name`. This is how the Hunter x Hunter universe will be built: world notes through the vault importer with its excludes, and the schema from the curated config.
   - `--schema-from-file <path>`: new. Read a standalone schema file written by `--derive-preview` (decision 2). Its shape is the config's `universe` object without `name`, plus `version: 1`, validated by the same Zod parts so it gets the same registry checks.
   - `--base-fields-only`: an entity schema with one character-like type holding only the base fields, and progression `none`.

   Two schema sources together are refused. A real run with none is refused, and the error lists the four flags. The CLI no longer has a NarutoLarp fallback, and neither does `buildVaultUniverseInput`. A dry run with `--schema-from-config`, `--schema-from-file` or `--base-fields-only` stays zero-env: local file reads only.

   Base fields are merged on the write side in `createUniverse` and `publishUniverseVersion` (`lib/engine/universes.ts`), which covers every caller the review lists, and on the read side in `toUniverseVersion` (F1). The merge is idempotent, so doing both is safe. Also merge before the configured importer's validation, as the review asks.
2. **F5 and the derivation path.** Model derivation is for universes with no curated config. It runs only under a new `--derive-preview` flag, never inside a real run:
   - It needs env and a model, takes `--model-preset local|hosted`, and writes no universe or version. A hosted preset is a paid call, so the spec must say that it needs the owner's per-use approval.
   - It prints only type keys, field keys, labels and types, the progression slug and the merge notes. Never canon text and never field descriptions.
   - With `--derive-out <path>` it writes the schema file that `--schema-from-file` reads. The reviewed schema is then the exact schema imported.
   - The plain `--dry-run` keeps working with no env.

   Task 1.5's Zod parse, one retry, `usage_log` row and budget guard apply to `--derive-preview`. If `usage_log` needs a story or universe id that does not exist at that point, write that in the done note as an open question rather than inventing a column.
3. **F2: progression slugs.** Refine `schemaDerivationResultSchema.progression_model` against `registeredProgressionModels()`. An unknown slug fails the parse and goes through rule 7's single retry with the error appended, then a typed error. The derivation prompt builds its slug list from the registry. Use `none`, never `generic`.
4. **F4: image paths.** A library image's `storage_path` must start with `<user_id>/<character_id>/`.
   - The RLS `with check` on insert and update of `profile_character_images` ties the first two path segments to `user_id` and `character_id`.
   - The slice 3 copy helper checks the same prefix again before any service-role read, and refuses otherwise.
   - Add a "refused" scenario for a path in another user's folder.
5. **F10: who controls an imported character.** When a player uses a library character, the new entity is claimed by that player when the story's existing claim rules allow it. If the claim is refused, the entity is created unclaimed and the player is told. Owner and GM imports stay unclaimed. Find the existing claim path and name it; the review points at `entities_update` in `20260820000003_entity_control_rls.sql`. Do not invent a new claim mechanism.
6. **Owner questions 1-3: settled as recommended.** 50 characters per user, 8 images per character, 5 MB per image (png, jpeg, webp). On a key clash, the stored field wins and the copy skips that key and reports it, in both directions (F11). Controller-visible fields are skipped on save to library. Question 4 is replaced by decisions 1 and 2.
   - Replace the "Owner questions" section with "Decisions (2026-11-26)" listing these.
   - Change task 4.2 to say the decisions are recorded in `proposal.md` and the project decision log, `handoffs/history/done-notes-log.md`.
7. **The default Hunter x Hunter story is out of scope.** It holds only the world state from before chapter 1, and its time point and open start are chosen when the story is created. Add one non-goal line saying this change does not cover story creation.

## Fix-now (review findings)

Fix each finding as the review describes, with these notes:

- **F1.** Name `turns.ts` (`loadUniverseContext`) and `dice.ts` in task 1.3. Route both reads through `toUniverseVersion` or an exported `parseEntitySchemaWithBase`. Add a task for a test that fails on any `.select(...)` naming `entity_schema` outside `universes.ts`, with `memory-worker.ts` allowed.
- **F3.** Task 1.6 must name `lib/import/vault-universe.ts` (the real-run guard and the usage text in `parseVaultUniverseArgs`) and its test file. Use function names, not line numbers, for those files: another builder is editing them right now. The tests now cover decision 1: each of the four sources accepted, none refused, two refused. Correct the premise at `proposal.md:11` and `design.md:8`. Today the NarutoLarp default is reachable only by calling `buildVaultUniverseInput` from code, because the CLI guard already refuses a real run without `--schema-from-universe`.
- **F6.** State that saved versions store the merged fields. The schema editor rejects removing, renaming or retyping a base key; it allows label edits only. Add a `character_like` toggle. When the first flag is added to a schema, write `character_like: true` on every type the legacy lookup matches.
- **F8.** Account deletion removes the user's `profile-character-images/<user_id>/` folder. Add a scenario.
- **F9.** Use in story requires role `owner`, `gm` or `player`. Add a scenario where a spectator is refused.
- **F11.** Do every item in the review's list.

## Out of scope

- Do not edit code, tests, migrations, docs pages or any other file outside the change folder. The spec describes what slice 1 will build; it does not build it.
- Do not edit the review, your round 1 done note or any other handoff.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault, and never open a `storyforge-import.json`. Any example config in the spec is synthetic, with invented names.
- No genre or universe names in proposed engine code (project rule 1). The words "Hunter x Hunter" may appear in proposal prose only, as they do now.
- No build, database, SQL, git (including stash and read-only commands), network, real model or agy calls. Do not restart any process.

## Pre-existing gaps

Do not fix these. List them in the done note with file and line, so the Manager can log them:
- the research publish path and an unregistered `progression_model` (F2);
- spectators reaching `createEntity` (F9).

## Acceptance checks

- From the project root: `openspec validate profile-character-library`. Paste the real output.
- Every requirement uses SHALL or MUST and has at least one scenario. Every scenario heading has exactly four hashtags: `#### Scenario:`.
- Report the line endings of every changed or new file by byte count, with 0 bare LF.

## Return

Write the done note at `handoffs/2026-11-26-done-profile-character-library-spec-fixes.md`. It covers:
- each finding F1 to F11 and each decision 1 to 7, with the file and line where it now lives;
- the validate output and the line-ending counts;
- the pre-existing gaps;
- anything skipped, and any decision this brief did not settle.

If blocked, write the blocker there and stop.
