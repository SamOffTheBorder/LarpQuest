# Handoff: spec for the creator role, plugins, viewer links and Twitch polls

**From:** Manager  **To:** Reviewer lane, spec author (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new OpenSpec change `creator-mode-and-viewer-polls`

## Goal
A validated OpenSpec change that an implementer can build from without further design work: a streamer / content-creator capability with per-creator plugin settings, creator-owned viewer links, and viewer polls (on-site and Twitch) that help decide what the creator's character does. You write the spec only; no application code.

## Owner's words (2026-11-22)
"Add a special button. This will be pertaining towards streamers, but make a streamer/content creator role and that person or player has access to special permissions like all plugins that they can set on like settings. And that would be an integration to the Twitch so that their viewers can do a poll and it can help decide what their character does. And a special permission of the content creator to be able to give out their own viewer copy and paste link. So we know which viewers are actually theirs and can vote."

## Read first
- `CLAUDE.md` (all eight constraints, spec workflow, Next.js 16 notes)
- `STORYFORGE_BUILD_PLAN.md`: the sections on multiplayer roles, turn loop and submissions
- `openspec/config.yaml` and two finished changes as format models: `openspec/changes/story-rules-tab/` and `openspec/changes/gm-openrouter-keys/`
- `docs/docs/architecture/multiplayer.md`, `turn-loop.md`, `rate-limiting.md`, `search-export-sharing.md` (share links)
- `supabase/migrations/` files defining `story_members`, invites, share links and rate limiting
- `apps/web/src/lib/engine/turns.ts` (`createSubmission` and the submission lifecycle), `apps/web/src/lib/auth*`, `apps/web/src/lib/rate-limit.ts`, the settings pages under `apps/web/src/app/settings/`

## Design direction from the Manager (follow it; push back in the done note if the code makes part of it wrong)
1. **Creator is an account capability, not a story role.** A user with the creator capability keeps their normal story role (owner, GM or player) in each story. Store it per user (a `creator_profiles` row or equivalent), with RLS in the creating migration.
2. **Plugins are a dispatch table.** A plugin registry keyed by slug, each entry declaring its settings schema (Zod), its default, and what it needs (for example a linked Twitch account). Creator settings store enabled plugins and their settings per creator; a story can then turn a creator's plugin on for that story. No branch on plugin slug outside the registry (same rule as constraint 1 for turn modes). First plugins: `viewer_links`, `viewer_polls`, `twitch_polls`, `stream_overlay`.
3. **The special button** is a `Creator mode` control on the story page, visible only to a member with the creator capability. It opens a creator panel for the open turn: start a poll, see the live tally, copy the viewer link, open the overlay URL.
4. **Viewer links.** A creator makes a copy-paste viewer link per story (revocable, rotatable token). A viewer who opens it becomes one of that creator's viewers for that story and can vote. Viewers never become story members and never read anything a share link would not show. Specify how a viewer is identified and how double voting is prevented; offer the alternatives in the design (anonymous signed cookie, StoryForge sign-in, Twitch login) and recommend one default with a per-creator setting for stricter modes.
5. **Polls.** On the creator's turn, the creator opens a poll with 2 to 5 options: typed by the creator, or drafted by a model call from the scene (if you include drafting, it declares a role from the role table, parses through Zod and writes `usage_log`; prefer reusing an existing role over adding one, and say which). A poll has a duration, live tally (Supabase realtime or polling; say which and why), and a close. Vote sources: the on-site viewer page, and Twitch.
6. **The result helps decide, it does not act on its own.** The winning option is offered to the creator as a draft submission they confirm or edit. An optional per-creator setting may auto-submit the winner. Either way the result becomes an ordinary submission through the existing submission path (constraint 4: no generation outcome may delete or alter a submission; a poll never bypasses the turn loop, moderation or the Gatekeeper).
7. **Twitch.** Specify account linking with OAuth (authorization code flow, tokens stored server-side and encrypted at rest the way BYO OpenRouter keys are in `gm-openrouter-keys`), then two ways to collect votes: native Twitch polls (Helix Polls API, needs `channel:manage:polls`, only available to Affiliate and Partner channels) with results read from EventSub poll events, and chat voting (viewers type a number or `!vote 2`, read from EventSub chat messages) for channels that cannot run native polls. State every endpoint, scope and event you rely on, and mark each as "verify against current Twitch documentation" in a task, since you have no network access. Twitch credentials come from environment variables documented in `.env.example`; the owner creates the Twitch application.
8. **Stream overlay.** A read-only page addressed by an unguessable token, sized for an OBS browser source, showing the live poll, its result and (later) dice rolls. It exposes nothing beyond the poll question, options and counts.
9. **Safety.** Rate limits on vote and viewer-join endpoints (extend `rate-limit.ts` policies). Poll option text typed by anyone is untrusted input to any model prompt and goes through the existing untrusted-input fencing. Content rating of the story applies to poll text shown on stream; say how moderation applies.
10. **Phasing.** Split tasks into: (A) creator capability, plugin registry, settings UI; (B) viewer links and on-site polls with the creator panel and overlay; (C) Twitch linking, native polls and chat voting. A and B must be shippable and testable with no Twitch credentials.

## Deliverables
`openspec/changes/creator-mode-and-viewer-polls/` with `.openspec.yaml`, `proposal.md`, `design.md` (decisions with alternatives and why), `specs/<capability>/spec.md` deltas (requirements use SHALL/MUST, every requirement has at least one scenario, scenarios use exactly four hashtags), and `tasks.md` (numbered groups, each task under two hours, each naming the files it touches, tests included, a docs task for `docs/docs/architecture/`). Scaffold with `npx openspec new change "creator-mode-and-viewer-polls"` if it works offline, otherwise create the files by hand in the same layout as the model changes.

The proposal must include an **Owner decisions** section listing each choice the owner still has to make, with your recommended default, so implementation of phases A and B can start on the defaults.

## Scope
- **Do:** read code and write the files above plus your done note.
- **Do not touch:** application code, migrations, other OpenSpec changes, campaign folders, `.env*`. No commits, no database commands, no paid calls.

## Acceptance checks
- [ ] `npx openspec validate creator-mode-and-viewer-polls` exits 0 (paste the output).
- [ ] Every new table named in the design has its RLS policy described and is gated through `story_members` or the creator's own user id.
- [ ] No requirement or task introduces a conditional on genre, universe or media type, or a branch on plugin slug outside the registry.
- [ ] Every model call named declares a role, a Zod schema and a `usage_log` row.
- [ ] Each file path a task names either exists or is marked as new.

## Return format
Write `handoffs/2026-11-22-done-spec-creator-role-twitch-polls.md` from `~/.agents/templates/done-note.md`: what you specified, the owner decisions with defaults, anything in the Manager's direction you changed and why, and the validate output.

## If blocked
Write the question in the done note and finish the rest on your recommended default.

## Gate
None for writing the spec. Implementation starts only after the Manager reviews it.
