## Why

The owner asked on 2026-11-24 for six related things: private notes from a player to the GM; character-sheet sections that the rest of the table cannot read; a "no peeking" option so a GM who also plays can stop seeing other players' private material; a one-click character-sheet export; a clear role model ("GM, admin, content creator"); and player profiles with a picture, a default voice, a reusable appearance description, invites by site username, and later a picture marker on the map.

Today none of this has a safe home:

- `entities.data` is readable by every story member (`entities_select = is_story_member`), and `entities.search_vector` indexes the whole of `data`. The imported campaign config already maps a character-sheet "secret" heading into an ordinary `data` key, so those values are readable and searchable by the whole table.
- `entity_history` is readable by every member, so any diff that carries a secret value leaks it.
- There is no per-GM privacy preference, no site-level admin, no avatar storage, and no character-sheet export.
- `profiles_select` lets any signed-in user list every username, so invite-by-username without enumeration needs that policy narrowed first.

## What Changes

The work ships as nine independently shippable slices, smallest first (details and dependency order in `design.md` section 12). Slice 10 (avatars on the map) is recorded but blocked.

1. **Character-sheet export** (no migration). Entity page button: Markdown or JSON, built from what the viewer can already read.
2. **Role model and labels** (no migration). One documented model separating story roles from site capabilities; UI labels and docs only.
3. **Private player-to-GM notes** (migration). New `player_gm_notes` table; RLS lets the author and the story's owner/GMs read; the narrator reads through a service-only path inside an untrusted-content fence.
4. **Private character-sheet sections** (migration). Universe schema fields gain an optional `visibility`; private values move out of `entities.data` into a new RLS-protected `entity_private_fields` table with its own protected history; an owner-run, data-driven move for existing sheets.
5. **GM no-peek mode** (migration). Per-GM, per-story preference enforced in the private-read helper, with a member-visible toggle log.
6. **Player profile settings** (migration). Default voice description and reusable appearance description, private to the user.
7. **Player-chosen character voice** (migration). The controlling player sets their character's voice; precedence over GM and auto-casting. Depends on `voice-lab-revamp`.
8. **Invite by username** (migration). Narrows `profiles_select`, adds username-addressed invites with a uniform response, and optionally an intended character so an invite or an import can pre-assign a character to a friend.
9. **Profile pictures** (migration). Private `profile-avatars` bucket, size/type limits, co-member visibility, `site_roles` for moderation.
10. **Avatars on the map** (blocked). Depends on `procedural-world-map` stages C and D, which are not approved past stage A.

Build-plan phase: all eight build-plan phases are archived (2026-08-17 to 2026-08-23). This change is Phase 8 (Polish) work, extending Phase 5 (Multiplayer: members, invites, entity control) and the GM-only visibility work that followed Phase 6. It pulls nothing forward from an unfinished phase. Slice 10 depends on `procedural-world-map`, itself classed "Phase 8+ optional experiment", and stays blocked until that change's stages C and D are approved.

## Capabilities

### New Capabilities

- `private-gm-notes`: player-authored private notes to the GM side, their readers, and how the engine uses them. Distinct from the `gm-notes` capability in the `progression-view-and-gm-notes` change, which handles GM-authored note blocks inside chapter prose.
- `character-sheet-privacy`: field-level visibility, protected storage and history for private sheet values, migration of existing sheets, and model-facing handling.
- `gm-no-peek`: per-GM, per-story preference that hides players' private material from that human GM, enforced at RLS and logged visibly.
- `character-sheet-export`: one-click Markdown and JSON export of a single sheet, scoped to what the viewer may read.
- `story-and-site-roles`: the role model. Story roles stay in `story_members`; site-level roles live in a separate service-managed table; creator stays a capability flag.
- `player-profiles`: avatar, default voice and appearance description; player-chosen character voice and its precedence; invite by username without enumeration.

### Modified Capabilities

- `entity-schema`: adds optional field `visibility`.
- `story-invites`: adds username-addressed invites and an intended character.
- `context-assembly`: adds a fenced, GM-only block for private sheet values and private notes.
- `full-text-search`: states that private values and notes are never indexed.

Each is added as `## ADDED Requirements` under its existing capability name. No existing requirement text is replaced.

## Impact

- **Migrations (one per slice that needs one):** `player_gm_notes`; `entity_private_fields` + `entity_private_history` and the narrow helpers; `story_gm_privacy` + `story_gm_privacy_events`; `player_profile_settings`; `character_voice_choices`; `story_invites` columns + narrowed `profiles_select`; `profiles.avatar_path`, `profile-avatars` bucket, `site_roles`. Each creates its RLS in the same file (rule 5).
- **Code areas:** `lib/engine/schema.ts`, `lib/engine/entities.ts`, `lib/engine/context.ts`, `lib/engine/membership.ts`, `lib/engine/export.ts` (shared formatters), `lib/import/*` (private-field routing), `lib/voice-lab/cast.ts` and the snapshot and cast-voices routes, the entity page, the members page, `settings/account`, and a new `settings/profile` page.
- **Model roles touched:** `narrator`, `validator`, `extractor`, `summarizer`, `character_designer`, `illustrator`, `voice_caster`, `moderator`. No new role. No new model call is introduced; existing calls gain or lose inputs.
- **External:** the local Voice Lab sidecar (`experiments/voice-lab/`) must honour a player-locked voice (slice 7).
- **Dependencies:** no new npm packages are assumed. Avatar re-encoding would need one and is an owner question (Q7).

## Non-goals

- Fixing the known weakness that `chapters` and `stories` rows are member-readable with app-level stripping as the only guard. This change neither designs that fix nor builds on that stripping. Every new private datum gets its own RLS table.
- Hiding other players' pending submissions. `submissions_select` is member-wide, so other players can read them too. A GM-only hide would be theatre; sealed submissions need their own change (recommended follow-up, Q4).
- A cryptographic or operator-proof secrecy guarantee. Whoever runs the database or holds the service-role key can read everything (section 5 of the design).
- A semantic guarantee that the narrator never implies a secret in prose. This repeats the admission in `gm-only-rule-visibility`.
- Rewriting historical `entity_history` rows that already hold values about to become private (owner decision Q1; default is to leave history append-only).
- Site-admin read access to private story content. Admin is a moderation role, not a superuser over stories.
- Email or push notifications for invites; in-app pending-invite list only.
- Fog-of-war or hidden map positions; map markers (slice 10) wait for the map change.
- Any genre, universe or media-type conditional. Visibility is schema data; formatters dispatch on field primitive type.
