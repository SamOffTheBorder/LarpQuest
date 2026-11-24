## Context

What exists today, read from the migrations and code on 2026-11-24:

| Area | Current state | Source |
|---|---|---|
| Story roles | `story_members.role` in `owner`, `gm`, `player`, `spectator`. Client writes revoked; writes go through server/RPC | `20260812000001`, `20261123000023`, `lib/engine/membership.ts` |
| Site-level roles | None. `profiles.creator_enabled` is a site-level capability flag for streamer/viewer-poll features | `20261123000014` |
| Character sheets | `entities.data` is opaque jsonb, readable by every member; `search_vector` is a generated column over all of `data` | `20260812000002`, `20260823000003` |
| Entity history | `entity_history` is append-only and readable by every member | `20260812000002` |
| GM-only material | `universe_version_private` and `chapter_private_flags`, read via `can_read_private_story` (owner/gm). The engine reads through service-only RPCs | `20261122000002` |
| Schema fields | 11 primitives sharing `baseFieldSchema {key,label?,required?}`, each `.strict()`; no visibility | `lib/engine/schema.ts` |
| Profiles | `profiles(id, username)`; `profiles_select` is `using (true)` for any signed-in user | `20260824000008` |
| User prefs | `user_preferences`, self-only RLS (appearance theme etc.) | `20260824000001` |
| Invites | Token links with role and expiry; no addressee | `20260820000001` |
| Voice | `voice_cast` (unapplied migration) chooses which characters are voiced. The sidecar holds the voice assignments. `voice_caster` auto-casts via a StoryForge route. The snapshot route sends `data.description` only | `20261123000030`, `voice-lab-revamp/design.md`, `voice-lab/snapshot/route.ts` |
| Exports | Story export (markdown/pdf/epub) via `export_jobs`; GM content only for owner/gm; no single-sheet export | `lib/engine/export.ts` |
| Moderation | `story_reports` are story-level, reviewed by owner/gm; no site moderator | `20260820000002`, `20260825000001` |

Security-definer helpers follow the pattern from `20260813000001`: fixed `search_path = public, pg_temp`, execute revoked from `public` and `anon`, granted only to `authenticated` and/or `service_role` as stated. Engine code running with the service role checks membership itself (`membership.ts`).

## Goals / Non-goals

Goals and non-goals are in `proposal.md`. The rule that matters most is that **every new private datum lives in a table whose RLS is created in the same migration**. Nothing here relies on app-level stripping of member-readable rows.

## 1. Shared building blocks

### 1.1 Private-read helpers

Two narrow security-definer functions, executable by `authenticated` and `service_role`:

- `can_read_player_private(target_story uuid, subject_user uuid) returns boolean`. True when the caller is a member of `target_story`, and either:
  - the caller is `subject_user`; or
  - the caller's role is `owner` or `gm` **and** the caller does not have no-peek on (section 4).
- `can_read_entity_private(target_entity uuid) returns boolean`. Resolves the entity's story and `controlled_by`. True when the caller is a member, and either:
  - the caller is the controller; or
  - the caller is an owner or GM without no-peek.

Before slice 5 ships, the no-peek clause is absent. Slice 5 redefines both functions with `create or replace` in its own migration.

The controller clause wins over no-peek. A GM who controls a character still sees that character's private sections.

### 1.2 Engine reads

The engine (turn pipeline, validator, Voice Lab routes) reads private tables only through service-only RPCs:

- `engine_private_notes_for_story(story)`
- `engine_private_fields_for_story(story)`

Execute is granted to `service_role` only. The TypeScript wrappers call `assertMember` (or run inside an already-authorized engine job) before use. A human-facing page MUST NOT render data obtained through these RPCs. Task 4.9 audits this.

### 1.3 Mechanical leak flag

After a chapter is generated, a pure function `findPrivateLeaks(prose, privateTexts)` looks for verbatim private text in the prose. It normalizes whitespace and case, and only matches spans of at least 24 characters, so short common words never match.

