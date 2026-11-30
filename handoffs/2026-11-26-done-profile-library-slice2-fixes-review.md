# Done: review of profile library slice 2 fixes

- **Reviewer:** Claude Opus subagent, which did not author this code
- **Brief:** `handoffs/2026-11-26-reviewer-profile-library-slice2-fixes.md`
- **Date:** 2026-11-26

## Verdict

**APPROVE.**

There are no High or Medium findings. The six Low items below are small cleanups. None of them blocks the slice.

## Ranked findings

| # | Sev | File:line | Finding | Mark |
|---|---|---|---|---|
| 1 | Low | `apps/web/src/app/stories/[storyId]/entities/library-actions.ts:29-31` | The `InsufficientRoleError` text still reads "Only the story owner, a GM or the character's player can save it to a library." That no longer matches the 2026-11-26 ruling, which lets every member save. The path is now practically unreachable, since `assertMember` runs first, but the text is wrong. Reword it or drop the branch. | fix-now |
| 2 | Low | `apps/web/scripts/copy-story-characters-to-library.ts:9-10` | The header comment still says "--owner must be the story owner, a GM, or the player who controls the entity". It should say any story member. | fix-now |
| 3 | Low | `apps/web/src/lib/profile/story-copy.test.ts` (all `saveEntityToLibrary` tests) | Every test passes the same fake as `db`, `libraryDb` and `service`. So the Manager's read/write split (story reads through the service role, library writes through the user client) is untested: routing a library write through `db` would still pass. Add one test with distinct fakes that fails if a library insert or upload goes anywhere but `libraryDb`, or a story read goes anywhere but `db`. | fix-now |
| 4 | Low | `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx:50` vs `apps/web/src/lib/profile/story-copy.ts:262` | The button is gated on `isCharacterType(entity.type)`, but the server accepts `isCharacterLike(schema, type)` when the story has a schema. A character-like universe type not named "character" can be saved by the server but gets no button. This predates the change; it is a missed affordance, not a hole. | owner-decision (fix now or log for later) |
| 5 | Low | `supabase/migrations/20261126000001_*` bucket vs `apps/web/src/lib/profile/characters.ts:24` | F3 lowered the app limit to 2 MB (`MAX_PROFILE_IMAGE_BYTES = MAX_REFERENCE_IMAGE_BYTES`), but the bucket's `file_size_limit` is still 5 MB. The app check is the gate, so this is defence in depth only. A later migration could align it. | owner-decision |
| 6 | Low | `supabase/migrations/20261124000001_policy_helpers_and_storage.sql` header | The header still says "DRAFT ... Not applied", but the file sits in the migrations folder. The user-scoped library writes are safe only when this migration is applied: it removes every `storage.objects` policy that calls the revoked `is_story_member`. Confirm it is applied on every target, then update the header. | fix-now (header); verify applied |

## Q1: are F2-F6 and F8 done as briefed?

Yes.

- **F2** (`story-copy.ts:154-160`): `createEntity` gets `controlledBy: isOwnerOrGm ? null : userId`, and no `assignEntity` call follows.
- **F3** (`characters.ts:24`, message at L241): the limit is now 2 MB.
- **F4**: `describeImageFailures` is in the new `src/lib/profile/image-messages.ts` and is used in `library-buttons.tsx` L9, L23-26, L83 and L122. It has its own test, `image-messages.test.ts`.
- **F5** (`story-copy.ts:262`): stories with no universe now fall back to `isCharacterType`.
- **F6** (`story-copy.ts:281-300`): the `skipIfExists` lookup reads through `libraryDb`. The CLI passes `skipIfExists: true`.
- **F8** (`supabase/tests/rls_coverage.sql:72-129`): the new block fails when a table is missing. It requires RLS and all four policy commands on both library tables. Every USING and WITH CHECK clause must reference `user_id` and `auth.uid()`. I did not run this SQL, because the brief bars database runs, so it is checked by reading only.

**Spot mutations** ran in the scratch copy `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\webcopy`. Its `node_modules` is a junction and it has no `.env*` files. Before mutating, I refreshed it from the current tree and confirmed the hashes match. After each mutation I restored the file and checked its hash again (`restored: True`).

- **M1 (F5)**: replaced line 262 with `const characterLike = true;`. Result: `Tests 1 failed | 24 passed (25)`. The failing test was `F5: character check without a universe > refuses a non-character type when the story has no universe`.
- **M2 (F2)**: replaced line 159 with `controlledBy: null,`. Result: `Tests 1 failed | 24 passed (25)`. The failing test was `importLibraryCharacter > F2: a player creates the entity already controlled by them and never calls assignEntity`.

## Q2: is there an authorization or privacy hole in the two Manager changes?

No hole found.

**Change 1: every rank may save.**

