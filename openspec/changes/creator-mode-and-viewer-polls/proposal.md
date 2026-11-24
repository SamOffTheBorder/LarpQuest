## Why

Creators need a button to invite their viewers to vote on a character action, then confirm the result through the ordinary story turn loop. Viewers must remain outside story membership and private story data.

## What Changes

- Ship phases A/B together: `profiles.creator_enabled`, strictly validated `story_members.creator_settings`, a code plugin registry and Creator mode panel.
- Add three tables: `creator_viewer_links` (viewer and overlay token hashes), `creator_polls` (draft/open/closed/cancelled) and `creator_poll_votes`. Close due polls lazily on read.
- Anonymous signed-cookie voting stops casual repeat votes; a per-creator/story require-sign-in toggle is included. Both modes require a creator viewer link.
- Winners become creator-confirmed ordinary actions, with proposals.text populated, immutable poll-origin rows and one atomic insert_submission_if_open RPC for every submission insertion path.
- Viewer/OBS pages expose only an allow-listed poll DTO. Existing rate-limit and lock-time moderation modules retain their failure semantics.
- Phase C adds optional account linking and opt-in native Twitch polls, labelled whole-channel advisory. No chat voting.

## Capabilities

### New Capabilities
- `creator-plugins`: Existing profile capability, member settings, registry and panel.
- `creator-viewer-links`: Creator links, anonymous/account eligibility and revocation.
- `creator-viewer-polls`: Votes, lazy results, atomic ordinary submissions and moderation-reopen behavior.
- `creator-stream-overlay`: Read-only allow-listed OBS projection.
- `creator-twitch-integration`: Optional encrypted account linking and advisory native polls.

### Modified Capabilities
- `turn-loop`: All submission insertion paths share atomic insertion; poll-origin actions carry proposals and cannot be edited after creation. Existing failed-turn submission support is preserved.

## Impact

Phase 8 extension of existing multiplayer and gatekeeping; no build-order change. A/B adds three tables and three columns on existing tables (profiles.creator_enabled, story_members.creator_settings, submissions.source_creator_poll_id). C adds one credential table; event dedupe/subscription metadata fit on existing poll/account rows. No new model call or genre/universe/media conditional; plugin dispatch remains registry-only. All new tables enable RLS in their creating migration.

## Non-goals

Automatic submission, AI-drafted options, dice, arbitrary executable plugins, viewer membership, public chapter rendering and chat voting. Existing publication/extraction and append-only entity history remain unchanged.

## Owner decisions

Manager decisions in the revision dispatch bind this plan; these remaining defaults are recommendations, not owner approvals.

| Choice | Default | Alternative |
| --- | --- | --- |
| Viewer identity | Anonymous signed cookie, advisory and casual-repeat protection only; require-sign-in toggle off per creator/story | Turn on require-sign-in for one vote per StoryForge account (not proof of one human) |
| Creator capability | Signed-in self-opt-in, ordinary owner/GM/player authority retained; no spectator button | Operator enables capability |
| Meaning of all plugins | All registered creator plugins: viewer_links, viewer_polls, stream_overlay; twitch_polls in C | A separately reviewed broader plugin catalogue |
| Public option text | Creator explicitly publishes escaped text under story content rating; no pre-publication model screening | Later screening change if requested |
| Twitch | Creator opts into clearly labelled whole-channel advisory mode; independent of link-only site voting | Ship A/B without C |
| Confirmation | Creator edits/selects before one explicit submission; no edits after insertion | No auto-submit in this change |

## Deferred

- Poll event ledger: lifecycle timestamps and immutable submissions suffice for this slice.
- OAuth state table: C uses a signed short-lived HttpOnly state cookie bound to session instead.
- Viewer identity table: deterministic scoped voter digests and unique ballots suffice without a roster.
- Worker route: DB deadline checks plus lazy close on reads prevent late voting without a scheduler.
- Concurrency driver script: local SQL two-session checks and existing test tools cover races.
- 30-day anonymisation: no voter roster or raw IP/chat storage; digests stay private under RLS, with no automatic retention promise.
- Rotation-cancels-polls cascade: rotation invalidates credentials, while voter digests remain stable across generations.
- Share-link chapter association: poll-only DTO needs no chapter loader or sharing permission extension.
- Fail-closed pre-moderation: existing lock moderation protects narration; public text is explicitly creator-published and unscreened.
- Chat voting/viewer Twitch login: site cookies/account sign-in and native channel polls cover the requested interaction without bot scopes.
- Phase C from first release: A/B works without any Twitch credentials.