When it finds a match, it adds a GM-only consistency flag through the existing `publish_chapter_with_private_flags` path. The flag names the note id or the field key, never the matched text. It does **not** block or delay publication (rule 2 spirit). This is a mechanical check, not a semantic guarantee.

## 2. Private player-to-GM notes (slice 3)

### Data model and migration

`supabase/migrations/<ts>_player_gm_notes.sql` creates:

```
player_gm_notes(
  id uuid pk default gen_random_uuid(),
  story_id uuid not null references stories on delete cascade,
  author_id uuid not null references auth.users on delete cascade,
  entity_id uuid null references entities on delete set null,   -- optional "about my character"
  body text not null check (char_length(body) between 1 and 4000),
  share_with_gm boolean not null default true,
  share_with_narrator boolean not null default true,
  status text not null default 'open' check (status in ('open','acknowledged','withdrawn','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (share_with_gm or share_with_narrator)
)
```

- Index on `(story_id, status)`.
- `share_with_gm = false` makes a "narrator only" note: no human GM can read it. This is the option the owner described for the case where the GM is also playing.

### RLS (in the same migration)

- **select:** either `author_id = auth.uid()` and the author is a member, or `share_with_gm` and the caller passes the owner/GM half of `can_read_player_private(story_id, author_id)`.
- **insert:** `author_id = auth.uid()`, caller is a member with role in `owner`, `gm` or `player` (not `spectator`), and `status = 'open'`.
- **update:** author only, while `status = 'open'`. A guard trigger allows only `body`, `entity_id`, `share_with_gm`, `share_with_narrator`, and `status` going to `withdrawn`.
- GM status changes (`acknowledged`, `archived`) go through RPC `set_player_note_status(note, status)`. It is security definer and requires the caller to be an owner/GM who can read the note.
- **No delete policy.** Withdrawn notes stay. Account deletion cascades, as today.

Not added to the realtime publication in v1.

### Readers

The full reader inventory for notes and private sheet values is in section 6.

### Narrator use

Context assembly gains an optional input, `privateNotes`. It includes only notes where:

- `share_with_narrator` is true;
- `status` is `open` or `acknowledged`; and
- the author is still a member.

The notes are newest first and capped at 2,000 characters per author and 8,000 per turn. They render in a block labelled "Private player notes for the GM. Use them to steer the story. Do not quote them or reveal them as fact to other characters." Each note body goes through the shared untrusted-content fence (`prompt-safety`). Notes are player-authored text and carry the same injection risk as submissions.

### UI placement

- Story page sidebar: a "Note to GM" button for non-spectators opens a small form with a body, an optional "about" character picker, and two checkboxes ("GM can read", "Narrator can use"). The author's notes list shows status.
- GM side: a "Player notes" panel on the story page for owner/GMs, grouped by author, with Acknowledge and Archive actions. Under no-peek it shows only a count ("3 notes hidden by no-peek").

## 3. Private character-sheet sections (slice 4)

### Schema

`baseFieldSchema` gains `visibility: z.enum(['table','controller']).optional()`. Omitted means `table`.

`controller` means readable by the character's controller and the GM side (minus no-peek GMs), and not by other players, spectators or share links.

The universe schema decides which fields are private. Engine code never names a field key or a genre. Field definitions live in immutable universe versions, so making a field private means publishing a new version. The versioned world-edit and upgrade flow covers that.

### Storage and migration

`supabase/migrations/<ts>_entity_private_fields.sql` creates:

```
entity_private_fields(
  entity_id uuid not null references entities on delete cascade,
  story_id uuid not null references stories on delete cascade,
  field_key text not null,
  value jsonb not null,
  updated_by uuid null references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  primary key (entity_id, field_key)
)

entity_private_history(
  id uuid pk default gen_random_uuid(),
  entity_id uuid not null references entities on delete cascade,
  story_id uuid not null references stories on delete cascade,
  entity_history_id uuid not null references entity_history on delete cascade,
  field_key text not null,
  old_value jsonb null,
  new_value jsonb null,
  applied_by uuid null,
  is_reversal boolean not null default false,
  created_at timestamptz not null default now()
)
```

RLS:

