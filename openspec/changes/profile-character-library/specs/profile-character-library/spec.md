## ADDED Requirements

### Requirement: Owner-only profile character library

The system SHALL store library characters in `profile_characters`, holding a name and a `data` object of base fields only, validated on every write. RLS MUST be enabled in the migration that creates the table and MUST allow select, insert, update and delete only where `user_id` equals `auth.uid()`. This is a deliberate departure from gating through `story_members`, because a library character belongs to no story.

#### Scenario: Owner reads own characters
- **WHEN** a signed-in user lists their library
- **THEN** only rows with their `user_id` are returned

#### Scenario: Another user is denied
- **WHEN** a second user selects, updates or deletes the first user's character
- **THEN** no rows are visible or affected

#### Scenario: Universe-specific data rejected
- **WHEN** a write includes a key outside the base set
- **THEN** it fails validation and nothing is stored

### Requirement: Private library images bound to their owner's folder

Library images SHALL live in the private bucket `profile-character-images` at `<user_id>/<character_id>/<uuid>.<ext>`, limited to png, jpeg and webp up to 5 MB, with storage policies allowing a user every operation only in their own folder. A `profile_character_images.storage_path` MUST start with `<user_id>/<character_id>/`. The RLS `with check` on insert and update SHALL tie the first two path segments to the row's `user_id` and `character_id`. Tracking rows MUST have owner-only RLS in the creating migration. Image visibility has no column: library images are visible to the owner only.

#### Scenario: Owner uploads an image
- **WHEN** the owner uploads a png under their own folder
- **THEN** the object and a tracking row are created

#### Scenario: Foreign folder denied
- **WHEN** a user reads or writes under another user's folder
- **THEN** the storage policy refuses it

#### Scenario: Path in another user's folder refused
- **WHEN** a user inserts or updates an image row whose `storage_path` points into another user's folder
- **THEN** the `with check` refuses the row

#### Scenario: Path for another character refused
- **WHEN** a row's `storage_path` second segment differs from its `character_id`
- **THEN** the `with check` refuses the row

#### Scenario: Unsupported type refused
- **WHEN** a gif or a file over 5 MB is uploaded
- **THEN** the upload is refused

### Requirement: Library limits and lifecycle

A user SHALL have at most 50 library characters and each character at most 8 images. Deleting a character MUST delete its image rows and storage objects, and deleting the account MUST cascade the library rows.

#### Scenario: Character cap reached
- **WHEN** a user with 50 characters creates another
- **THEN** the create is refused with a clear message

#### Scenario: Image cap reached
- **WHEN** a character with 8 images receives another
- **THEN** the upload is refused with a clear message

#### Scenario: Delete removes images
- **WHEN** a character with images is deleted
- **THEN** its image rows and storage objects are gone

### Requirement: Use a library character in a story

Using a library character in a story SHALL require story role `owner`, `gm` or `player` and SHALL create a new character-like entity through `createEntity`, writing an `entity_history` row. Base fields whose key and type exist in the target type MUST be copied. On a key clash the stored field wins, the copy SKIPS the key and REPORTS it, and universe-specific fields MUST be left blank. Each library image MUST be copied into `entity_reference_images`. For a player, the action SHALL attempt the claim through `assignEntity` in `entity-claims.ts`, catch only the `InsufficientRoleError` that `assignEntity` throws for a non-owner, non-GM, keep the created entity and its history row, and return a "created unclaimed, ask the GM to assign it" notice; any other error from `assignEntity` MUST fail the action. This change does not alter `assignEntity`. Owner and GM imports stay unclaimed. The copy is a snapshot with no link back.

#### Scenario: Successful use
- **WHEN** a story member with role `player`, `gm` or `owner` uses a library character
- **THEN** a new entity exists with the copied base fields, an `entity_history` row, and copied reference images

#### Scenario: Non-member refused
- **WHEN** a user who is not a member of the story attempts it
- **THEN** it is refused and nothing is created

#### Scenario: Spectator refused
- **WHEN** a member with role `spectator` attempts it
- **THEN** it is refused and nothing is created

#### Scenario: Non-character-like type refused
- **WHEN** the target entity type is not character-like
- **THEN** it is refused and nothing is created

#### Scenario: Clash key skipped and reported
- **WHEN** a library key exists in the target type with a different type
- **THEN** the key is not copied and the clash is reported

#### Scenario: Player claim refused
- **WHEN** a player uses a library character and `assignEntity` throws `InsufficientRoleError`
- **THEN** the entity and its `entity_history` row remain, nothing is rolled back, and the action returns a "created unclaimed, ask the GM to assign it" notice

#### Scenario: Other claim error fails the action
- **WHEN** `assignEntity` throws an error other than `InsufficientRoleError`
- **THEN** the action fails

#### Scenario: Owner and GM imports unclaimed
- **WHEN** an owner or GM uses a library character
- **THEN** the new entity has no claimant

#### Scenario: Snapshot isolation
- **WHEN** the library character is edited after the copy
- **THEN** the story entity is unchanged, and the reverse also holds

#### Scenario: Image copy partly fails
- **WHEN** one image fails to copy
- **THEN** the entity is still created and the failed image is reported

### Requirement: Image copy re-checks the source path

The image copy helper SHALL check that a library image's `storage_path` starts with `<user_id>/<character_id>/` for the requesting user and character before any service-role read, and MUST refuse the copy otherwise.

#### Scenario: Path in another user's folder refused
- **WHEN** a tracking row names a path in another user's folder
- **THEN** the helper refuses before reading and no object is copied

#### Scenario: Own path copied
- **WHEN** the path starts with the requesting user's folder and the character's id
- **THEN** the object is copied into `entity-reference-images`

### Requirement: Save a story character to the library

Saving a story character SHALL copy only its name, base-field values and reference images that the user can already read. It MUST NOT copy universe-specific fields, private sheet sections, or controller-visible fields, which are skipped on save, and MUST enforce the library caps. On a key clash the stored field wins: a base key whose story-side field is not text is skipped and reported. It MUST NOT alter the story entity or its history.

#### Scenario: Only base fields saved
- **WHEN** a character with chakra and a backstory is saved
- **THEN** the library row has the backstory and no chakra

#### Scenario: Private content excluded
- **WHEN** the character has GM-private or controller-visible content
- **THEN** none of it appears in the library row

#### Scenario: Non-text clash key skipped
- **WHEN** a base key is a non-text field in the story's schema
- **THEN** it is not saved and the skip is reported

#### Scenario: Character cap enforced
- **WHEN** the user already has 50 characters
- **THEN** the save is refused with a message

#### Scenario: Image cap skips extras
- **WHEN** the character has more than 8 readable images
- **THEN** the save succeeds, the images beyond the cap are skipped, and the skipped images are reported

#### Scenario: Story entity untouched
- **WHEN** a character is saved to the library
- **THEN** the entity and its `entity_history` are unchanged

### Requirement: Relation to the profile appearance default

When `player_profile_settings.appearance_description` exists, the library create form SHALL prefill `appearance` from it as a one-time copy. The profile setting MUST remain unchanged and independent.

#### Scenario: Prefill
- **WHEN** a user with an appearance default opens the new library character form
- **THEN** `appearance` is prefilled and editing it does not change the profile setting

#### Scenario: No profile setting
- **WHEN** the setting does not exist
- **THEN** the form starts blank
