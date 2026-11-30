# Done: review of profile library slices 2-3 and slice 1A cleanup

Reviewer: Claude Opus (subagent). Brief: `handoffs/2026-11-26-reviewer-profile-library-slice2.md`.
Review only. No files under review were edited. No build, database, SQL, git, network or model calls were made.

## Verdict

**REQUEST CHANGES.** One fix-now finding (F1): any story member can save a character to their library, which breaks the Manager's authorization rule. Everything else is Low, or is an owner decision.

## Findings (ranked)

| # | Sev | File:line | Finding | Mark |
|---|---|---|---|---|
| F1 | High | `apps/web/src/lib/profile/story-copy.ts:231`; `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx:69` | `saveEntityToLibrary` calls only `assertMember(storyId, userId)`, so any member can copy any character's base fields and images into their own library, spectators included. The entity page shows "Save to my library" to every role whenever the entity is a character. The Manager's rule allows only the owner, a GM, or the player whose `controlled_by` equals the user. **Fix:** select `controlled_by` in the entity read. Allow the save when `holdsRole(['owner','gm'])` is true, or when `controlled_by === userId`; otherwise throw `InsufficientRoleError`. Gate the button with the same check. Add tests: a player saving another player's character is refused, a spectator is refused, the controlling player succeeds, and a GM succeeds. Decide how the CLI should run with the service client: either keep owner/GM membership for `--owner`, or add an explicit bypass. | fix-now |
| F2 | Medium | `apps/web/src/lib/profile/story-copy.ts:148-158` | "Use from library" as a player always ends with "created unclaimed". `createEntity` is called with `controlledBy: null`, and the follow-up `assignEntity` requires owner or GM (`entity-claims.ts:77-100`), so for a player it always throws `InsufficientRoleError`. The try branch is dead code for the only role that reaches it. This matches D7 as written. If the owner wants players to own their own copies, the smallest fix is to pass `controlledBy: userId` to `createEntity` for players, so the RPC writes the history in one step. | owner-decision |
| F3 | Low | `apps/web/next.config.ts` (`bodySizeLimit: '3mb'`) vs `apps/web/src/lib/profile/characters.ts:22,239` | The library accepts images up to 5 MB, but the server-action body limit is 3 MB. A 3-5 MB upload fails with a generic Next error instead of the friendly message. Either lower the library limit or raise the body limit. | fix-now |
| F4 | Low | `apps/web/src/app/stories/[storyId]/entities/library-buttons.tsx`; `apps/web/src/lib/profile/story-copy.ts` (`copyLibraryImagesToStory`) | When an image is skipped on copy into a story (over the 2 MB story limit), the UI shows only "N image(s) could not be copied", not the reason. The library page never mentions the 2 MB story limit. Q5 asked whether the limits are reported: only partly. | fix-now |
| F5 | Low | `apps/web/src/lib/profile/story-copy.ts` (`saveEntityToLibrary`, character-like check) | When the story has no universe schema, the character-like check is skipped, so a direct action call can save any entity type. The page gates on `isCharacterType`; the server function does not. | fix-now |
| F6 | Low | `apps/web/scripts/copy-story-characters-to-library.ts:74-92` | The CLI is not idempotent: each rerun inserts a duplicate library row (and image copies), up to the cap of 50. `--owner` must also be a story member, because of `assertMember` (this interacts with F1). Document it, or skip names that already exist in the owner's library. | fix-now |
| F7 | Low | `supabase/migrations/20261126000001_profile_character_library.sql` (cap triggers, bucket insert) | The cap triggers are BEFORE INSERT only, so an UPDATE of `profile_character_images.character_id` to another owned character can push it past 8. RLS keeps this to the same user's own rows. Concurrent inserts can race past either cap. The bucket uses `on conflict do nothing`, so an existing bucket would keep its old size and MIME settings. All acceptable for a personal library; note it. | owner-decision |
| F8 | Low | `supabase/tests/rls_coverage.sql:72-109` | The new block passes silently if the tables are missing. The `like '%user_id%'` qual check is weak, and insert `with check` expressions are not inspected. | fix-now (optional) |
| F9 | Info | slice 1A cleanup done note, L1 | The builder ran the L1 mutation in place (with a backup, restored and verified with `cmp`), not in a scratch copy as required. The result is credible, but the process deviated from the brief. | note |