- Both tables: select is `can_read_entity_private(entity_id)`.
- No client insert, update or delete policies.
- Writes go only through security-definer RPC `set_entity_private_field(entity, key, value)`. It requires the caller to be the controller or an owner/GM, requires `key` to be a `controller`-visibility field of the entity's type in the pinned schema, and validates `value` against that field's primitive with the same rules as public fields. It then upserts the value, appends an `entity_history` row whose diff is the redacted marker `{"private_field_changed": "<key>"}`, and appends a full `entity_private_history` row linked to it.
- History is append-only. Rollback writes compensating rows in both tables, with `is_reversal = true` (rule 3).

### Keeping private values out of `entities.data`

A `BEFORE INSERT OR UPDATE` trigger on `entities` rejects any top-level `data` key that the story's pinned schema marks `controller` for that entity type. Without it, a member could write a private value back into the public column through the API, because `entities_update` allows controllers and unclaimed-plus-member writes.

The trigger reads field visibility from schema data. It does not branch on any type name.

`search_vector` is a generated column, so moving a value out of `data` removes it from search automatically. `entity_private_fields` is never indexed.

### Moving existing sheets

There is no automatic move. The owner marks the fields private in a new universe version, upgrades the story, and presses "Move private values" on the story's World page. That calls service-only `move_entity_values_to_private(story)`.

In one transaction per story, for each entity whose type has `controller` fields present in `data`, it:

1. inserts the value into `entity_private_fields`;
2. removes the key from `data`;
3. appends an `entity_history` row with the redacted diff `{"moved_to_private": ["<key>", ...]}`, carrying no value; and
4. appends one `entity_private_history` row per key, with the value.

The move is idempotent: a second run finds nothing to move. It is reversible by the compensating move-back RPC (owner only), which writes both histories again.

**Historical exposure, stated plainly.** Earlier `entity_history` rows (import, prior edits) already contain these values in clear, and published prose may mention them. Rule 3 keeps that history append-only, so the move protects future reads, not the past. Options are in Q1. The default is to leave history untouched and tell the owner which entities had prior exposure. The move function returns that list.

The imported campaign config currently maps a character-sheet secret heading to an ordinary data key. After this slice, the importer routes any key whose target field is `controller`-visible to `entity_private_fields`, through the same RPC, at import time.

### Model-facing handling

| Role | Gets private sheet values? | Rule |
|---|---|---|
| `narrator` | Yes | Fenced "GM-only character notes" block; same handling as private canon |
| `validator` | Yes, as constraints | Its report is GM-visible. Any player-visible text it produces passes `findPrivateLeaks` and is redacted |
| `extractor` | No | Diffs that target a `controller` key are dropped and logged. Private sections change only by player/GM edit in v1 |
| `summarizer` | No | Input is published prose only, as today |
| `character_designer` | Only when the requesting user can read them | Runs with the requester's view |
| `illustrator` | No | Images are table-visible |
| `voice_caster` / Voice Lab snapshot | No | The sidecar is not RLS-aware |
| `gatekeeper`, `moderator`, `embedder` | No | Not needed |

### UI placement

- Entity page: private fields render in a "Private (you and the GM)" card under the public sheet. Fields use the same field editors, which save through the RPC.
- Other players see the card heading with "Hidden" and no values, and no field labels beyond what the public schema shows.
- No-peek GMs see "Hidden by no-peek".

## 4. GM no-peek mode (slice 5)

### Data model and migration

`supabase/migrations/<ts>_gm_no_peek.sql` creates:

```
story_gm_privacy(story_id uuid references stories on delete cascade,
                 user_id uuid references auth.users on delete cascade,
                 no_peek boolean not null default false,
                 updated_at timestamptz not null default now(),
                 primary key (story_id, user_id))

story_gm_privacy_events(id uuid pk, story_id, user_id, no_peek boolean not null,
                        changed_at timestamptz not null default now())
```

RLS:

