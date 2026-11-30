# Handoff: character-generator spec cleanup, round 2

To: Builder (Gemini via Antigravity). Review by another agent afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`.

## Read

- Review: `handoffs/2026-11-26-done-character-generator-panel-text-review.md` (all five findings).
- Round 1 brief, which still applies: `handoffs/2026-11-26-builder-character-generator-panel-text.md`.

## Rule

When the entity type's field list defines `description` or `notes`, the schema form alone renders and submits that key, and the panel shows no second textarea. When the type lacks the key, the panel shows its reserved input and carries the key into submitted `data`. This applies in both forms (pinned schema form and unpinned path).

## Fixes (all fix-now, as the review words them)

1. `specs/character-generation/spec.md:42`: drop "independent of any schema field"; use the review's wording.
2. `tasks.md` task 6.1 (:33): textareas only when the type lacks that key (see 6.2, 6.4).
3. `tasks.md` task 6.5 (:37): replace "(the unpinned path)" with "(in either form)".
4. `tasks.md` task 6.2 (:34): split into the two sentences the review gives.
5. `tasks.md` task 5.2 (:28) and `proposal.md:19`: for schema-defined keys, the generate action reads the current values of the schema form's `description`/`notes` fields, sent with the generate request; otherwise it reads the panel's reserved inputs.

## Out of scope

Only those three files under `openspec/changes/character-generator/`. No code. Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. No build, database, git, network or model calls. Never read `.env` files. Keep LF. Scenario headings stay `#### Scenario:`.

## Acceptance

From the project root, paste real output: `openspec validate character-generator`. Re-grep the change for "description" and "notes"; for each mention give a one-line reason it is consistent with the rule (read each line; do not bulk-pass them). Report LF/CR counts.

## Return

Done note at handoffs/2026-11-26-done-character-generator-panel-text-round2.md — changes with file and line, check output, anything skipped.
