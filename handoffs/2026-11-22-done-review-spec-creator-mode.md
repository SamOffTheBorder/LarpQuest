# Review: openspec/changes/creator-mode-and-viewer-polls (spec only)

Reviewer: Claude Opus (subagent), read-only. Date: 2026-11-22. No project file edited. No Twitch docs fetched online in this pass: the Twitch facts below come from training knowledge and cite the official doc pages. Verify them before phase C.

## Verdict

**BUILD AFTER FIXES.** On scope it is close to REWORK. The core loop works and fits the engine: a creator opens a poll, linked viewers vote, and the winner becomes the creator's own submission. It also respects constraints 1, 4 and 5. But one defect breaks an invariant: poll-origin actions skip the Gatekeeper. The turn-lock design also only half-fixes a race that ordinary submissions already have.

The change is also about three times larger than the owner's ask:
- 12 tables
- a 7-state poll machine
- two HMAC secrets
- 30-day anonymization
- a worker
- a concurrency driver
- four Twitch tables

Phase A plus phase B could ship as about 4 tables and roughly 20 tasks. Fix findings 1 and 2, cut to the first slice below, and defer phase C until the owner answers findings 5 and 7.

## Ranked findings

### 1. Poll-origin submissions bypass the Gatekeeper (fix-before-build)
- **Where:** design.md D5, line 68 ("takeAsFact=false, no synthesized proposals"); creator-viewer-polls spec, the "Downstream engine invariants" requirement.
- **Why it matters:**
  - `buildProposalSubmissions` (apps/web/src/lib/engine/turns.ts, about line 1085) only sends rows with `proposals.text` to the Gatekeeper.
  - `submitAction` (apps/web/src/app/stories/[storyId]/actions.ts:71) sets `proposal = content` for every entity-attached action, precisely so the Gatekeeper rules on it.
  - A poll-origin entity action with no proposal is narrated without a canon or rules check. That contradicts the spec's own invariant requirement.
- **Fix:**
  - The RPC writes `proposals = {text: winning_option_text}` whenever `entity_id` is set, exactly as submitAction does.
  - Add a scenario: "poll-origin entity action reaches the Gatekeeper".

### 2. The atomic RPC fixes the race only for polls, and poll provenance is editable afterwards (fix-before-build)
- **Where:** design.md D5, line 70; tasks 3.x.
- **The race:**
  - `createSubmission` (turns.ts:431) checks status, then does a plain insert with no lock.
  - `lockTurn` (turns.ts:578) does an autocommit guarded `UPDATE ... WHERE status='open'`.
  - Every manual submission can therefore land after lock today. A poll-only `FOR UPDATE` RPC leaves the main path racy and gives the codebase two submission write paths.
- **Provenance is mutable:**
  - `updateSubmission` (turns.ts:487) lets the author or an owner/gm rewrite any submission on open or failed turns.
  - So the creator can quietly edit the viewers' winning action after the poll closes. That undoes the attribution the feature exists for, and breaks the spec's payload-conflict idempotency.
- **Also:** a moderation block in lockTurn sets the turn back to `open`, so "turn no longer open" is not a terminal state for a closing poll. The spec has no scenario for it.
- **Fix:**
  - Make a single `insert_submission_if_open(...)` security-definer RPC with `SELECT ... FOR UPDATE` on the turn, and use it for both `createSubmission` and the poll path.
  - Add `unique (source_creator_poll_id)` on submissions as the idempotency key.
  - Reject `updateSubmission` when `source_creator_poll_id is not null`, or only allow a GM withdraw that keeps the original row.
  - Add a scenario for the block-then-reopen case.

### 3. Over-build: 12 tables, a 7-state machine and a heavy first slice (fix-before-build)
- **Where:** design.md D2, lines 25-38; D4, lines 56-64; tasks.md (48 tasks).
- **Why it matters:** each extra table means an RLS policy, advisor runs and tests. Several of the tables duplicate one another. See the table list below.
- **State machine:** `moderating`, `ready`, `starting` and `closing` only exist because of fail-closed pre-moderation and the native Twitch path.
  - For the first slice, `draft → open → closed | cancelled` is enough.
  - A lazy close on read (`closes_at < now()`) replaces the worker route (D8).
- **Fix:** take the first-slice cut below and move the rest to a follow-up change.

### 4. Viewer data exposure and prompt injection on the viewer page (fix-before-build)
- **Where:** creator-viewer-links spec (the viewer page); design.md D3 and D8; existing pattern in apps/web/src/lib/engine/share-links.ts (raw prose returned at about line 212).
- **Why it matters:**
  - The viewer page and overlay are reached without a session through a token. Whatever the server builds for them goes to an anonymous public audience. That includes chapter excerpts, entity names and any GM-notes fields if a shared loader is reused.
  - The spec does not set an allow-list of the fields the viewer and overlay payloads may carry.
  - Poll option text written by the creator goes into the submission, so into the narrator and then the Gatekeeper. That is fine once finding 1 is fixed, because the existing untrusted-section handling applies.
  - Viewer-written text must never reach a model. The spec allows only voting, not free text. Keep it that way, and say so explicitly.