- **select on both:** `is_story_member` via a narrow helper. Every member can see whether each GM has no-peek on and when it changed. That visibility is part of the guarantee.
- **No client writes.** RPC `set_gm_no_peek(target_story, enabled)` (security definer, `authenticated`) requires the caller to be an owner or GM, upserts the caller's own row, and appends an event row. It cannot set another user's flag.
- The same migration redefines `can_read_player_private` and `can_read_entity_private` to exclude owner/GMs whose `no_peek` is true.

### What no-peek hides from that human GM

Enforced by RLS:

- private sheet sections of characters the GM does not control;
- private notes (bodies and metadata beyond a count); and
- `entity_private_history`.

What the engine still uses: everything. The narrator and validator read through service-only RPCs that do not consult the flag.

What no-peek does **not** hide, and the UI says so next to the toggle:

1. **Published chapter prose**, which may reflect a secret the narrator used.
2. **Other players' pending submissions.** `submissions_select` is member-wide, so other players see them too; hiding them only from the GM would be theatre. See Q4.
3. **Leak flags.** These are shown as counts without content.
4. **Anything the GM reads after switching no-peek off.** Switching off takes effect immediately and is logged in the member-visible event list.
5. **Anything readable by whoever operates the database or holds the service-role key.** On this project the owner runs the local Supabase stack, so no-peek is enforced self-restraint against the app and the member API, not a cryptographic or operator-proof guarantee.

### UI placement

- Story Settings: a toggle for owner/GMs, "Don't show me players' private material", with the five caveats above in one short list.
- Members page: an eye-slash badge next to each GM with no-peek on, plus a "Privacy changes" history list.
- Hidden material is replaced by placeholders, never silently omitted. This keeps the GM aware that something exists.

## 5. Honest guarantees summary

| Threat | Protected? |
|---|---|
| Another player reading my private notes or sheet sections via UI or API | Yes, RLS |
| A no-peek GM reading them via UI or API | Yes, RLS, while no-peek is on; switching off is visible to the table |
| A share-link viewer | Yes. No share-link path reads these tables |
| The narrator inferring a secret in prose | No. Mechanical verbatim-leak flag only |
| DB operator or service-role holder | No |
| Values already in `entity_history` before the move | No, unless Q1 is decided otherwise |
| Prompt and response logging | Yes, only if no code logs assembled prompts. Task 4.10 audits Sentry and console logging for prompt bodies |

## 6. Reader inventory

Applies to private notes (N) and private sheet values (S).

| Reader / path | N | S | Mechanism |
|---|---|---|---|
| Note author | Yes | n/a | RLS |
| Character controller | n/a | Yes | RLS (`controlled_by`) |
| Story owner/GM, no-peek off | Yes if `share_with_gm` | Yes | RLS helper |
| Story owner/GM, no-peek on | Count only | Placeholder only | RLS helper |
| Other players | No | No | RLS |
| Spectators | No | No | RLS |
| Share-link viewers | No | No | No path reads these tables |
| Narrator (`narrator`) | Yes if `share_with_narrator` | Yes | Service-only RPC, fenced block |
| Validator (`validator`) | No | Yes, as constraints | Service-only RPC; player-visible output passes leak redaction |
| Extraction (`extractor`) | No | No | Not passed; private-key diffs dropped |
| Memory and summaries (`summarizer`, `embedder`) | No | No | Input is published prose only |
| Illustrator, gatekeeper, moderator | No | No | Not passed |
| Character AI assistant (`character_designer`) | No | Only if the requester can read them | Requester-scoped read |
| Full-text search (`search_story`) | No | No | Not indexed; values removed from `data` |
| Story export, players | No | No | Excluded |
| Story export, owner/GM | No (Q8) | Yes if the requester can read them (RLS read) | Requester-scoped |
| Character-sheet export | No | Yes if the viewer can read them | RLS read with the user's session |
| Account data export | Own notes | Values the user last wrote (`updated_by`) | Self |
| Voice Lab snapshot and cast-voices | No | No | Snapshot builder takes public fields only |
| Realtime | No | No | Not in the publication |
| `entity_history` (member-readable) | n/a | Redacted marker only | RPC writes the marker; values go to `entity_private_history` |
| DB operator / service role | Yes | Yes | Not protectable (section 5) |

