# Handoff: profile-character-library spec, round 3 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`.

## Why

The round 2 review asked for changes: `handoffs/2026-11-26-done-profile-character-library-spec-round2-review.md`. Read all of it. Your round 2 brief and done note are `handoffs/2026-11-26-builder-profile-character-library-spec-fixes.md` and `handoffs/2026-11-26-done-profile-character-library-spec-fixes.md`. The owner told the Manager to settle open questions. The decisions below are the Manager's, and decisions 1 to 7 from round 2 stay as they are.

## Files

- `openspec/changes/profile-character-library/`: `proposal.md`, `design.md`, `tasks.md`, and any spec under `specs/`.
- `openspec/changes/character-generator/`: only `tasks.md` 4.1, 6.4 and 6.5, plus any scenario in its `specs/` that conflicts with fix F below.

Keep every file's line ending. All profile-character-library files are CRLF today. Check the character-generator files by byte count before editing, and report them afterwards.

Read code only to get names and lines right: `apps/web/src/lib/engine/universes.ts`, `turns.ts` (~1630), `dice.ts` (~211), `schema-editing.ts` (~189-216), `entity-claims.ts` (~83), `resolution-models.ts`, `apps/web/src/lib/import/campaign-import-config.ts` (~27-35), `apps/web/src/lib/research/schemas.ts` (`draftInputSchema`, `schemaDerivationResultSchema`), `apps/web/src/lib/research/prompts.ts` (~139-170) and `apps/web/src/app/universes/[draftId]/review/section-review.tsx`.

## Fixes (Manager decisions)

**A. Task 1.3.**
- `turns.ts` (`loadUniverseContext`) and `dice.ts` read the schema through a new loader in `universes.ts`, built on `toUniverseVersion`.
- Remove the "or `parseEntitySchemaWithBase`" option for those two sites.
- Keep the 1.3a scan as it is.

**B. Task 1.7, D3 and D3a.**
- `publishSchemaEdit` applies `withBaseFields` to the result of `applySchemaEdits` before it calls the save or publish RPC.
- Add a task test: a type newly flagged `character_like` in the same edit is stored with the base fields.
- D3 lists the schema editor as a write-side caller. Remove the "covers every caller" claim, or make it true.

**C. Task 1.2.**
- Also add an optional `character_like: z.boolean()` to the strict per-type object in `campaign-import-config.ts`.
- Tasks for tests: a flagged config parses, and a flagged schema file parses.

**D. The `--derive-out` file (task 1.5, task 1.6, D5).**
- It renames `entity_schema`, `progression_model` and `progression_config` to `entitySchema`, `progressionModel` and `progressionConfig`.
- It writes `resolutionModel: "none"` and the `none` model's config. Check that config in `resolution-models.ts` and the config Zod, and state it exactly.
- It holds the merged schema, after `withBaseFields`.
- It holds full field definitions, descriptions included. The structure-only rule applies to the printed preview only.
- `--schema-from-file` reads that file unchanged. The round-trip scenario must pass on paper.

**E. The player claim.** This is option (a) from the review.
- Remove the scenario "Player copy claimed".
- Rewrite "Player claim refused" as the player path:
  - the entity is created;
  - the action catches only the role refusal that `assignEntity` throws (name the real error class);
  - the action does not roll back the entity or its history row;
  - the action returns a "created unclaimed, ask the GM to assign it" notice.
- Any other error from `assignEntity` still fails the action.
- D7 and Risks say this change does not alter `assignEntity`. A later claiming change may let players claim entities they created.

**F. The `description` and `notes` keys.**
- In this change:
  - `base-fields.ts` (task 1.1) owns both key constants.
  - Fix the D1 sentence so it agrees with the scenario "Existing keys reused".
- In character-generator:
  - **4.1:** import the constants from `apps/web/src/lib/engine/base-fields.ts`. If that file does not exist yet when 4.1 is built, create it with only those constants.
  - **6.4 and 6.5:** a reserved key goes through the reserved-key route only when the entity type's field list lacks it. When the type has the key as a schema field, the schema form alone renders and submits it, and the generate panel shows no second textarea for it. The unpinned (no schema) path keeps the reserved-key route.
  - This is one rule, never both, and it names no genre or universe.

