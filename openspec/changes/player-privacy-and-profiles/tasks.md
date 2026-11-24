Migration file names below use proposed timestamps. The implementer takes the next free timestamp at the time of writing and keeps the suffix. Every migration creates its RLS in the same file (rule 5). After each migration: apply it locally, run its SQL test, run `supabase/tests/rls_coverage.sql`, and run `supabase db advisors` (Manager runs database commands; dispatched Builders author the SQL tests and leave execution to the Manager).

Each slice ends green on `npm test`, `npm run typecheck` and (once per slice) `npm run build` from `apps/web`.

## 0. Specification

- [ ] 0.1 Owner reviews `proposal.md`, `design.md` section 13 open questions, and picks answers or accepts the recommendations. Run `openspec validate player-privacy-and-profiles`.

## 1. Slice 1: character-sheet export (no migration)

- [x] 1.1 Add `apps/web/src/lib/export/character-sheet.ts`: `FIELD_FORMATTERS` keyed by field primitive (all 11), `formatSheetMarkdown`, `buildSheetJson`, and the Zod schema `characterSheetExportV1`. Colocated tests cover every primitive, schema order, labels, and the private section placement.
- [x] 1.2 Add `apps/web/src/app/api/stories/[storyId]/entities/[entityId]/sheet-export/route.ts` (`GET ?format=markdown|json&private=include|exclude`) using service-role reads gated by session-derived membership (same path as the entity page); attachment and `no-store` headers; `-with-private` filename suffix; 404 for unreadable entities; Zod-parse JSON before return. Route tests for member, spectator, non-member and bad format. (Done; the route does Zod-parse the JSON, inside buildSheetJson, before return. Path ids are validated as UUIDs, bad ids give 404.)
- [x] 1.3 Add the "Export sheet" menu to the entity page header (Markdown, JSON, "Include private sections" shown only when private values are readable; hidden until slice 4). (Done as two download links, no menu: the include-private toggle is deferred to slice 4.)
- [x] 1.4 Grep check: no genre, universe or media literal in the new files.

## 2. Slice 2: role model docs and labels (no migration)

- [ ] 2.1 Add a "Roles" section to the architecture docs: story roles, site capability `creator_enabled`, planned `site_roles`, and the rule that site roles grant no story-content access. Docs build stays clean.
- [ ] 2.2 Members page: one-line description per story role; Settings: label the creator switch "Creator mode (streaming features)". Snapshot or render tests for the labels.

## 3. Slice 3: private player-to-GM notes

- [ ] 3.1 Add `supabase/migrations/20261125000001_player_gm_notes.sql`: helper `can_read_player_private`, table `player_gm_notes` with checks and index, select/insert/update RLS, guard trigger on updates, RPC `set_player_note_status`, service-only RPC `engine_private_notes_for_story`; no delete policy; not added to realtime.
- [ ] 3.2 Add `supabase/tests/player_gm_notes.sql`: author, other player, spectator, owner, GM, non-member and service_role cases; narrator-only note hidden from GMs; spectator insert refused; author cannot set `acknowledged`; GM cannot edit body; no delete.
- [ ] 3.3 Add `lib/engine/private-notes.ts` (list own, create, update, withdraw, GM status) with Zod input schemas and tests.
- [ ] 3.4 Context assembly: optional `privateNotes` input, filtered, capped (2,000 per author, 8,000 per turn), each body fenced through `prompt-safety`. Tests for caps, ordering, exclusion of archived/withdrawn/former members, and fencing.
- [ ] 3.5 Turn pipeline loads notes via the engine RPC for the narrator call only. Grep test: summarizer, extractor, illustrator, embedder, gatekeeper, search, share-link and Voice Lab modules do not import `private-notes`.
- [ ] 3.6 UI: "Note to GM" form and author list on the story page; GM "Player notes" panel with Acknowledge and Archive.
- [ ] 3.7 Account data export includes the user's own notes. Test.