## 7. Character-sheet export (slice 1)

- **Route:** `apps/web/src/app/api/stories/[storyId]/entities/[entityId]/sheet-export/route.ts`, `GET ?format=markdown|json&private=include|exclude`.
  - It uses the user-scoped Supabase client, so RLS decides what is readable. Private values come from `entity_private_fields` once slice 4 exists, and are empty when unreadable.
  - Responses carry `Content-Disposition: attachment` and `Cache-Control: no-store`.
  - Requires sign-in and membership. Spectators may export public sheets.
- **Pure formatter:** `apps/web/src/lib/export/character-sheet.ts`.
  - `FIELD_FORMATTERS: Record<FieldPrimitive, ...>` dispatches on primitive type, never on genre.
  - Fields come out in schema order with labels.
  - The private section is last, under "Private (visible to you)".
  - With `private=include`, the filename gains a `-with-private` suffix, so an exported file's sensitivity is visible from its name.
- **JSON:** `{ format: "storyforge.character-sheet", version: 1, exportedAt, story: {id,title}, entity: {id,type,name,status}, fields: [{key,label,type,value}], privateFields?: [...] }`.
  - Validated by the Zod schema `characterSheetExportV1` before it is returned.
  - This is the stable contract for "export anywhere else" and for a possible future import.
- **Not included:** reference images (signed URLs expire), history, notes.
- **UI:** an "Export sheet" button on the entity page header, with a menu offering Markdown, JSON and an "Include private sections" checkbox. The checkbox only appears when the viewer can read some.
- **Before slice 4:** the export contains whatever `data` contains, which every member can already read. That is no new exposure.

No model call, no job table, no storage.

## 8. Roles (slice 2, plus `site_roles` in slice 9)

### Current roles

| Level | Name | Stored | Grants |
|---|---|---|---|
| Story | owner | `story_members.role` | All story powers, including settings, deletion and no-peek |
| Story | gm | `story_members.role` | Run turns, manage invites and members, read GM-only material |
| Story | player | `story_members.role` | Control characters, submit, write private notes |
| Story | spectator | `story_members.role` | Read-only |
| Site | creator (capability) | `profiles.creator_enabled` | Streamer and viewer-poll features in stories where the user plays |
| Site | admin / moderator | **missing** | n/a |

### Mapping the owner's words

- **GM** is the existing story role. The owner is the lead GM, and `gm` is a co-GM. No new story role is needed.
- **Admin** is a site-level operator/moderator. It is missing today and needed for avatar moderation and cross-story abuse handling.
- **Content creator** is already a site capability (`creator_enabled`). It is ambiguous with "universe author" (Q9). Either reading stays a capability flag, not a role.

### Recommended model

- **Story roles** stay exactly as they are, in `story_members`.
- **Site roles** go in a separate table, `site_roles(user_id, role check in ('admin','moderator'), granted_by, granted_at, revoked_at, primary key (user_id, role))`.
  - Select own rows only; no client writes.
  - Granted by the owner with a documented service-role SQL snippet in `docs/.../local-deployment.md`.
  - Helper `has_site_role(role)` is security definer, `authenticated`.
- **Capabilities** (`creator_enabled`) stay boolean flags on the profile.
- **No conflation:**
  - a site admin gets **no** read access to story content or private material;
  - a story owner gets no site powers; and
  - the checks use separate helpers (`is_story_role`, `has_site_role`), never one combined role column.

The `site_roles` table is created in slice 9 with its first consumer, avatar moderation, so no unused table ships. Slice 2 is docs and labels only: a roles section in the architecture docs, role descriptions on the Members page, and the creator switch labelled "Creator mode (streaming features)".

## 9. Player profiles (slices 6 to 9)

### 9.1 Profile settings (slice 6)

`player_profile_settings` holds:

- `user_id` (primary key, references `auth.users`, on delete cascade);
- `default_voice_description` (text, at most 500 characters);
- `default_voice_id` (text, at most 120 characters, nullable);
- `appearance_description` (text, at most 2,000 characters); and
- `updated_at`.

