# Done: profile library slice 2 fixes (F1-F8)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-26-builder-profile-library-slice2-fixes.md`. Date 2026-11-26.
Not run, per brief: build, database, SQL, git, network, the CLI, the migration. No new dependencies. Reviewer: Claude Opus.

## Fixes

Paths under `apps/web` unless stated. Line numbers are from the files after the edit (CRLF kept).

- **F1 (who may save).** `src/lib/profile/story-copy.ts`: new exported `canSaveEntityToLibrary(storyId, userId, controlledBy)` (owner or GM, or `controlledBy === userId` and role `player`). `saveEntityToLibrary` now selects `controlled_by` and throws `InsufficientRoleError(storyId, userId, ['owner','gm','player'])` otherwise, before any write. `entities/[entityId]/page.tsx` shows the button only when `canSaveToLibrary` (calls the same helper). `entities/library-actions.ts`: `describe()` maps `InsufficientRoleError` to "Only the story owner, a GM or the character's player can save it to a library." Tests (`story-copy.test.ts`, "F1: who may save"): owner and GM allowed, controlling player allowed, other player refused, player on unclaimed refused, spectator refused (even with own user id in `controlled_by`), `canSaveEntityToLibrary` truth table. Each refusal asserts no library row written.
- **F2 (player import).** `story-copy.ts` `importLibraryCharacter`: `createEntity(..., controlledBy: isOwnerOrGm ? null : userId)`; `assignEntity` and the `notice` field are removed (also from `library-actions.ts` and the use-action message, which is now "Character added to the story."). Tests: owner import stays unclaimed (`controlledBy: null`); player import passes `controlledBy: userId` and `assignEntity` is never called.
- **F3 (image limit vs 3 MB body limit).** `src/lib/profile/characters.ts`: `MAX_PROFILE_IMAGE_BYTES = MAX_REFERENCE_IMAGE_BYTES` (2 MB), message "The image is larger than 2 MB." Tests (`characters.test.ts`): 2 MB + 1 byte rejected with /2 MB/; exactly 2 MB accepted; limit is below the 3 MB action limit and equals the story reference limit. The migration's bucket `file_size_limit` (5 MB) is unchanged because migrations are out of scope; the app limit is the stricter one. Reviewer may want a later migration to tighten it.
- **F4 (skip reason).** New `src/lib/profile/image-messages.ts` (`describeImageFailures`, pure, LF like the other new files): "N image(s) could not be copied: <distinct reasons>." Used by `library-buttons.tsx` in both `skippedText` and `SaveToLibraryButton`. The reason text from `copyLibraryImagesToStory` already says "larger than the 2 MB story limit". Tests in new `image-messages.test.ts` (empty, singular, plural with distinct reasons, no id prefix).
- **F5 (no-universe character check).** `story-copy.ts`: when the schema is null, require `isCharacterType(entity.type)`; otherwise `isCharacterLike`. Tests: non-character refused with no universe; character still accepted with no universe.
- **F6 (CLI idempotent).** `saveEntityToLibrary` option `skipIfExists`: looks up this user's `profile_characters` by trimmed name (max 120 chars) and returns early with `alreadyInLibrary: true` and the existing id, before the cap check, insert and image copy (so dry runs also report it). `SaveResult.alreadyInLibrary` added to every return. `scripts/copy-story-characters-to-library.ts` passes `skipIfExists: true`, prints `<name>: already in library, skipped`, and its header documents the owner/GM/controller rule and idempotence. Tests: rerun makes one row, one storage object and one image row; a same-named character of another user is not skipped; without the option a rerun still adds a row (in-app button unchanged); dry run reports an existing name without writing.
- **F7 (no code change).** Accepted risk, recorded as instructed: the library cap triggers (50 characters, 8 images per character) fire on INSERT only and can race under concurrent inserts, so a user could briefly exceed the caps. Acceptable for a personal library.
- **F8 (done, simple).** `supabase/tests/rls_coverage.sql` profile block (not run): raises if either table is missing; requires all four commands (`r`,`a`,`w`,`d`) to have a policy; every policy's USING and WITH CHECK expression (insert and update included) must mention both `user_id` and `auth.uid()`. Written to match the migration's `(select auth.uid())` policies (pg_get_expr renders `auth.uid()`), but untested against a database, so the reviewer or owner should run it after the migration is applied.

## Tests that failed first (new tests against unchanged source)

`npx vitest run` on the three files before any source edit: 3 files failed, 12 tests failed, 29 passed.
- `image-messages.test.ts`: whole file (module missing) - F4.
- `characters.test.ts`: "rejects non-images, empty files and oversize files", "F3: accepts exactly 2 MB, and the limit fits under the 3 MB server-action body limit".
- `story-copy.test.ts`: "owner import stays unclaimed..." and "F2: a player creates the entity already controlled..." (F2); F1: refuses other player, refuses unclaimed, refuses spectator, `canSaveEntityToLibrary` mirrors the server rule; F5: refuses a non-character type with no universe; F6: rerun adds no row, other-user name not skipped, dry run reports existing name.
Tests that passed before and after (regression guards): owner/GM/controller allowed, F5 character still accepted, F6 without the option.

## Checks (real output, PowerShell, from apps/web)

`npx vitest run src/lib/profile/story-copy.test.ts src/lib/profile/characters.test.ts src/lib/profile/image-messages.test.ts`:
```
 Test Files  3 passed (3)
      Tests  45 passed (45)
```
`npx vitest run src/lib/profile "src/app/stories/[[]storyId]/entities"`: Test Files 3 passed, Tests 45 passed (no other test files match).
`npm run typecheck` (`tsc --noEmit`): no output, exit 0.

One intermediate run failed (3 tests) because I first used `.limit(1)` on the library query, which `FakeDb` does not support; removed it (the query is already filtered by user and name). Final runs are green.

## Line endings

The nine existing files were CRLF; I edited as LF and restored CRLF. Final counts (CR = LF = lines): rls_coverage.sql 129, story-copy.ts 384, story-copy.test.ts 397, characters.ts 300, characters.test.ts 164, library-buttons.tsx 127, library-actions.ts 95, `[entityId]/page.tsx` 136, copy-story-characters-to-library.ts 104. New `image-messages.ts` (15) and `image-messages.test.ts` (27) are LF (CR 0).

## Skipped or not done

- No component or server-action test exists for `library-buttons.tsx`, `library-actions.ts` or the page (no harness in the repo); their changes are covered by typecheck and the pure helper tests only.
- `rls_coverage.sql`, the migration, the CLI and the build were not run.
- Bucket 5 MB limit left in the migration (see F3).

## Open questions for the owner

None blocking. Optional: tighten the bucket `file_size_limit` to 2 MB in a later migration.