## 4. Slice 4: private character-sheet sections

- [ ] 4.1 `lib/engine/schema.ts`: optional `visibility: 'table' | 'controller'` on `baseFieldSchema`; tests that every primitive still parses with and without it and that unknown values are refused.
- [ ] 4.2 Add `supabase/migrations/20261125000002_entity_private_fields.sql`: helper `can_read_entity_private`, tables `entity_private_fields` and `entity_private_history` with select RLS, no client writes, RPC `set_entity_private_field` (validation, redacted `entity_history` marker, full private history row), service-only RPC `engine_private_fields_for_story`, and the `entities` trigger that refuses controller-visible keys in `data`.
- [ ] 4.3 Add `supabase/tests/entity_private_fields.sql`: controller, other player, spectator, owner, GM, non-member, service_role; GM who controls the character; direct insert refused; trigger refuses a private key in `data`; `entity_history` row carries no value; rollback writes compensating rows.
- [ ] 4.4 Same migration file or a follow-up `20261125000003_move_entity_values_to_private.sql`: service-only `move_entity_values_to_private` and owner-only move-back, both writing both histories, idempotent, returning the list of entities with prior history exposure. SQL tests for idempotency and rollback on failure.
- [ ] 4.5 Entity write path in `lib/engine/entities.ts`: route controller-visible keys to the RPC and the rest to `data`, driven by the pinned schema only. Tests.
- [ ] 4.6 Importer (`lib/import/*`): route keys whose target field is controller-visible to the RPC at import time. Tests against a synthetic config (no campaign text in fixtures).
- [ ] 4.7 Extractor: drop and log diffs that target controller-visible keys. Validator: receives private values as constraints; any player-visible output passes `findPrivateLeaks` redaction. Context assembly: fenced "GM-only character notes" block for the narrator. Tests for each.
- [ ] 4.8 `findPrivateLeaks` pure function (24-character minimum, normalized), wired after generation to add GM-only flags through `publish_chapter_with_private_flags` naming key or note id only; a thrown check never blocks publication. Tests.
- [ ] 4.9 Audit: every human-facing page and route that reads private data uses the user-scoped client, not the engine RPCs; Voice Lab snapshot builder takes public fields only (test); `character_designer` reads with the requester's view (test).
- [ ] 4.10 Audit logging: no assembled prompt or response body is written to Sentry, console or `usage_log`. Record the result in the done note.
- [ ] 4.11 UI: "Private (you and the GM)" card on the entity page, "Hidden" placeholder for others, "Move private values" action on the World page with the exposure report; enable the export checkbox from 1.3.

## 5. Slice 5: GM no-peek

- [ ] 5.1 Add `supabase/migrations/20261125000004_gm_no_peek.sql`: `story_gm_privacy` and `story_gm_privacy_events` with member select RLS and no client writes; RPC `set_gm_no_peek` (own row only, owner/GM only, appends event); `create or replace` of both private-read helpers to exclude no-peek owner/GMs while keeping the controller clause.
- [ ] 5.2 Add `supabase/tests/gm_no_peek.sql`: GM with no-peek on cannot read notes, private fields or private history; can still read their own character's private fields; player cannot set a GM's flag; GM cannot set another GM's flag; events are member-readable; engine RPCs unaffected.
- [ ] 5.3 UI: Story Settings toggle with the five caveats; members-page badge and "Privacy changes" list; placeholders ("Hidden by no-peek", note count) in the notes panel and entity page.

## 6. Slice 6: profile settings

- [ ] 6.1 Add `supabase/migrations/20261125000005_player_profile_settings.sql`: table with length checks and self-only select/insert/update RLS, no delete.
- [ ] 6.2 Add `supabase/tests/player_profile_settings.sql`: self read/write; co-member and non-member refused.
- [ ] 6.3 New `settings/profile` page (default voice, appearance); user-menu link; Zod input validation; account data export includes the row. Tests.
- [ ] 6.4 Entity page "Fill from my profile" for controlled characters: copies text into a chosen field through the normal edit path, writing `entity_history`. Tests.