RLS is self-only for select, insert and update, with no delete. It is kept apart from `profiles`, which co-members can read, so these stay private until the user copies them into a character.

- **Page:** new `settings/profile`, linked from the user menu. It holds the avatar (slice 9), default voice and appearance.
- **Character use:** on the entity page of a character they control, "Fill from my profile" copies the appearance text into a chosen field, public or private. It writes through the normal edit path, with an `entity_history` row.
  - The text is copied, not linked, so later profile edits never silently change canon.
  - `character_designer` may receive the text as fenced untrusted input when the user asks for AI help.
- **Account data export** includes the row.

### 9.2 Player-chosen character voice (slice 7; depends on `voice-lab-revamp`)

`character_voice_choices` holds:

- `entity_id` (primary key, references `entities`, on delete cascade);
- `story_id`;
- `chosen_by`;
- `voice_description` (at most 500 characters);
- `voice_id` (nullable, at most 120 characters); and
- `updated_at`.

RLS:

- **select:** `is_story_member`. A voice is heard by the whole table anyway.
- **Writes:** only via RPC `set_character_voice(entity, description, voice_id)` / `clear_character_voice(entity)`. The caller must be the entity's controller (Q3: whether owner/GM may also override).
- Each write appends an `entity_history` row (rule 3).

Precedence, highest first:

1. the controlling player's per-character choice;
2. a GM manual assignment in the sidecar;
3. `voice_caster` auto-casting.

The player's profile default voice is never applied implicitly. "Use my default voice" copies it into (1), so the GM and auto-cast state stay predictable.

Mechanics:

- The snapshot adds `voice?: { description, voiceId?, lockedBy: "player" }` per character.
- The cast-voices route removes locked characters from the `voice_caster` input. Its Zod output parse also drops any mapping for a locked character id.
- The sidecar honours `lockedBy: "player"`. When the `voiceId` is unknown to its library, it shows the player's description to the GM and keeps the character unassigned rather than auto-picking.
- Releasing control does not erase the choice. A new controller may overwrite it.

The player cannot see the sidecar's voice library, because it runs on the GM's machine. A catalogue sync is a later option (Q10).

### 9.3 Invite by username (slice 8)

Migration `<ts>_username_invites.sql`:

- `story_invites` gains:
  - `invitee_user_id uuid null references auth.users on delete cascade`;
  - `invitee_label text null`, the username exactly as typed, shown only to the inviter side;
  - `intended_entity_id uuid null references entities on delete set null`; and
  - `declined_at timestamptz null`.
- New select policy: `invitee_user_id = auth.uid()`, so the invitee sees their own pending invites. The existing owner/GM policy is unchanged.
- RPC `invite_by_username(target_story, username, role, intended_entity)`, security definer:
  - the caller must be an owner or GM;
  - it is rate-limited per inviter, 30 per hour, following the share-link rate-limit precedent;
  - it resolves `lower(username)`, then **always** inserts a row (with `invitee_user_id` null when no account matches) that expires in 14 days; and
  - it returns the same `{ status: "sent" }` whether or not the username exists or is already a member.
  - The inviter's list shows the typed label and "pending" for every row, so the inviter never learns whether the account exists.
- RPCs `accept_username_invite(invite)` and `decline_username_invite(invite)` require `invitee_user_id = auth.uid()`. Accepting:
  - inserts the membership;
  - sets `joined_via_invite`; and
  - if `intended_entity_id` is still unclaimed, assigns control to the new member with an `entity_history` row.
  - If the character has been claimed meanwhile, the user joins without it and sees a notice.
- **Narrow `profiles_select`** in the same migration to `id = auth.uid() or shares_story_with(id) or creator_enabled`. `shares_story_with` is a security-definer helper. The `creator_enabled` clause keeps public creator pages working; task 8.2 verifies this against `lib/creator/settings.ts` and the `viewers` routes.
  - Until this policy is narrowed, any signed-in user can list every username, so a uniform invite response alone would not prevent enumeration.
