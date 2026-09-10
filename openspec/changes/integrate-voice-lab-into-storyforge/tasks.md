## 1. Voice Lab local linkage storage

- [x] 1.1 Add the additive SQLite migration for `storyforge_story` and `storyforge_character_link`, including foreign keys, uniqueness, activity, and sync timestamps.
- [x] 1.2 Implement transactional, timestamp-aware roster snapshot upsert/reactivation/inactivation helpers that preserve all Voice Lab-owned character fields.
- [x] 1.3 Add database tests for idempotency, renames, duplicate names, late snapshots, non-destructive inactivation, reactivation, and rollback on failure.

## 2. Voice Lab integration API

- [x] 2.1 Add bounded Pydantic models and the story roster-sync endpoint with explicit local StoryForge Origin validation and atomic failure behavior.
- [x] 2.2 Add story-scoped character listing while preserving the unfiltered standalone `/characters` response.
- [x] 2.3 Extend StoryForge chapter-render input and dispatch to prefer stable active story/entity links before existing alias, name, and narrator fallbacks.
- [x] 2.4 Add FastAPI tests for valid/invalid sync, origin rejection, story scoping, preserved voice configuration, and linked render dispatch.

## 3. Embedded Voice Lab web mode

- [x] 3.1 Add typed story-scoped roster/sync metadata support to the Voice Lab web API client without changing default standalone calls.
- [x] 3.2 Add an embedded StoryForge mode that keeps all eight Voice Lab screens, scopes roster state to the requested story, suppresses only duplicate outer chrome, and marks linked identity fields read-only.
- [x] 3.3 Add the exact-origin, matching-story readiness message and retain Chapter screen state across internal Voice Lab tab changes.
- [ ] 3.4 Add focused web tests for embedded/standalone mode and run the Voice Lab web type check/build and lint.

## 4. StoryForge integrated workspace

- [x] 4.1 Add the GM-only `/stories/[storyId]/voice-lab` server page and story navigation entry with owner/GM authorization before snapshot construction.
- [x] 4.2 Add an authenticated StoryForge snapshot route that returns only bounded active character identity fields for initial, focus, and manual synchronization.
- [x] 4.3 Add a browser-local bridge for bounded sidecar health checks, roster synchronization, focus refresh, cancellation, and recoverable error mapping.
- [x] 4.4 Build the workspace shell with separate health/sync/iframe readiness states, validated iframe messaging, microphone/autoplay permission, Retry, Sync now, and Open separately actions.
- [x] 4.5 Show local linked/voice-assigned status without persisting Voice Lab-owned data to Supabase.
- [ ] 4.6 Add StoryForge tests for role gating, snapshot minimization, sync lifecycle, message-origin checks, timeouts, and unavailable-service recovery.

## 5. Integration verification and documentation

- [x] 5.1 Document the integrated tab, field ownership, local-only data boundary, automatic synchronization timing, fallback behavior, and combined-launcher requirement.
- [ ] 5.2 Run Voice Lab Python tests, Voice Lab web checks, StoryForge tests/type check, and OpenSpec validation.
- [ ] 5.3 Manually verify the combined launcher flow: open a story Voice Lab tab, sync a character, assign a voice, rename the source character, resync, and confirm the same voice remains attached.
