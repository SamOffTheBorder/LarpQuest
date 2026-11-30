## ADDED Requirements

### Requirement: Policies call granted helpers only
Every row-level security policy on a `public` or `storage` table MUST be built only from helper functions that `authenticated` can execute. Each helper SHALL be `security definer` with `search_path` pinned to `public, pg_temp`. Its execute grant SHALL be revoked from `public` and `anon` and granted to `authenticated` and `service_role`. No policy MAY call `is_story_member`, `is_story_owner` or `is_story_role`. No policy on a table other than `story_members` MAY subquery `story_members` directly. Membership tests go through `can_read_story` (any member) or `can_read_private_story` (owner or GM).

#### Scenario: Policy inventory is clean
- **WHEN** the inventory test reads `pg_policies` for the `public` and `storage` schemas
- **THEN** no policy expression references `is_story_member`, `is_story_owner` or `is_story_role`, and no policy outside `story_members` references `story_members`

#### Scenario: Unrelated bucket does not break a read
- **WHEN** a member reads an object in one storage bucket
- **THEN** the read is decided by that bucket's policy and does not fail with 42501 because of another bucket's policy

#### Scenario: Helper grants follow the standard
- **WHEN** the test checks execute privilege on `can_read_story`, `storage_object_story_id` and `can_read_chapter_media_object`
- **THEN** `authenticated` can execute each one and `anon` cannot

### Requirement: Old helpers stay revoked
`is_story_member`, `is_story_owner` and `is_story_role` MUST NOT be executable by `anon` or `authenticated`. No migration MAY re-grant them. Security definer function bodies MAY keep calling them, because those calls run as the function owner.

#### Scenario: Old helpers not executable
- **WHEN** the inventory test checks execute privilege on the three old helpers for `authenticated`
- **THEN** each check is false

### Requirement: Browser writes are refused where the server writes
For every story-content table that the application writes only through the service role or a `security definer` RPC, the insert, update and delete policies for `authenticated` MUST evaluate to `false`. Policy names are kept so that later migrations replace rather than duplicate them.

#### Scenario: Player cannot write a chapter
- **WHEN** a player with a session token inserts or updates a row in `chapters`
- **THEN** the write is refused

#### Scenario: Member cannot upload a reference image
- **WHEN** a member inserts an object into the `entity-reference-images` bucket through the session client
- **THEN** the insert is refused, and the service-role upload path is unaffected

#### Scenario: Browser export insert refused
- **WHEN** a member inserts an `export_jobs` row through the session client
- **THEN** the insert is refused

### Requirement: Chapters are readable by managers only
`chapters` rows MUST be selectable by `authenticated` only for the story's owner and GMs. This includes hidden, archived and rolled-back chapters. Players and spectators MUST NOT read any `chapters` row directly. They read chapters through server code that applies the visibility rules.

#### Scenario: Player reads no chapter rows
- **WHEN** a player selects from `chapters` for their story
- **THEN** zero rows are returned and no error is raised

#### Scenario: Manager reads hidden chapters
- **WHEN** the story's GM selects from `chapters`
- **THEN** every chapter of the story is returned, including hidden ones

#### Scenario: Outsider reads nothing
- **WHEN** a signed-in non-member selects from `chapters`
- **THEN** zero rows are returned