- **Residual leak:** choosing a username on `settings/account` still reveals "taken". That is inherent to unique handles; it is rate-limited and documented.
- **UI:**
  - Members page: an "Invite by username" field next to the link invites.
  - Dashboard: a "Pending invitations" list with Accept and Decline.
  - Story creation and campaign import: an optional "Players" step mapping each character to a username. It runs after the entities exist and uses the same RPC with `intended_entity_id`.

### 9.4 Profile pictures (slice 9)

Migration `<ts>_profile_avatars.sql`:

- `profiles.avatar_path text null` and `profiles.avatar_updated_at timestamptz null`.
- Storage bucket `profile-avatars`:
  - `public = false`;
  - `file_size_limit = 1048576` (1 MB);
  - `allowed_mime_types` limited to `image/png`, `image/jpeg` and `image/webp`; SVG and GIF are refused, SVG because of script risk.
- Fixed object name `<user_id>/avatar`, written with upsert, so replacing a picture leaves no orphan.
- Storage policies:
  - insert and update when `(storage.foldername(name))[1] = auth.uid()::text`;
  - select for the owner, for `shares_story_with(folder uuid)`, or for `has_site_role('moderator')` or `has_site_role('admin')`;
  - no delete policy.
- `site_roles` and `has_site_role` are created here (section 8).
- RPC `moderator_clear_avatar(user, reason)` clears `avatar_path` and appends a `site_moderation_events` row. That table has select for site roles only and is append-only. The object is kept for review, not deleted.
- **Client:** resizes to 512x512 WebP in a canvas before upload. No new npm dependency.
- **Server action:** checks magic bytes and size before recording `avatar_path`.
- **Display:** server-generated signed URLs (1 hour), with `avatar_updated_at` as the cache key. Shown in the user menu, the members list, submission author chips and "Played by" on entity pages. Initials appear as a fallback.
- **Moderation reality:** until the owner grants a site role, the owner as operator is the only moderator. Story GMs can remove a member but cannot clear a site-wide avatar (Q6).

### 9.5 Avatars on the map (slice 10, blocked)

Depends on `procedural-world-map` stage C (story map, canonical pins, current-location references) and stage D (geography in context).

When unblocked:

- each player's controlled character's current-location pin renders with that player's avatar, falling back to the character's reference image or initials (Q11);
- "relative to each other" uses that change's route distance; and
- visibility follows map RLS, since fog-of-war is a non-goal there.

No design is committed here beyond this dependency note.

## 10. Failure behaviour

| Situation | Behaviour |
|---|---|
| Narrator call times out, returns invalid output, or exhausts retries | Unchanged from today: the turn is `failed` and retryable. Notes and private fields are untouched inputs; submissions persist (rule 4) |
| Leak check throws | Logged, no flag written, publication proceeds |
| `voice_caster` output maps a locked character | The Zod post-parse drops that entry. If the output is invalid after one retry with the error appended, a typed error is returned and nothing is assigned. `usage_log` is written for both attempts (rules 7 and 8) |
| Extractor diff targets a private key | That key's diff is dropped and logged; the rest applies. Extraction is never retried for this reason |
| `set_entity_private_field` with an unknown or non-private key, or an invalid value | Typed error; no rows written |
| `move_entity_values_to_private` fails partway | The transaction rolls back; nothing is moved; it can be retried |
| Sheet export of an entity the caller cannot read | 404, the same as any other unreadable entity |
| Avatar too large, wrong type or bad magic bytes | Rejected before `avatar_path` is set; the old avatar is kept |
| Invite rate limit hit | Uniform "try again later", the same for any username |
| Accept on an expired, revoked or declined invite | Typed "invite no longer valid"; no membership |

No new model call or role is added. Existing calls keep their declared roles, `model_config` resolution, Zod parsing and `usage_log` rows.

## 11. Testing

- **SQL** (`supabase/tests/`): one file per migration (`player_gm_notes.sql`, `entity_private_fields.sql`, `gm_no_peek.sql`, `player_profile_settings.sql`, `character_voice_choices.sql`, `username_invites.sql`, `profile_avatars.sql`). Each sets JWT claims for:
  - the author or controller;
  - another player;
  - a spectator;
  - an owner/GM with no-peek off and on;
  - a non-member; and
  - `service_role`,

  and asserts select/insert/update outcomes. The suite then runs `rls_coverage.sql` and the advisors.