## 7. Slice 7: player-chosen character voice (after `voice-lab-revamp` applies `voice_cast` and the cast route)

- [ ] 7.1 Add `supabase/migrations/20261125000006_character_voice_choices.sql`: table with member select RLS, no client writes, RPCs `set_character_voice` and `clear_character_voice` (controller only) appending `entity_history`.
- [ ] 7.2 Add `supabase/tests/character_voice_choices.sql`: controller set/clear; other player, GM (per Q3 default) and spectator refused; history row written.
- [ ] 7.3 Snapshot adds `voice` with `lockedBy: "player"`; cast-voices removes locked characters from `voice_caster` input and its Zod post-parse drops mappings for locked ids. Tests, including invalid output after one retry returning a typed error with `usage_log` rows for both attempts.
- [ ] 7.4 Sidecar (`experiments/voice-lab/`): honour `lockedBy: "player"`; unknown `voiceId` leaves the character unassigned and shows the description. Sidecar test.
- [ ] 7.5 Entity page voice picker for the controller with "Use my default voice".

## 8. Slice 8: invite by username

- [ ] 8.1 Audit every reader of `profiles` (`lib/creator/settings.ts`, `lib/engine/account-export.ts`, `lib/engine/export.ts`, `lib/engine/profiles.ts`, viewer routes) and list which need cross-story lookup. Result goes in the done note.
- [ ] 8.2 Add `supabase/migrations/20261125000007_username_invites.sql`: helper `shares_story_with`; narrowed `profiles_select`; `story_invites` columns; invitee select policy; RPCs `invite_by_username` (rate limit, always inserts, uniform result), `accept_username_invite`, `decline_username_invite`.
- [ ] 8.3 Add `supabase/tests/username_invites.sql`: non-co-member cannot list profiles; unknown and known usernames give identical results and row shapes to the inviter; invitee sees own invites only; accept assigns an unclaimed intended character; accept after claim joins without it; expired/revoked/declined refused; rate limit.
- [ ] 8.4 UI: "Invite by username" on the Members page; "Pending invitations" on the dashboard; optional "Players" step in story creation and campaign import using the same RPC. Tests for the wrapper's uniform response.

## 9. Slice 9: profile pictures and `site_roles`

- [ ] 9.1 Add `supabase/migrations/20261125000008_profile_avatars.sql`: `profiles.avatar_path` and `avatar_updated_at`; `site_roles` with own-row select and no client writes; helper `has_site_role`; `site_moderation_events` (site-role select, append-only); private `profile-avatars` bucket with size and type limits; storage policies (own folder write, co-member/moderator read, no delete); RPC `moderator_clear_avatar`.
- [ ] 9.2 Add `supabase/tests/profile_avatars.sql`: own upload allowed; other folder refused; co-member reads; non-member refused; moderator reads and clears; non-moderator clear refused; no delete; `site_roles` not client-writable.
- [ ] 9.3 Avatar upload on `settings/profile`: canvas resize to 512 WebP; server action checks magic bytes and size before recording; signed URLs with `avatar_updated_at` cache key; initials fallback. Tests for magic bytes and size.
- [ ] 9.4 Show avatars in the user menu, members list, submission author chips and entity "Played by".
- [ ] 9.5 Document granting a site role with a service-role SQL snippet in `local-deployment.md`.

## 10. Slice 10: avatars on the map (blocked)

- [ ] 10.1 Blocked until `procedural-world-map` stages C and D are approved and built. Then write a follow-up change; do not implement from this task list.

## 11. Close-out per slice

- [ ] 11.1 Independent review by a different model for each slice with a migration (security risk: high for slices 3, 4, 5, 8, 9).
- [ ] 11.2 Done note per slice with the reader table re-checked against design section 6, failing or skipped checks reported as such.
