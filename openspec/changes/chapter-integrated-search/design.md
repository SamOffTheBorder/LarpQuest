## Context

Existing chapter cards have stable turn-number anchors. `search_story` uses the caller session and checks `is_story_member` inside its security-definer function. Its latest redefinition filters archived chapters but omits earlier hidden filtering and rolled-back filtering.

## Goals / Non-Goals

Deliver all four handoff features without database writes or new dependencies. Preserve entity links, server-rendered Markdown, and the parallel job's edit scope. No model calls, new persisted state, or genre/universe/media branches.

## Decisions

- Keep `search_story` as the ranked full-text source. Fetch only matching chapter rows with the session client, scoped to story and excluding hidden, archived and rolled-back rows. RLS and the RPC's membership check remain in force. Derive chapter number, first heading, visible-text literal hit counts and up to three snippets on the server. This avoids a migration and broad prose downloads for filtering.
- Return structured text/highlight snippet tokens; keep the existing `<b>` parser for RPC fallback snippets and entities. Render all content as React text, never HTML.
- Add an authenticated, uncached GET chapter-search endpoint. Debounce sidebar requests by 300ms, abort stale requests, and expose loading, failure and empty states. Clearing restores the full list. Update the query in browser history without re-fetching the dashboard; listen to back/forward changes.
- A client reading wrapper receives server-rendered chapter children. Walk only narrative text nodes, group text across inline elements within each prose block, create marks using DOM text nodes, and restore original nodes on cleanup. Keep marks outside React-managed text children (the prose itself is already a sanitized HTML leaf). Exclude collapsed GM notes. Navigation uses logical match groups, including phrases spanning inline markup, and scrolls within the target chapter on deep-link arrival.
- The database continues to use English stemming and web-search operators; reading highlights/counts show case-insensitive literal positive terms/quoted phrases. Summary-only or stem-only results can have zero visible literal matches; label this explicitly. Do not claim that these counts are FTS ranks.
- Narrative extraction decodes numeric references and the named references `amp`, `lt`, `gt`, `quot`, `apos`, and `nbsp` in ordinary text; code literals remain literal. Other named references remain literal in server search text even when the browser decodes them, so hit counts can differ from highlights for those references. No new decoder dependency is introduced.

## Risks / Trade-offs

- FTS and literal reading matches differ: explain the distinction in UI, retain an RPC snippet fallback, and allow zero visible matches.
- Async requests race: abort on change and reject stale responses; preserve a visible error and retry path.
- DOM changes can outlive rendering: effects restore only their own marks, and rerun on query/content changes.
- Search metadata requires a second database read: query only matching IDs and send only metadata/snippets.

## Failure behavior

Unauthorized requests return 401/403; database failures and timeouts show an error, not a false empty result. Requests have a bounded timeout and no automatic retry loop; retry explicitly. There is no AI output or retry exhaustion. Empty/duplicate query parameters normalize deterministically. Invalid result filters default to All.

## Migration Plan

No schema changes or local/hosted database mutations. Revert only this task's patch if requested; do not reset unrelated working-tree changes. Independent review precedes promotion.

## Open Questions

None.

## Model complexity and checkpoint

Carry the proposal's dispatch allocation unchanged. Builder implementation and automated verification are complete; see tasks.md and the done note for current results. Independent review and browser walkthrough remain pending; escalate scope or authorization changes to Manager.