**G. Slice 1 detail.**
- **`--base-fields-only`:**
  - one type, key `character`, label "Character", `character_like: true`;
  - its fields are the base fields only;
  - `progressionModel: "none"` with `progressionConfig: {}`;
  - `resolutionModel: "none"` with the same config as D.
- **`--derive-preview` inputs.** One schema-derivation model call. No earlier research stage runs, and there is no web or network research.
  - `DraftInput`:
    - `name` comes from `--name`;
    - `sourceText` is the canon text the vault scan already reads, after the importer's existing Secret cut, truncated to the schema's 50,000-character limit;
    - `canonCutoff` comes from the existing time-point flag if the CLI has one, and is omitted otherwise;
    - `modelPreset` comes from `--model-preset`.
  - `scoping` is a summary of the scan: the entity types found and their counts.
  - `entities` is the scanned entity names and types, without bodies.
  - `progression` is an object saying it was not researched and should be inferred from the canon text. It must not be `null`, because `null` makes the prompt claim the universe has no progression system.
  - The paid-call approval, the budget guard and the `usage_log` wording cover that one call.
- **Flag rules,** each refused with a message naming the flags involved and each with a scenario:
  - `--derive-preview` combined with any schema source flag: refused;
  - `--derive-preview` without `--dry-run`: refused;
  - `--derive-out` without `--derive-preview`: refused;
  - `--derive-preview` without `--derive-out`: allowed, and it prints the structure only.
- **Task 1.4, merge notes.**
  - The research review page computes the merge notes from the draft's derived schema with the same pure merge function `publish.ts` uses, and shows them in the schema section of `app/universes/[draftId]/review/section-review.tsx`.
  - Nothing new is stored.
  - Add that file to task 1.4.

**H.** In "Base-only universe publishes", say "no schema-derivation call is made".

**I. Task 1.4.**
- Remove or replace the `backstory` instruction at `prompts.ts:145-148`.
- The prompt says base fields are added by the engine and must not be redefined, and lists their keys from `BASE_CHARACTER_FIELDS`.

**J.** Split "Caps enforced" into two scenarios:
- at 50 characters, the save is refused with a message;
- with more than 8 readable images, the save succeeds and the extra images are skipped and reported.

**Trivia.**
- Task 1.6 says "reuse `--model-preset`".
- Task 2.4 names the player-privacy change for its slice 6.

## Out of scope

- No code, tests, migrations, docs pages or other files outside the two change folders, and in character-generator only the items named above.
- Do not edit the review, earlier done notes or any other handoff.
- Never open `HunterXHunterLarp/`, `NarutoLarp/`, any vault or any `storyforge-import.json`. Examples use invented names.
- Add no genre or universe names to proposed engine code (project rule 1).
- No build, database, SQL, git (including stash and read-only commands), network, real model or agy calls. Do not restart any process. Never read `.env` files.

## Pre-existing gap to list, not fix

`assignEntity` is owner/GM only (`entity-claims.ts:83`), while the `entity-claiming` spec allows players to claim. Give the file and line in the done note.

## Acceptance checks

From the project root, paste the real output of:
- `openspec validate profile-character-library`
- `openspec validate character-generator`

Also:
- Every requirement uses SHALL or MUST and has at least one scenario.
- Every scenario heading is exactly `#### Scenario:`.
- Report the line endings of every changed file by byte count, with 0 bare LF in the CRLF files.

## Return

Write the done note at `handoffs/2026-11-26-done-profile-character-library-spec-round3-fixes.md`. Cover:
- each of A to J and the trivia, with the file and line where it now lives;
- the validate output and the line-ending counts;
- the pre-existing gap;
- anything skipped or unsettled.

If blocked, write the blocker there and stop. Final message: 10 lines or fewer.
