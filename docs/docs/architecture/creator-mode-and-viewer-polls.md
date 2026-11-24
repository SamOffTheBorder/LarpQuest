# Creator mode and viewer polls

A creator can ask viewers to choose an advisory next action for a character they control. Viewers can vote without an account unless the creator requires sign-in. The creator must confirm a result before it becomes an action. Viewers supply option IDs, never text to a model. There is no Twitch integration in this release.

## Access

The account creator switch requires an existing profile. An owner, GM or player can use the story panel; spectators can read as members but cannot operate creator mode. Each member has per-story plugin preferences, and an owner or GM approves plugins. The `viewer_polls` plugin depends on `viewer_links`; `stream_overlay` depends on `viewer_polls`. Dependencies must also be enabled and approved. `getCreatorAccess` is the common access decision; malformed settings are disabled. A poll targets a character controlled by its creator in that story.

## Data and permissions

`profiles.creator_enabled` holds the account switch and `story_members.creator_settings` stores preferences and approvals. `creator_viewer_links` holds the independent link hashes and revocation metadata; `creator_polls` stores poll content, state, result and submission pointer; `creator_poll_votes` holds the ballot digest and option. `submissions.source_creator_poll_id` records provenance. RLS permits the creator and story owner or GM to read link and poll rows; token hash columns are not readable by signed-in users. Votes have RLS with no client read policy. Creator mutations use constrained service-role functions; vote records are service-only.

## Links and identity

Viewer and overlay links use independent 32-byte random tokens, shown on creation or rotation and stored as hashes. Tokens do not expire by age; rotating or revoking one does not revoke the other. The viewer link exchanges its token for cookies and redirects to a tokenless page. A 30-day browser identity cookie and a separately named audience cookie, whose signature also expires after 30 days, are HttpOnly, SameSite=Lax and Secure except on localhost. The signature binds story, creator, current viewer-token hash, browser identity and expiry. Rotation invalidates the old audience session.

A domain-separated HMAC derives the voter digest from story, creator and browser identity, independent of the link token. Thus rotation with the same browser identity does not grant another ballot. Clearing cookies, using private browsing or another device can bypass this casual-repeat protection. In sign-in mode the digest uses the validated account ID; a viewer still needs the link and can vote once per account, not necessarily once per person.

## Poll lifecycle

A poll starts as a draft, then opens and closes or is cancelled; a draft can also be cancelled. Titles and options are 1 to 200 characters, with two to five distinct trimmed options. Durations range from 15 to 1800 seconds, with a 60-second default. Content, sign-in mode and deadline are frozen on opening. The first vote counts; repeating the same choice succeeds, while changing it conflicts.

Reads and votes lazily close a poll at its deadline; no scheduler is needed. The creator may close early. A unique positive maximum supplies a winning choice; a tie or no votes requires a creator choice. Loss of the account switch, membership or character control, or publication of the turn, cancels an open poll on a read that reaches the settlement step. A public denial can return before settlement. Loss of plugin approval or enablement hides the poll and freezes voting; it can reappear if access returns before its deadline. A locked turn does not itself cancel the poll: votes can continue until the deadline, but opening and confirmation require an eligible open or failed turn.

## Confirmation and moderation

Before confirmation the creator may edit the action text, which must contain 1 to 200 characters after trimming; a blank text field uses the chosen option. One service-only database transaction confirms a closed poll as the creator's action, records its normal proposal and links the poll and submission. Identical retries return the original action; changes conflict. The action cannot be edited, including by a GM. Referential detachment on deletion is a limited database exception. It follows the ordinary moderation and Gatekeeper path. If moderation blocks the turn, the turn reopens with the accepted action intact and immutable; an unaccepted closed poll can still be confirmed after reopening. There is no poll-specific moderation bypass.

## Public routes

- `GET /viewers/[token]` exchanges a viewer link for cookies and redirects to `/viewers` with story and creator identifiers.
- `GET /viewers` displays the poll and accepts a choice; `GET /api/creator/polls/[pollId]` returns its snapshot, or a null poll. The special `current` identifier resolves the current poll.
- `POST /api/creator/polls/[pollId]/vote` accepts a strict JSON object containing only `optionId`, up to 256 bytes, and returns an outcome and public poll. It requires an Origin whose host and port match the first forwarded host, or Host if absent; the scheme is not compared.
- `GET /overlay/[token]` displays the transparent 1280 by 720 read-only overlay; `GET /api/creator/overlay/[token]` supplies its snapshot. It cannot vote.

Snapshot and overlay responses are envelopes with a `poll` member. The public poll object has exactly four keys: `title`, `options`, `tallies`, and `status`. Each option has `id` and `text`; each tally has `optionId` and `count`. Drafts are not exposed. The shape does not indicate whether sign-in is required; an anonymous vote on a sign-in poll receives 401 with `sign_in_required`, after which the viewer page offers sign-in. Unknown, revoked and rotated viewer links get the same not-found response. Public route responses carry `Cache-Control: no-store` and `Referrer-Policy: no-referrer`. The viewer and overlay refresh every two seconds while open and every ten seconds otherwise, retain the last closed result, and clear it on denied access. A failed refresh retains the previous pacing. Votes are not automatically retried.

## Rate limits

All these fixed-window policies fail open on counter errors. Public route exhaustion returns HTTP 429 with Retry-After. The two creator-control policies return an error message to the panel through the server action, without an HTTP status or retry header. See [rate limiting](/architecture/rate-limiting) for the shared mechanism.

| Policy | Limit | Key | Where |
| --- | --- | --- | --- |
| `viewer_join` | 20 / 5 minutes | IP | Viewer link exchange |
| `viewer_vote` | 30 / minute | Scoped browser digest | Vote, after session verification |
| `viewer_vote_ip` | 120 / minute | IP | Vote, before session verification |
| `creator_poll_start` | 10 / hour | Creator and story | Opening a poll |
| `creator_link_create` | 20 / hour | Creator and story | Link creation or rotation |
| `creator_public_ip` | 1200 / minute | IP | Snapshot, vote and overlay, before database work |
| `creator_public_read` | 120 / minute | Verified scoped browser identity or overlay token hash | Snapshot and overlay |

## Operations and limits

`CREATOR_SESSION_SECRET` must contain at least 32 characters. Without it, creating or replacing either a viewer or overlay link, viewer join, viewer sessions and voting fail. An existing overlay link remains usable. Poll administration, confirmation and switching a link off do not require the secret. The Sentry scrubber removes token path segments from events, transactions and breadcrumbs.

The address limiter trusts the first `x-forwarded-for` value, which requires a proxy that overwrites it. Nothing prunes `rate_limit_counters`. Each two-second refresh costs several database operations per viewer, which matters for large audiences. Browser uniqueness prevents casual repeats only. Poll title and options are shown to the audience without screening and may be objectionable before narration moderation; the creator publishes them under the story rating.

## Deferred

Native Twitch polls are Phase C. A public countdown is not part of this release.
