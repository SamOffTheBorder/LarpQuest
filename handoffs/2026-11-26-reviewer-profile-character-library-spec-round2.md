# Handoff: re-review the profile character library spec, round 2

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Your round 1 review: `handoffs/2026-11-25-done-profile-character-library-proposal-review.md`. Its findings F1-F11 are the baseline.
- Fix brief: `handoffs/2026-11-26-builder-profile-character-library-spec-fixes.md`. It holds the Manager's decisions 1-7; judge against them, not against the options the round 1 review offered.
- Fix done note: `handoffs/2026-11-26-done-profile-character-library-spec-fixes.md`. It maps each finding and decision to where it now lives.
- `CLAUDE.md`, rules 1-8, and its "Deferred deliberately" list.

## Files

Everything under `openspec/changes/profile-character-library/`:
- `proposal.md`, `design.md`, `tasks.md`;
- `specs/base-character-fields`, `specs/entity-schema`, `specs/profile-character-library`, `specs/research-pipeline` and the new `specs/account-deletion`.

Code you may read to check that the spec's claims are true: `apps/web/src/lib/engine/universes.ts`, `turns.ts`, `dice.ts`, `memory-worker.ts`, `entity-claims.ts`, `entities.ts`, `lib/import/vault-universe.ts`, `lib/import/campaign-import-config.ts`, `lib/research/schemas.ts`, and the migrations under `supabase/migrations/`.

## Standard

- Every round 1 finding is fixed as described or settled by a Manager decision.
- The decisions are recorded as decided, not as open questions.
- Slice 1 can be built from `tasks.md` alone: every task names real files and functions that exist today, and no task depends on a later slice.
- No genre, universe or media conditional in proposed engine code (rule 1). "Hunter x Hunter" may appear in proposal prose only.
- Requirements use SHALL or MUST; every requirement has a scenario; every scenario heading is exactly `#### Scenario:`.

## Questions

1. **Findings.** For each of F1-F11, say fixed, partly fixed or not fixed, with the file and section where it now lives. Re-check each against the code: for F1, does the scan test in task 1.3a catch every raw `entity_schema` read you found in round 1, with `memory-worker.ts` the only allowed exception?
2. **Decision 1 (schema sources).** Are the four sources and the refusals (two together, none on a real run) fully specified, with scenarios? Does `--schema-from-config` read only `config.universe` and never `storyDefaults` or `sources`? Is the NarutoLarp fallback gone from both the CLI and `buildVaultUniverseInput`? Does the dry run stay zero-env?
3. **Decision 2 (derivation).** Is derivation reachable only under `--derive-preview`? Does the spec say a hosted preset is a paid call that needs the owner's per-use approval? Does the preview print only keys, labels, types, the progression slug and the merge notes? Does `--derive-out` write exactly the shape `--schema-from-file` reads? Are rule 6 (role and `model_config`), rule 7 (Zod, one retry, typed error) and rule 8 (`usage_log`) covered? The done note says `usage_log.story_id` is nullable and `createUsageRecorder(null, ownerId)` is the precedent; confirm that in the code.
4. **Decision 3.** Is `progression_model` refined against `registeredProgressionModels()`, with `none` as the fallback slug?
5. **Decision 4 (image paths).** Is the `<user_id>/<character_id>/` prefix enforced by RLS `with check` on both insert and update, and re-checked by the copy helper before any service-role read? Is there a refused scenario for another user's folder? Does account deletion remove the user's folder (F8)?
6. **Decision 5 (player claim).** Read `entity-claims.ts` and `openspec/specs/entity-claiming`. The done note says `assignEntity` is owner/GM only, so a player's copy will usually stay unclaimed with a notice. Is the unclaimed fallback specified clearly enough to build, with the notice? Does the spec invent any new claim mechanism?
7. **Decisions 6 and 7.** Caps 50 / 8 / 5 MB and the file types; the clash rule in both directions; controller-visible fields skipped on save. Is the "Decisions (2026-11-26)" section present, and is story creation a non-goal?
8. **The `notes` key.** `design.md` D1 and task 1.1 say the `notes` key must match the `character-generator` change before either ships. Read `openspec/changes/character-generator/` if it exists. Do the two agree today? If not, say what each says; the Manager will settle it.
9. **Slice 1 buildability.** Walk `tasks.md` slice 1 as a builder would. Name any task that points at a missing file or function, depends on a later slice, or is too vague to build.
10. **New problems.** Anything the rewrite introduced: contradictions between files, scenarios that no longer match the requirement above them, or deferred items from CLAUDE.md pulled in early.
11. **Checks.** From the project root, run `openspec validate profile-character-library` and paste the output. Confirm every changed or new file is CRLF with 0 bare LF, by byte count.

## Already known (do not re-report)

These are pre-existing gaps the Manager has logged separately: the research publish path accepts an unregistered `progression_model` (`lib/research/schemas.ts`, `prompts.ts`, `universes.ts`); spectators can reach `createEntity` (`lib/engine/entities.ts`, `entities/actions.ts`); `openspec/specs/entity-claiming` says players can claim but `assignEntity` is owner/GM only.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault, and never open a `storyforge-import.json`.
- No build, database, SQL, `supabase` command, git (not even read-only git), network, real model or agy calls. Do not restart any process. Never read `.env` files.
- Review only; do not edit the change folder or any other file except your review.

## Return

Write the review at `handoffs/2026-11-26-done-profile-character-library-spec-round2-review.md`. It holds:
- the F1-F11 table with status and location;
- ranked findings, each with file and section, each marked fix-now or owner-decision;
- the validate output and line-ending counts;
- APPROVE or REQUEST CHANGES.

Keep your final message to 10 lines or fewer.