### Requirement: Arc direction and the world ledger are not selectable through `stories`
`authenticated` MUST NOT hold select privilege on `stories.turn_config` or `stories.world_ledger` (the ledger's premise holds GM-private triggers and hook gates). Every other column of `stories` SHALL stay selectable for members of the story. Only the story owner MAY update a `stories` row through the session client. Delete through the session client MUST be refused.

#### Scenario: turn_config refused
- **WHEN** a member selects `turn_config` from `stories`
- **THEN** the query fails with insufficient privilege

#### Scenario: world_ledger refused
- **WHEN** a member selects `world_ledger` from `stories`
- **THEN** the query fails with insufficient privilege

#### Scenario: Title still readable
- **WHEN** a member selects `id` and `title` from their story
- **THEN** the row is returned

#### Scenario: GM cannot update story
- **WHEN** a GM who is not the owner updates `stories.spend_cap_usd`
- **THEN** no row is updated

### Requirement: Chapter media visibility
A `chapter_images` or `chapter_videos` row, and its storage object, MUST be readable by a story manager. A member who is not a manager MAY read it only when the row's status is `complete` and its chapter is not hidden, archived or rolled back. A storage object with no matching media row MUST be readable by no one through the session client. `authenticated` MUST NOT hold select privilege on `chapter_images.prompt`, `chapter_images.error` or `chapter_videos.error`.

#### Scenario: Player sees only complete media of visible chapters
- **WHEN** a player selects media rows for a story with queued, failed, complete-visible and complete-hidden rows
- **THEN** only the complete row of the visible chapter is returned

#### Scenario: Manager sees all media rows
- **WHEN** the GM selects the same rows
- **THEN** all four rows are returned

#### Scenario: Hidden chapter file refused
- **WHEN** a player reads the storage object of a complete image whose chapter is hidden
- **THEN** zero objects are returned

#### Scenario: Prompt column refused
- **WHEN** a member or manager selects `prompt` from `chapter_images`
- **THEN** the query fails with insufficient privilege

### Requirement: Manager-only store for GM notes and arc direction
GM-note paragraphs and arc direction SHALL have their own tables, `chapter_gm_notes` and `story_arc_direction`. Both MUST be selectable only by story managers and MUST have no insert, update or delete policy for `authenticated`. They MUST NOT be added to the realtime publication. A `chapter_gm_notes` row SHALL reference its chapter through `(chapter_id, story_id)` so that it cannot be authorized under another story. A service-role-only backfill function SHALL copy existing data without modifying the source columns, and SHALL be safe to run more than once.

#### Scenario: Player cannot read GM notes
- **WHEN** a player selects from `chapter_gm_notes` or `story_arc_direction` for their story
- **THEN** zero rows are returned

#### Scenario: Manager reads GM notes
- **WHEN** the story's GM selects from `chapter_gm_notes`
- **THEN** the story's notes are returned

#### Scenario: Backfill copies without changing source
- **WHEN** the service role runs the backfill twice on a story whose prose contains two GM-note paragraphs and whose `turn_config` contains an arc plan
- **THEN** exactly two note rows and one arc direction row exist, and `chapters.prose` and `stories.turn_config` are unchanged

#### Scenario: Browser cannot run the backfill
- **WHEN** `authenticated` checks execute privilege on the backfill function
- **THEN** the check is false

### Requirement: Usage rows readable by their own user
A signed-in user MUST be able to read the `usage_log` rows whose `user_id` is their own, including rows with no story and rows from stories they have left. Rows of a story SHALL also be readable by that story's managers. Players MUST NOT read other users' usage rows.

#### Scenario: Own rows visible
- **WHEN** a user selects from `usage_log`
- **THEN** their own rows are returned, including a row with a null `story_id`

#### Scenario: Another player's rows hidden
- **WHEN** a player selects from `usage_log` in a story where another player has rows
- **THEN** the other player's rows are not returned

#### Scenario: Manager sees story rows
- **WHEN** the story owner selects from `usage_log`
- **THEN** every row for that story is returned

### Requirement: Storage policies scope by story folder through granted helpers
Storage policies that scope objects by their first path folder MUST parse that folder with `storage_object_story_id`. The function returns null rather than raising an error for a name that is not a UUID. Import assets MUST be readable by managers only. Entity reference images MUST be readable by any member of the story.

#### Scenario: Non-UUID folder does not error
- **WHEN** a member reads a bucket containing an object whose first folder is not a UUID
- **THEN** the read returns no row for that object and raises no error

#### Scenario: Import asset manager-only
- **WHEN** a player reads an object in the `story-import-assets` bucket under their story's folder
- **THEN** zero objects are returned, while the GM reads the object