- **Fix:** add a requirement that viewer and overlay payloads are built from an explicit DTO containing:
  - poll title
  - options
  - tallies
  - status
  - optional chapter title

  Exclude GM notes, entity sheets and hidden state. Add a test that asserts the DTO keys.

### 5. Anonymous-cookie identity is trivially multi-votable (owner-decision)
- **Where:** design.md D3, lines 44-54; creator-viewer-links spec.
- **Why it matters:**
  - "So we know which viewers are actually theirs and can vote" means attribution and one vote per viewer.
  - A cookie issued from a shared link stops casual double votes only. Incognito, a second browser or clearing cookies each gives a fresh vote.
  - The IP budget of 120/min is loose enough that a single chatter can swing a poll of 30 viewers.
  - The spec labels this honestly, but it is the weakest part of what the owner asked for.
- **Options:**
  - (a) Accept it for a first slice, and show "advisory" on the overlay.
  - (b) Require a StoryForge sign-in for voting. Accounts already exist, and this is cheap.
  - (c) Make Twitch login the strict mode (phase C).

  Recommendation: (b) as an optional per-poll toggle in phase B. It gives real one-person-one-vote without any Twitch dependency.

### 6. Rate-limit and moderation failure modes diverge from existing modules (fix-before-build)
- **Where:** design.md D6, lines 76-80.
- **Rate limits:**
  - `assertWithinRateLimit` (apps/web/src/lib/rate-limit.ts) deliberately **fails open** on a DB error, and its comment explains why.
  - D6 asks for fail-closed 503 on vote endpoints but does not say whether that means a second code path or a policy flag.
  - `check_rate_limit` is a fixed window, so bursts can reach twice the limit at window edges. That matters for votes and not for sign-in.
- **Moderation:**
  - `moderateTurnSubmissions` (apps/web/src/lib/moderation/moderate.ts) fails open as `flag`.
  - D6's `moderatePollText` fails closed, which adds a third moderation behaviour.
  - Poll-origin submissions are moderated again at lock time anyway, because the moderator reads every `submissions.content`.
- **Fix:**
  - Add the new actions to the `RateLimitedAction` union and the `POLICIES` table, with an explicit per-policy `failClosed` flag, rather than writing a new helper.
  - Drop pre-publication poll moderation from the first slice. Lock-time moderation already covers the winning text before it reaches the narrator.
  - The one exposure left is option text shown on the stream overlay. If the owner wants that screened, flag it and do not block on it.

### 7. Native Twitch polls off by default: correct reasoning, but it waters down the explicit ask (owner-decision)
- **Where:** proposal.md, owner decisions table, lines 37-47; design.md D7.
- **Why it matters:**
  - The reasoning holds. Native Helix polls count every viewer on the channel, give no per-voter identity (EventSub poll events carry aggregate counts only) and cannot be tied to "their viewers" links.
  - But the owner said "integration to the Twitch so that their viewers can do a poll". For a streamer, "their viewers" plausibly means their own channel's audience, and native polls are the zero-friction version of that.
- **Recommendation:** offer native polls as an opt-in "channel-wide (advisory) poll" mode. It needs only `channel:manage:polls` plus the poll EventSub types.
  - Drop the chat-vote path (`channel.chat.message`) from the plan.
  - Chat-vote attribution needs each chatter to have linked a Twitch account through the viewer link, plus bot scopes. That is heavy, and it removes the reason for voting in chat.

### 8. Twitch contract issues in D7 (fix-before-build for phase C only)
- **Where:** design.md D7, lines 82-105; creator-twitch-integration spec.
- **Issues** (from training knowledge, not verified online in this pass):
  - **Length limits:** native poll `title` is at most 60 characters and each choice `title` at most 25 characters, with 2-5 choices and a duration of 15-1800 s. The spec's 200-character option limit cannot be sent natively. Add truncation or a reject rule for native mode. Ref: https://dev.twitch.tv/docs/api/reference/#create-poll
  - **Ending a poll:** PATCH `helix/polls` with `status=TERMINATED` (show results) or `ARCHIVED`. Ref: https://dev.twitch.tv/docs/api/reference/#end-poll
  - **Poll EventSub:** `channel.poll.begin/progress/end` v1 need `channel:read:polls` or `channel:manage:polls` from the broadcaster. Ref: https://dev.twitch.tv/docs/eventsub/eventsub-subscription-types/
  - **Chat EventSub:** `channel.chat.message` over webhook with an app token needs `user:read:chat` and `user:bot` from the reading user, plus `channel:bot` from the broadcaster or moderator status. D7 lists only `user:read:chat`. Same reference page.
  - **PKCE:** D7 says "PKCE if supported". Twitch's authorization-code flow does not document PKCE, so do not plan on it; keep the confidential-client secret server-side. Ref: https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
  - **Bits voting:** deprecated on Twitch polls; channel-points voting remains. The spec already disables both, which is fine.
  - **Webhook signatures:** HMAC-SHA256 over `Twitch-Eventsub-Message-Id + Timestamp + raw body`; reject anything older than 10 minutes; dedupe on message id. D7 matches. Ref: https://dev.twitch.tv/docs/eventsub/handling-webhook-events/
  - **Token validation:** Twitch requires periodic token validation via `GET id.twitch.tv/oauth2/validate` (hourly). The tasks should state the schedule.
  - **Token storage:** store the broadcaster's access and refresh tokens with the existing `encryptSecret` (apps/web/src/lib/crypto.ts, AES-256-GCM), in a service-role-only table with no RLS read policy for authenticated users, the same pattern the gm-openrouter-keys change uses. The spec should name this reuse explicitly rather than "encrypted at rest".