- **Vitest:**
  - schema visibility parsing;
  - the entity-update router (private versus public keys);
  - `findPrivateLeaks`;
  - context assembly with and without notes and private fields, checking fencing and caps;
  - sheet formatters for each of the 11 primitives;
  - JSON export Zod round-trip;
  - snapshot excluding private fields and carrying `lockedBy`;
  - cast-voices dropping locked characters;
  - the invite RPC wrapper returning an identical shape for unknown and known usernames;
  - avatar magic-byte checks.
- **Grep checks:**
  - no reference to the private tables from share-link, search, summarizer, illustrator or snapshot modules; and
  - no genre, universe or media literal added to engine code.

## 12. Slices and dependency order

| # | Slice | Migration | Depends on | Phase note |
|---|---|---|---|---|
| 1 | Character-sheet export | No | n/a | Phase 8 polish |
| 2 | Role model docs and labels | No | n/a | Phase 8 polish |
| 3 | Private player-to-GM notes | Yes | n/a | Phase 5 extension |
| 4 | Private sheet sections | Yes | 3 (helper pattern) | Phase 5/6 extension |
| 5 | GM no-peek | Yes | 3, 4 | Phase 5/6 extension |
| 6 | Profile settings (voice and appearance) | Yes | n/a | Phase 8 polish |
| 7 | Player-chosen character voice | Yes | 6, `voice-lab-revamp` (voice_cast applied, cast route) | Phase 8 polish |
| 8 | Invite by username | Yes | n/a (6 optional) | Phase 5 extension |
| 9 | Profile pictures and `site_roles` | Yes | 2 | Phase 8 polish |
| 10 | Avatars on the map | Later | 9, `procedural-world-map` C and D | Phase 8+; blocked |

Slices 1, 2, 6 and 8 are independent and can run in parallel. Slice 4 is the largest; split it into the 4a schema/storage/RPC and the 4b move/import/UI tasks. Nothing is pulled forward from an unfinished build-plan phase.

## 13. Open questions (with recommendations)

| # | Question | Recommendation |
|---|---|---|
| Q1 | Values already in `entity_history` and prose before the move | Leave history append-only. Report the affected entities to the owner, and treat those specific secrets as already table-known. A redaction of old diffs would be a one-time, owner-approved exception to rule 3, logged; not recommended |
| Q2 | Ship "narrator only" notes (`share_with_gm = false`) in slice 3? | Yes. It costs one column and is the cleanest answer for a GM who also plays |
| Q3 | May owner/GM override a player's chosen voice? | No by default; they can talk to the player. Add a story setting later if needed |
| Q4 | Hide other players' pending submissions from everyone until lock ("sealed submissions") | A separate follow-up change touching `submissions_select`; out of scope here |
| Q5 | Should newly promoted GMs start with no-peek on? | No. Default off, with the members-page badge making state visible |
| Q6 | Should a story GM be able to hide a member's avatar inside their story? | Not in v1. Report it to the site moderator, or remove the member |
| Q7 | Server-side avatar re-encoding (strips metadata, normalizes format) | Needs an image library (new npm dependency, owner approval). v1 relies on client re-encode plus magic-byte and size checks |
| Q8 | Should owner/GM story exports include private player notes? | No. Notes are correspondence, not story content. Private sheet sections are included only for a requester who can read them |
| Q9 | Does "content creator" mean the existing streamer creator mode, or a universe author/publisher? | Keep the creator capability as is. If universe publishing needs gating, add a second capability flag, not a role |
| Q10 | Let players pick from the GM's sidecar voice library | Later: the GM's Voice Lab session posts its voice list to a story-scoped catalogue table. v1 uses description plus free-text id |
| Q11 | On the map, show the player's avatar or the character's portrait? | Character portrait with a small player-avatar badge. Decide when slice 10 unblocks |
| Q12 | Should the leak flag also scan validator and summary output? | Validator output yes (slice 4). Summaries never receive private input, so no |
