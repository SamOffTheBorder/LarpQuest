# Done: profile character library, slices 2 and 3 (Builder)

Brief: `handoffs/2026-11-26-builder-profile-library-slice2.md`. Change: `profile-character-library`. All paths under `apps/web` unless noted.

## Tasks
- 2.1 Migration `supabase/migrations/20261126000001_profile_character_library.sql`. Objects: tables `profile_characters`, `profile_character_images`; indexes `profile_characters_user_idx`, `profile_character_images_character_idx`, `profile_character_images_user_idx`; trigger `profile_characters_touch_updated_at`; functions `enforce_profile_character_cap()` (50 per user) and `enforce_profile_character_image_cap()` (8 per character), both `set search_path = public, pg_temp`, triggers `profile_characters_cap`, `profile_character_images_cap`; RLS on both tables with policies `profile_characters_select/_insert/_update/_delete` and `profile_character_images_select/_insert/_update/_delete` via `(select auth.uid())` (image insert/update `with check` ties path segments to user and character); private bucket `profile-character-images` (5 MB, png/jpeg/webp); storage policies `profile_character_images_bucket_select/_insert/_update/_delete`.
- 2.2 File edit only: `supabase/tests/rls_coverage.sql` (appended block). NOT run; advisors not run. Box left unticked.
- 2.3 `src/lib/profile/characters.ts` + `characters.test.ts` (14 tests). `src/lib/profile/test-support.ts` is the in-memory fake.
- 2.4 `src/app/settings/characters/{page.tsx,library-forms.tsx,actions.ts}`; linked from the user menu `src/components/user-menu.tsx` ("My characters"). appearance prefill skipped (slice 6 not built).
- 2.5 `src/lib/engine/account-export.ts` (+test) adds `characterLibrary`.
- 2.6 `src/lib/engine/account-deletion.ts` removes the library folder before `auth.admin.deleteUser`; new `account-deletion.test.ts`.
- 3.1/3.2 `src/lib/profile/story-copy.ts` (`importLibraryCharacter`, `copyLibraryImagesToStory`, path check) + `story-copy.test.ts` (15 tests); action `useLibraryCharacterInStory` in `src/app/stories/[storyId]/entities/library-actions.ts`.
- 3.3 `saveEntityToLibrary` + action `saveCharacterToLibrary` (same files).
- 3.4 Buttons (below). CLI `scripts/copy-story-characters-to-library.ts` (not run).
- `database.types.ts` hand-edited (two table types), CRLF kept.

## UI buttons
- "Use a character from my library" (dialog, per-character "Add to this story", "Open character", "Manage my characters"): `entities/library-buttons.tsx`, shown in `entities/page.tsx`, route `/stories/[storyId]/entities`; hidden for spectators.
- "Save to my library": `entities/library-buttons.tsx`, shown in `entities/[entityId]/page.tsx` when `isCharacterType`, route `/stories/[storyId]/entities/[entityId]`. Any member can use it (D8 uses assertMember).
- Library page `/settings/characters`: "Add to my library", "Save changes", "Add image", "Remove" (image), "Delete" then "Confirm delete"/"Cancel". Name is editable.

## Checks (PowerShell, from apps/web)
- `npm run typecheck`: clean (exit 0).
- Test files characters, story-copy, account-export, account-deletion: 4 files, 37 tests passed.
- Full `npx vitest run`: 256 files passed, 1 failed; 3496 passed, 7 failed, 3 skipped. All 7 failures are in `src/lib/import/vault-universe.test.ts` ("--exclude-term filtering, round 5"), a file I did not touch (task 1.5/1.6 area). None are mine.
- Genre/universe/media conditional grep over my files: no matches.
- CR/LF: new files all LF. CRLF kept and balanced: `entities/page.tsx` 104/104, `entities/[entityId]/page.tsx` 133/133, `account-export.ts` 205/205, `database.types.ts` 3280/3280. LF: `account-deletion.ts`, `user-menu.tsx`, `tasks.md`.

## Skipped / deviations
- Not run: rls_coverage.sql, migration, CLI, build, hosted Supabase.
- Library images over 2 MB are skipped when copying into a story (story limit), reported with a reason.
- A player's claim goes through `assignEntity`, which needs owner/gm, so players always get the "created unclaimed" notice (as D7 specifies).
- `saveEntityToLibrary` uses casts on `entities` columns. D8 user-scoped reads depend on member select policies for entities, `entity_reference_images` and storage (policy bodies not read).
- Settings and story UI have no component tests.
- Gotcha for later agents: run vitest from PowerShell, not Git Bash (`/c/...` cwd breaks vitest).

## Open questions
- Should "Save to my library" be limited to owner/gm/the controller rather than any member?
- Tasks 2.7 and 3.5 (RLS run, build) are left for the Manager.