### 9. Internal consistency (fix-before-build, small)
- **Spectators see the button.** D1 (design.md line 15) shows the creator button to spectators, which conflicts with the creator-plugins spec's member-role gating. Pick one: visible to the creator role only.
- **"All plugins" became 4 toggles.** The owner said "all plugins that they can set on like settings". proposal.md narrows that to 4 creator toggles without listing it as a decision. Add it to the owner decisions table.
- **Model-complexity boilerplate.** It appears in proposal.md line 51, design.md and task 1.1. It is not part of the spec, so remove it.
- **Rotation cascades.** Identity-mode rotation, which cancels open polls (D3), is specified, but no task covers the UI warning before rotation.
- **Failed turns.** Rejecting poll submissions on `failed` turns (D5, line 70) diverges from `createSubmission`, which accepts failed turns. `retryTurn` reuses the original submissions, so the special case adds a rule without adding safety. Align it with createSubmission or justify it.
- **Token storage differs.** Existing `share_links` store raw tokens (migration 20260823000005); the new links store SHA-256 hashes. Hashing is better. Note the difference so nobody "unifies" back to raw tokens.

## Minimal table list

| D2 table | Decision | Notes |
|---|---|---|
| creator_profiles | **Merge** | Becomes a `creator_enabled` flag on the user's existing preferences row, or a one-row-per-user table only if the preferences table cannot take it |
| creator_story_plugins | **Merge** | Becomes `story_members.creator_settings jsonb`, validated by a Zod `z.object({...}).strict()` |
| creator_viewer_links | **Keep** | One row per (story, creator), holding `viewer_token_hash`, `overlay_token_hash`, `rotated_at` and `revoked_at` |
| creator_overlay_links | **Merge** | Into creator_viewer_links |
| creator_viewers | **Drop** | Votes key on the HMAC identity digest (or user_id in sign-in mode) |
| creator_polls | **Keep** | Status `draft/open/closed/cancelled`, `closes_at`, `winning_option`, `submission_id` |
| creator_poll_votes | **Keep** | `unique (poll_id, voter_digest)`; options as a jsonb array on the poll |
| creator_poll_events | **Drop** | Timestamps on creator_polls are enough for the first slice |
| creator_twitch_accounts | Phase C | Encrypted tokens through crypto.ts; service-role only |
| creator_oauth_states | **Drop** | Use a signed, short-lived, httpOnly state cookie |
| creator_twitch_events | Phase C | Only if EventSub is used: message-id dedupe |
| creator_twitch_subscriptions | Phase C | Only if EventSub is used |

Plus `submissions.source_creator_poll_id uuid unique null`.

**First slice: 3 new tables and 2 columns.** Phase C adds up to 3.

## First-slice task cut (A + B)

1. Migration:
   - `story_members.creator_settings`
   - `creator_viewer_links`
   - `creator_polls`
   - `creator_poll_votes`
   - `submissions.source_creator_poll_id unique`
   - the `insert_submission_if_open` RPC

   RLS on each table in that same migration, gated through `story_members` (creator self plus owner/gm read). Votes are written only by service role. Run rls_coverage.sql and the advisors.
2. Move `createSubmission` onto `insert_submission_if_open`; block `updateSubmission` on poll-origin rows. Add tests for the lock race (SQL test) and for idempotency.
3. The creator button and settings panel, visible to the creator role only, with Zod-validated settings.
4. Viewer link: create, rotate, revoke. 32-byte token, SHA-256 hash, constant-time lookup through a security-definer resolve function. Cookie exchange signed with one secret.
5. Poll lifecycle: create, open, lazy close on read, cancel. The winner goes through the RPC with `proposals.text` set (finding 1). Tie rule specified.
6. Viewer vote page: the DTO from finding 4, rate limits added to `POLICIES`, optional sign-in-required toggle (finding 5).
7. Overlay page through `overlay_token_hash`, read-only DTO, 2 s polling.
8. Tests: DTO keys, vote uniqueness, Gatekeeper receives the poll-origin proposal, block-reopen scenario, no genre/media conditionals (constraint 1).

**Deferred to a follow-up change:**
- fail-closed pre-moderation
- 30-day anonymization
- `account` identity mode
- rotation-cancels-polls cascade
- worker route
- concurrency driver script
- share-link chapter association
- all of phase C
