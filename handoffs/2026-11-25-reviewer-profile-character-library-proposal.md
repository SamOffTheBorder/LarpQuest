# Handoff: review OpenSpec change `profile-character-library`

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Brief: `handoffs/2026-11-25-builder-profile-character-library-proposal.md`. It holds the owner's request word for word and the Manager's decisions; judge the spec against both.
- Done note: `handoffs/2026-11-25-done-profile-character-library-proposal.md`.
- The change: `openspec/changes/profile-character-library/`. Read all of it: `proposal.md`, `design.md`, `tasks.md` and every `specs/*/spec.md`.
- `STORYFORGE_BUILD_PLAN.md`: the entity schema primitives, universes and versions, and the role table. The builder did not read it, so check the spec against it.
- `CLAUDE.md`: rules 1-8.

## Standard

- The spec meets every decision in the brief.
- Slice 1 can be built from its tasks alone and unblocks a Hunter x Hunter universe with no chakra field.
- No rule is broken, in particular rule 1: no genre or universe conditionals in engine code.
- Requirements use SHALL or MUST, every requirement has a scenario, and every scenario heading has exactly four hashtags.

## Questions

1. **Detection and rule 1.** The `character_like` flag is data-driven. But unflagged legacy schemas fall back to a fixed lookup of the type keys `character` and `npc`.
   - Is that a disguised conditional, or acceptable?
   - Check the stored schemas the code builds today (`apps/web/src/lib/import/universe-builder.ts` and any seed or test schema). Do their character types actually use those keys? If a legacy character type uses another key, it gets no base fields.
   - Recommend keep, change or drop.
2. **One choke point for the merge.** The design picks a read-time `withBaseFields` merge. List every place app code reads an entity schema: the data validator (`buildEntityDataValidator`), sheet rendering, the extraction prompts, the character generator, export, the schema editor and the importer. Does the merge reach all of them, preferably through one loader?

   If it reaches some and not others, data could validate in one path and fail in another. Data could also be written to fields the editor cannot show. That is fix-now.
3. **The schema editor and append-only versions.** If the base fields are merged only at read time, what happens when an owner edits a schema in `schema-editing.ts` and saves a new version? Does the saved version include the merged base fields, or leave them out? Is either outcome harmful? Can a user rename or delete a base field?
4. **Key clashes.** The rule is that base fields win in newly derived schemas and the stored field wins in stored schemas. Look for real clashes in the existing NarutoLarp schema (for example `appearance`, `personality`, `notes` or `description` with a non-text type). Is "stored wins, library copy skips the key" safe for both directions of the library copy?
5. **Model calls in the importer** (rules 6-8). The importer creates a universe and may have no story yet.
   - Which model config does the derivation resolve from, and how does `--model-preset local` reach it?
   - Can `usage_log` take a row with no story? Check its migration for `story_id NOT NULL`.
   - Is `researcher` the role the research pipeline's schema derivation already uses? Check `apps/web/src/lib/ai/roles.ts` and `run-research-pipeline.ts`.
   - Do the Zod parse with one retry and the typed error on a second failure appear in the tasks?
6. **The Naruto builder kept in two files.** `campaign-importer.ts` and `dry-run-report.ts` keep the NarutoLarp builder "by design". Is that correct? Is either file engine code under rule 1, or something a new universe could reach?
7. **Library security.**
   - Owner-only RLS by `auth.uid()` is a named departure from the `story_members` rule. Is the justification sound?
   - Bucket policies: are object paths scoped to the owner?
   - When a library character is copied into a story, which client copies the storage objects into the `entity_reference_images` bucket? Is membership, and the right to create characters, checked first?
   - When a story character is saved to the library, does it copy only what the user could already read? That rules out universe fields, GM-private sheet sections and GM-only images. Check `entity_reference_images` for any visibility column.
   - Do account deletion and data export cover the new tables? Cross-check `openspec/changes/player-privacy-and-profiles/`.
8. **Spec deltas.** Changes are proposed to `entity-schema`, `research-pipeline` and `account-data-export`. Do those capabilities exist under `openspec/specs/`, or only in another unarchived change? Would the deltas conflict at archive time? Does `account-data-export` duplicate player-privacy work?
9. **Cross-references.** In the `character-generator` change, is the role called `character` or `character_designer`? Does this spec reference that change correctly? Do slices 4 and 6 of player-privacy line up with how this spec references them?
10. **Slice 1 tasks.** Do they name every file and check needed for the Hunter x Hunter unblock? That covers base fields, the merge, importer derivation, removing the fallback, `--base-fields-only`, tests, and a dry run that shows the derived schema before the real run.
11. **Owner questions.** For each of the four in `proposal.md`, give your view: agree, change or drop. The Manager settles them; ask the owner only what truly needs the owner.

## Rules

- No app code, no migrations, no build, database, git (not even read-only git), network, real model or agy calls.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault.
- Review only; do not edit the change.
- You may run `openspec validate profile-character-library` and `openspec status --change profile-character-library` from the project root.

## Return

Write the review at `handoffs/2026-11-25-done-profile-character-library-proposal-review.md`. It holds:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- your view on each owner question;
- APPROVE or REQUEST CHANGES.