## Answers to questions 1-11

1. **Migration.** RLS is enabled on both tables, and every policy is `user_id = (select auth.uid())`. The image insert/update `with check` ties the path to the user and character through `split_part` and checks that the character is owned. Caps: 50 characters and 8 images, enforced by triggers whose functions set `search_path = public, pg_temp`. The bucket is private, limited to 5 MB and png/jpeg/webp. The four storage policies use `(storage.foldername(name))[1] = auth.uid()`. The `rls_coverage` addition exists (see F8). See F7 for the trigger limits.
2. **D8 privacy.** OK. Only `BASE_FIELD_KEYS` from `entities.data` are copied, through the user-scoped read, and `entity_private_fields` is never read. The CLI prints names, key names and counts, never values or secrets.
3. **Save authorization.** **Fails**: any member can save (F1).
4. **Use from library.** The entity is built under the story's pinned, merged schema (`loadStoryEntitySchema`, `getUniverseVersion`, `createEntity` validation). `entity_history` is written by the `create_entity_with_history` RPC. A player never ends up with the claim (F2).
5. **Library page.** Name is editable. Every action is owner-only through `requireUser` and `user.id`. Images use signed URLs. `user-menu.tsx:68` links "My characters" to `/settings/characters`. Image limits are only partly reported (F3, F4).
6. **Account export and deletion.** `account-export.ts:72,122-123,195-200` exports `characterLibrary` with image paths, scoped to the user. In `account-deletion.ts:107-121`, `removeLibraryFolder` runs before `auth.admin.deleteUser`; if it fails, the account is left intact. Both are covered by tests.
7. **CLI.** `--dry-run` writes nothing. Flags are validated: owner and story uuids, `--entity` uuids, `--entity-name` needs exactly one exact match. It prints no secrets or values. It is not idempotent (F6).
8. **`database.types.ts`.** `profile_characters` and `profile_character_images` match the migration in Row, Insert and Update (defaults optional, `data: Json`, FK `character_id` -> `profile_characters`).
9. **Slice 1A cleanup.**
   - L1: v2 is now inserted before v1. The scratch mutation fails 2 tests, so it is confirmed (see the checks below).
   - L2: `tasks.md:6` (1.3a) names `universe-version-loader.ts` as allowed.
   - L3: the `base-fields.test.ts:165` regex strips block and line comments.
   - L4: `universes.test.ts` has 0 CR bytes.
10. **Rule 1 and mutations.** The engine changes contain no genre, universe or media conditionals; the character test is `isCharacterLike` through the schema flag. Both spot mutations failed tests, as they should (see the checks below). No current test covers F1.
11. **Checks.** See below.

## Checks run (real output)

From `apps/web` in PowerShell:

```
npx vitest run src/lib/profile/characters.test.ts src/lib/profile/story-copy.test.ts src/lib/engine/account-deletion.test.ts src/lib/engine/account-export.test.ts src/lib/engine/universes.test.ts src/lib/engine/base-fields.test.ts
 Test Files  6 passed (6)
      Tests  87 passed (87)
EXIT 0

npm run typecheck
> tsc --noEmit
EXIT 0
```

Scratch-copy mutations ran on a copy of `apps/web` in the session scratchpad. `node_modules` was a junction; `.env*` files were excluded. Each file was restored after its run. The project tree was not touched.

| Mutation | Result |
|---|---|
| `story-copy.ts:184` path-prefix/`..` check replaced with `if (false)` | `story-copy.test.ts`: 1 failed, 14 passed ("copies images, refuses paths outside the character folder...") |
| `characters.ts:174` character-cap check replaced with `if (false)` | `characters.test.ts`: 1 failed, 13 passed ("enforces the character cap") |
| L1: `.eq('version', version)` removed from `universe-version-loader.ts:87` | `universes.test.ts`: 2 failed, 32 passed (including "a story pinned to v1 gets v1 merged while v2 exists") |

L1 is confirmed: the test now catches a missing version filter. Both spot-mutated tests are meaningful.

## Open questions for the owner

- F2: should a player who uses a library character in a story control the new entity automatically (pass `controlledBy` at create), or stay unclaimed until a GM assigns it, as D7 says?
- F7: are the trigger race and UPDATE gaps acceptable for a personal library?