- `canSaveEntityToLibrary` (`story-copy.ts:233`) now equals membership: owner, gm, player and spectator.
- `assertMember` (L245) runs before any service-role read.
- The entity read is filtered by both `id` and `story_id` (L247-252).
- Image rows are filtered by entity and story (L306-311). Each storage path is prefix-checked against `${storyId}/${entityId}/` before download (L346).
- RLS already lets every member, spectators included, read all entities and reference images (`entities_select` and `entity_reference_images_select` both use `is_story_member(story_id)`).
- The schema has no hidden fields or GM-only fields, and `entity_private_fields` does not exist.
- So a spectator copying a character gains nothing they could not already read. The button and the server rule agree.

**Change 2: service role for story reads, user client for library writes.**

- Every story-table read uses the service role, and only after the membership check.
- Every library write uses `libraryDb`, the user-scoped client: the row insert, storage upload, image row and cleanup remove.
- The library policies in `20261126000001` use only `user_id = (select auth.uid())` and `storage.foldername(name)[1] = auth.uid()::text`. No policy on those tables or that bucket calls `is_story_member`. That clears the "permission denied for function is_story_member" error, provided `20261124000001` is applied (finding 6).
- `importLibraryCharacter` reads the library through the user client and writes the story through the service role, after a membership check. It is unchanged in shape.
- The CLI uses the service role throughout, which is acceptable for an operator script.

## Q3: engine rule 1 and line endings

**Rule-1 grep** (genre, universe or media type in a conditional), run over the changed files: one hit, `story-copy.ts:75`. It is a null check on `universe_id`, not a branch on which universe it is, so it is OK.

**CR/LF counts:**

| File | CR | LF |
|---|---|---|
| `src/lib/profile/story-copy.ts` | 383 | 383 |
| `src/lib/profile/story-copy.test.ts` | 391 | 391 |
| `src/lib/profile/image-messages.ts` (new) | 0 | 15 |
| `src/lib/profile/image-messages.test.ts` (new) | 0 | 27 |
| `src/lib/profile/characters.ts` | 300 | 300 |
| `src/lib/profile/characters.test.ts` | 164 | 164 |
| `src/app/stories/[storyId]/entities/library-actions.ts` | 98 | 98 |
| `src/app/stories/[storyId]/entities/library-buttons.tsx` | 127 | 127 |
| `src/app/stories/[storyId]/entities/[entityId]/page.tsx` | 136 | 136 |
| `scripts/copy-story-characters-to-library.ts` | 104 | 104 |
| `supabase/tests/rls_coverage.sql` (project root) | 129 | 129 |
| `src/app/settings/characters/library-forms.tsx` | 0 | 198 |

Every existing file kept its CRLF endings. The two new files and `library-forms.tsx` are LF. They are internally consistent, so I raised no finding.

## Q4: checks (PowerShell, from `apps/web`)

`npx vitest run src/lib/profile`:

```
 Test Files  3 passed (3)
      Tests  44 passed (44)
VITEST EXIT 0
```

The builder reported 45 tests. The count is now 44 because the Manager rewrote the F1 tests for the every-rank ruling. They now cover a player saving another player's or an unclaimed character, a spectator saving, and a `canSaveEntityToLibrary` loop over all four roles.

`npm run typecheck`:

```
> tsc --noEmit
TSC EXIT 0
```

## Addition: the `key` on the `library-forms.tsx` edit form

`CharacterEditor` (L106-126) now has `key={JSON.stringify([character.name, character.data])}`, and its inputs are uncontrolled (`defaultValue`).

Every `useAction` calls `router.refresh()`, including the image add and remove actions. I traced each case:

- **Image add or remove:** name and data do not change, so the key stays the same. No remount happens, and text being typed is kept.
- **Successful save:** the refresh brings the saved values, and the form remounts on them. The typed text equals the saved value, so nothing is lost. The save message survives too: `save.result` state lives in the parent `CharacterEditor`, not inside the keyed form.
- **Failed save:** the data does not change, so there is no remount. The user's input is kept, along with the error message.
- **Edge case 1:** a save that normalises the input (for example trimming whitespace) remounts the form with the normalised text.
- **Edge case 2:** a refresh that pulls in another tab's change replaces unsaved edits with the server values.

Both edge cases are acceptable. **No finding.**

## Rules followed

- **Review only:** no file under review was edited. The only file written is this done note.
- **Scratch copy only:** the mutations ran only in the scratch copy.
- **Barred commands:** no build, database, SQL, git, network or model calls. I did not run the CLI or the migration.
- **Barred files:** I read no `.env` files and opened no `HunterXHunterLarp/`, `NarutoLarp/`, vault or `storyforge-import.json`.
- **Migrations:** read only.

## Open questions for the owner

- Finding 4: should the entity page show "Save to library" for every character-like universe type, matching the server?
- Finding 5: should the bucket limit be lowered to 2 MB in a follow-up migration?
