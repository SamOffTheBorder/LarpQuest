# Done: profile-character-library spec fixes (F1-F11, decisions 1-7)

Builder: Claude Sonnet. Scope: `openspec/changes/profile-character-library/` only. Documents only; no code, git, DB, network or model calls.

## Findings and decisions (where each is recorded)

All paths under `openspec/changes/profile-character-library/`. Locations are by section or requirement name, since the files were rewritten.

- F1 (raw `entity_schema` reads): `tasks.md` 1.3 (names `turns.ts` `loadUniverseContext` and `dice.ts`) and 1.3a (the scan test, `memory-worker.ts` allowed); `design.md` D3; `specs/base-character-fields` requirement "Merge into every universe schema, read side and write side" (scenario "No raw schema read outside the loader").
- F2 / decision 3 (registry-refined slug): `tasks.md` 1.4; `design.md` D5; `specs/research-pipeline` requirement "Derived progression model is a registered slug". `none`, never `generic`.
- F3 (importer guard): `tasks.md` 1.6 (`lib/import/vault-universe.ts`, `parseVaultUniverseArgs`, `vault-universe.test.ts`; four sources accepted, none refused, two refused); premise corrected in `proposal.md` (Why) and `design.md` Context.
- F4 / decision 4 (path binding): `tasks.md` 2.1, 3.2, 2.7; `design.md` D6, D7; `specs/profile-character-library` requirements "Private library images bound to their owner's folder" and "Image copy re-checks the source path" (refused scenarios for another user's folder).
- F5 / decision 2 (derivation only under `--derive-preview`): `tasks.md` 1.5; `design.md` D5, D10; `specs/base-character-fields` requirement "Preview derivation for universes without a curated config".
- F6 (editor): `tasks.md` 1.7; `design.md` D2, D3a; `specs/base-character-fields` requirement "Schema editor protects base fields" (first-flag rule, label edits only, merged fields stored).
- F7 / decision 1 (four sources): `tasks.md` 1.6; `design.md` D5; `specs/base-character-fields` requirements "Vault importer schema sources" and "No NarutoLarp default in the vault importer".
- F8 (account deletion): `tasks.md` 2.6; `design.md` D6; new `specs/account-deletion/spec.md`; `proposal.md` capabilities.
- F9 (spectator): `tasks.md` 3.1; `design.md` D7; `specs/profile-character-library` scenario "Spectator refused".
- F10 / decision 5 (player claim): `tasks.md` 3.1; `design.md` D7 and Risks; `specs/profile-character-library` scenarios "Player copy claimed", "Player claim refused", "Owner and GM imports unclaimed". Names `assignEntity` in `entity-claims.ts`.
- F11: `callStructured` named in `tasks.md` 1.5; base fields in validator and extraction context in `specs/entity-schema` scenario; section 2.4 exception in `design.md` D3; D6 bucket analogy now "own folder for every operation"; non-text clash key skipped on save in `design.md` D8 and the spec; `notes` alignment in `design.md` D1 and `tasks.md` 1.1; image visibility has no column in `design.md` D8 and the spec.
- Decision 6 (caps, clash direction, Decisions section): `proposal.md` "Decisions (2026-11-26)" replaces "Owner questions"; caps 50/8/5 MB in `specs/profile-character-library`; `tasks.md` 4.2 points to `proposal.md` and `handoffs/history/done-notes-log.md`.
- Decision 7 (story creation out of scope): `proposal.md` Non-goals, "Story creation" line.

## Checks

`openspec validate profile-character-library` (project root) output:

```
Change 'profile-character-library' is valid
```

Scenario headings: grep for any `####` line not exactly `#### Scenario:` returned nothing. All requirements use SHALL or MUST and have at least one scenario (validator passes).

Line endings (bytes / CR / LF, bare LF = LF minus CR = 0 for every file):

| File | Bytes | CR | LF |
|---|---|---|---|
| proposal.md | 9748 | 80 | 80 |
| design.md | 21152 | 151 | 151 |
| tasks.md | 8381 | 34 | 34 |
| specs/base-character-fields/spec.md | 10839 | 153 | 153 |
| specs/entity-schema/spec.md | 1478 | 29 | 29 |
| specs/profile-character-library/spec.md | 8263 | 149 | 149 |
| specs/research-pipeline/spec.md | 1771 | 33 | 33 |
| specs/account-deletion/spec.md (new) | 652 | 13 | 13 |

`specs/account-data-export/spec.md` is unchanged.

## Pre-existing gaps (not fixed)

- Research publish path accepts an unregistered `progression_model`: `apps/web/src/lib/research/schemas.ts:92-96`, `prompts.ts:139-142`, `universes.ts:303`. The spec fixes the derivation parse; the existing publish path is untouched.
- Spectators can reach `createEntity`: `apps/web/src/lib/engine/entities.ts:186`; `apps/web/src/app/stories/[storyId]/entities/actions.ts:146` and `:210`. The new library action checks the role itself.
- `openspec/specs/entity-claiming` says players can claim, but `assignEntity` (`lib/engine/entity-claims.ts`) is owner/gm only. Under today's code a player copy will usually stay unclaimed with a notice.

## Open questions and notes

- `usage_log` needs no new id: `usage_log.story_id` is nullable and `createUsageRecorder(null, ownerId)` has precedent, so no open question.
- The `notes` key must still be aligned with the `character-generator` change before either ships (task 1.1).
- Player self-claim: decide whether to extend `assignEntity` or accept the unclaimed fallback. The spec uses the fallback.
- Skipped: nothing from the brief. Task 4.2's write to `handoffs/history/done-notes-log.md` is not done (outside my scope); the Manager records it.
