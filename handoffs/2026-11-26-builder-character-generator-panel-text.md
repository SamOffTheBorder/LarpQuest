# Handoff: character-generator spec cleanup (description/notes panel text)

To: Builder (Gemini via Antigravity). Review by another agent afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`.

## Goal

Make the `character-generator` change agree with the rule from `profile-character-library` round 3 (finding F): when the entity type's schema defines `description` or `notes`, the schema form alone renders and submits them; the generate panel adds its own reserved `description`/`notes` inputs only when the type lacks that key.

## Read

- Finding 1 in `handoffs/2026-11-26-done-profile-character-library-spec-round3-review.md` (section "Ranked findings").
- The rule: `openspec/changes/profile-character-library/design.md` (D1, around line 26) and `openspec/changes/character-generator/tasks.md` tasks 6.4 and 6.5.

## Scope

Edit only: `openspec/changes/character-generator/proposal.md` (around lines 19 and 58), `tasks.md` task 6.2, and `specs/character-generation/spec.md` (around line 41) if it states the old behaviour. Keep wording consistent with tasks 6.4/6.5. Spec scenarios keep exactly four hashtags (`#### Scenario:`). These files are LF; keep LF.

## Out of scope

Any other file. No code. Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. No build, database, git, network or model calls. Never read `.env` files.

## Acceptance

From the project root, paste real output: `openspec validate character-generator`. Grep the change for "description" and "notes" and list each remaining mention with a one-line note on why it is consistent. Report LF/CR counts for changed files.

## Return

Done note at handoffs/2026-11-26-done-character-generator-panel-text.md — changes with file and line, check output, anything skipped.
