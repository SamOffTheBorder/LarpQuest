# Handoff: OpenSpec proposal `profile-character-library`

To: Builder (Claude Sonnet subagent), spec-writing job. Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`.

## Owner request (verbatim)

> Allow players/users to be able to store characters (like attitudes, personalities, ambitions, looks, images) on their profile to use for later, only don't include things specific to the Universe/Alternate Universe characters like chakra. We need default character/npc fields that will be in every story/universe, then as it generated the specific fields can be added.

## The two problems this solves

1. **Profile library.** A user can keep characters on their profile and reuse them in any story.
2. **No universal fields today.** Every character sheet's fields come from the universe schema. The vault universe importer (`apps/web/src/lib/import/vault-universe-import.ts:24-40`) falls back to the NarutoLarp schema, which has chakra, when `--schema-from-universe` is not given. A new universe built that way, such as Hunter x Hunter, would inherit chakra.

   The fix:
   - Define universal base fields that every character and NPC type has, in every universe.
   - Add the universe-specific fields on top. The existing research-pipeline schema derivation generates them: `buildSchemaDerivationPrompt` in `apps/web/src/lib/research/prompts.ts`, parsed by `schemaDerivationResultSchema` in `src/lib/research/schemas.ts`, used at `src/inngest/functions/run-research-pipeline.ts:188`.
   - Remove the NarutoLarp fallback.

## Read first

- `STORYFORGE_BUILD_PLAN.md`: the entity schema primitives, universes and versions, and the role table. Read only the relevant parts.
- `CLAUDE.md`: rules 1-8, especially rule 1, no genre or universe conditionals in engine code.
- `openspec/config.yaml`.
- Code:
  - `apps/web/src/lib/engine/schema.ts`: field primitives, `entitySchemaSchema`, `buildEntityDataValidator`.
  - `apps/web/src/lib/engine/schema-editing.ts`: versioned schema edits and the story auto-upgrade. Read its comments on why it does not go through `publishUniverseVersion`.
  - `apps/web/src/lib/engine/universes.ts`.
  - `apps/web/src/lib/import/vault-universe-import.ts` and `universe-builder.ts`.
  - The research prompt and schema named above.
- Overlapping OpenSpec changes. Read their proposals and designs, and cross-reference them; do not duplicate them:
  - `openspec/changes/player-privacy-and-profiles/`: slice 6, "profile settings", has a reusable appearance description; slice 9, profile pictures; slice 4, private sheet sections.
  - `openspec/changes/character-generator/`: the Generate button, field pinning and reserved `description` and notes keys.
  - `openspec/changes/character-editor-presets-and-gm-rolls/`: the `entity_reference_images` table and bucket.

## Decisions already made by the Manager (write them into the spec)

1. **Base fields** are defined once in engine code and merged into every character-like entity type of every universe schema.
   - Candidate set: name, description, appearance (looks), personality, attitudes, ambitions/goals, backstory, notes. Plus reference images, which are stored as image rows, not as a data field.
   - Use only the existing field primitives. Reuse the existing `backstory` key and `description` reservation rather than inventing a second key for the same thing.
   - Universe-specific fields such as chakra must never be base fields.
   - How "character-like" is decided must be data-driven, from a property of the entity type in the schema, never a branch on a universe or genre. Find what the schema has today. If nothing fits, propose the smallest schema addition.
2. **Universe-specific fields** are generated:
   - for a new universe, by the schema derivation role during creation;
   - for the vault importer, by a derivation call over the imported canon using the story's model config. The local preset is free.
   - Derived fields may not redefine a base field's key with a different type; say how a clash is handled.
   - Remove the NarutoLarp fallback. `--schema-from-universe` stays as an optional way to copy a schema.
3. **Existing universes and stories** get the base fields. The design picks one way and gives its reasons:
   - (a) a read-time merge in code;
   - (b) a new universe version per universe through the append-only versioning, with stories auto-upgrading;
   - (c) both.

   Universe versions and `entity_history` stay append-only.
4. **Library table:** a user-owned table, suggested name `profile_characters`, holds base fields only, as validated JSON.
   - RLS is owner-only through `auth.uid()`, because the table is user-scoped like `profiles`, not story-scoped. Name this departure from the "gated through `story_members`" rule explicitly and justify it.
   - Library images go in a private Storage bucket with owner-only policies.
   - RLS is in the migration that creates the table (rule 5).
5. **Using a library character in a story:** copy its base fields into a new story entity, and copy its images into `entity_reference_images`. Universe-specific fields are left blank, or filled by the character generator if the user asks; cross-reference that change.
   - The copy is a snapshot. Later library edits do not change the story entity, and the reverse holds too.
   - The entity creation writes `entity_history` as usual (rule 3).
   - Respect the story's existing rules on who may create characters.
6. **Saving a story character to the library:** copy its base fields and reference images only. Never universe-specific fields. Never GM-private sheet sections (cross-reference slice 4 of player-privacy). Never anything the user could not already read.
7. **Relation to profile settings slice 6:** that slice's "reusable appearance description" stays a per-user default. The design says how the two relate; for example, it could prefill a new library character. Do not merge or rewrite slice 6.
8. **Model calls** declare a role from the role table, resolve the model from `stories.model_config` or the universe creation config, parse through Zod with one retry, and write `usage_log` (rules 6-8). If no existing role fits the importer derivation, say so; the research pipeline already has a schema derivation role, so reuse it if possible.
9. **Slices,** in order:
   1. Base fields, schema merge, importer derivation and fallback removal. This one is needed soon: it unblocks the Hunter x Hunter universe.
   2. Library table, bucket and profile page UI.
   3. Moving characters from the library into a story and from a story into the library.

   Each slice is independently shippable, with its own tasks and checks.

## In scope

- Create the change with `openspec new change "profile-character-library"`, then write `proposal.md`, `design.md`, `tasks.md` and the spec deltas under `specs/`.
- Requirements use SHALL/MUST, and every requirement has at least one scenario. Scenarios use exactly four hashtags (`#### Scenario:`).
- Tasks name files and checks.
- Open questions that truly need the owner go in a short "Owner questions" section of `proposal.md`, each with your recommendation. Keep them few; the Manager decides everything else.

## Out of scope

- No app code and no migrations, not even drafts, unless a draft SQL file helps the reviewer. If you write one, put it under the change folder, never in `supabase/migrations/`.
- No build, database, git (including stash), network or real model calls. Never open `HunterXHunterLarp/`, `NarutoLarp/` campaign folders or any vault. Do not restart any process.

## Acceptance checks

From the project root, run these and paste the real output:
- `openspec validate profile-character-library`
- `openspec status --change profile-character-library`

## Return

Write the done note at `handoffs/2026-11-25-done-profile-character-library-proposal.md`. It covers:
- the files written;
- a short summary of the design choices: how character-like types are detected, how existing universes get the base fields, and how key clashes are handled;
- the owner questions;
- the check output;
- anything skipped.

If blocked, write the blocker there and stop.
