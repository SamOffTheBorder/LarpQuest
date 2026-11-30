# Done: OpenSpec proposal `profile-character-library`

Date: 2026-11-25. Builder: Claude Sonnet subagent. Spec-only job; no app code, migrations, git, build, network or model calls.

## Files written (all under `openspec/changes/profile-character-library/`)

- `proposal.md`, `design.md`, `tasks.md`
- `specs/base-character-fields/spec.md` (new capability)
- `specs/profile-character-library/spec.md` (new capability)
- `specs/entity-schema/spec.md`, `specs/research-pipeline/spec.md`, `specs/account-data-export/spec.md` (ADDED requirements)
- This done note.

## Design choices

- **Character-like detection:** new optional `character_like: boolean` on `entityTypeSchema`. Legacy schemas with no flag anywhere fall back to a fixed constant lookup of keys `character` and `npc`. Once any type is flagged, only flags count. No genre or universe branch.
- **Existing universes:** option (a), an idempotent read-time `withBaseFields` merge, also applied to newly produced schemas. No new version per universe, so versions and `entity_history` stay append-only and no owner-initiated upgrade is forced.
- **Key clashes:** newly derived schema, base wins and the duplicate is dropped (different-type clashes leave a merge note in review and dry-run). Stored schema, the stored field wins, nothing is rewritten, a warning is recorded, and library copy skips that key.
- **Base fields:** description, appearance, personality, attitudes, ambitions, backstory, notes (all `text`); name is the entity column; images are image rows.
- **Importer:** derivation over imported canon, role `researcher`, local preset free, Zod with one retry, `usage_log`. Naruto fallback removed. `--base-fields-only` added as an explicit escape. `campaign-importer.ts` and `dry-run-report.ts` keep the Naruto builder by design.
- **Library:** `profile_characters` and `profile_character_images`, owner-only RLS by `auth.uid()` (named departure from `story_members` gating, justified as user-scoped data), private `profile-character-images` bucket.
- **Slices:** 1 base fields and importer (no migration), 2 library table and UI (migration), 3 moves in both directions (no migration).

## Owner questions (with recommendations, in `proposal.md`)

1. Library caps: recommend 50 characters, 8 images each, 5 MB per image.
2. Stored field with a base key but a different type: recommend the stored field wins, the library copy skips and reports it.
3. Controller-visible fields on save-to-library once slice 4 of player-privacy ships: recommend skipping them.
4. Hunter x Hunter import: recommend local-preset derivation, owner reviews the derived schema in the dry run first.

## Check output

```
$ openspec validate profile-character-library
Change 'profile-character-library' is valid

$ openspec status --change profile-character-library
Change: profile-character-library
Schema: spec-driven
Progress: 4/4 artifacts complete
[x] proposal  [x] design  [x] specs  [x] tasks
All artifacts complete!
```

## Skipped / caveats

- No draft SQL file written (optional).
- `STORYFORGE_BUILD_PLAN.md` was not read; phase placement (Phase 8, Polish) is based on all eight phases being archived.
- The `character-generator` change names a `character` role while `roles.ts` has `character_designer`; this change uses neither and the spec points to that change only for the optional Generate step. Reviewer should confirm.
- Slice 4 (`visibility`) and slice 6 of player-privacy are not yet shipped; the spec references them conditionally.
