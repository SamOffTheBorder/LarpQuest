## Context

StoryForge is a Next.js application backed by Supabase and authenticated story membership. Voice Lab is an independent Vite application backed by a loopback FastAPI service and local SQLite/filesystem storage. The existing integration lets a StoryForge browser submit chapter Markdown to `localhost:8000`, but Voice Lab remains a separate window and resolves speakers by mutable display name.

The requested integration combines two user experiences: the complete Voice Lab workspace appears inside a StoryForge story, and the story's characters automatically become a stable, story-scoped Voice Lab roster. Voice recordings and generated media must remain local; StoryForge's structured database remains authoritative for story state.

## Goals / Non-Goals

**Goals:**

- Give owners and GMs one in-story Voice Lab destination containing the complete existing Voice Lab toolset.
- Synchronize StoryForge character identity into Voice Lab without duplicating or overwriting local voice work.
- Preserve a character's assigned voice when the StoryForge character is renamed.
- Scope the embedded roster to the current story while retaining standalone Voice Lab behavior.
- Keep all failures optional and recoverable so Voice Lab cannot block the story.

**Non-Goals:**

- Reimplementing Voice Lab screens in StoryForge or consolidating the two build systems.
- Persisting voice files, paths, presets, render history, or Voice Lab settings in Supabase.
- Sending Voice Lab edits back into StoryForge entity state.
- Providing remote/shared voice assets across different machines.
- Invoking an AI model or changing the chapter publication lifecycle.

## Decisions

### D1. Embed the existing Voice Lab web app in a GM-only story route

StoryForge adds `/stories/[storyId]/voice-lab`. The server component calls `requireUser`, loads the story, and requires the `owner` or `gm` role before returning any story snapshot. The page renders a client integration shell and an iframe whose source is `http://localhost:5173/?embed=storyforge&storyId=<opaque-id>`.

The iframe receives `allow="microphone; autoplay"` so Record Sample and playback continue to work. Voice Lab's embedded mode suppresses only its duplicate product heading; it retains its Roster, Assign preset, Record sample, Variants, Line player, Chapter, History, and Settings navigation. Voice Lab sends a narrow `postMessage` readiness event that the StoryForge parent validates by exact origin and matching story ID. No StoryForge authentication token, cookie, or Supabase credential is sent to the iframe.

An iframe was selected over copying React components because the current Voice Lab screens depend extensively on their own API types, CSS, audio lifecycle, and long-running Chapter state. Copying them would create two implementations and make standalone Voice Lab changes drift. A simple external link was rejected because it does not satisfy the in-StoryForge workspace requirement.

### D2. The authenticated StoryForge browser performs local synchronization

The Voice Lab sidecar cannot safely retrieve a hosted user's loopback data, and a hosted StoryForge server cannot reach the user's `localhost`. The authorized story page therefore obtains a bounded snapshot from StoryForge and posts it directly from the browser to `http://localhost:8000/storyforge/stories/{storyId}/sync`.

The snapshot contains only the story ID/title and active StoryForge entities whose normalized type is `character`: entity ID, name, an optional generic string `description`, type, and `updatedAt`. No canon, private notes, chapters, member identities, API keys, or arbitrary entity JSON are copied. The FastAPI request is validated and bounded. Its mutating route checks the browser `Origin` against configured local StoryForge origins in addition to CORS.

Synchronization runs on initial workspace entry and when the page regains focus, with a debounced **Sync now** control for explicit recovery. It is idempotent: replaying the same snapshot produces no duplicate roster rows. This is eventual synchronization, not realtime subscription infrastructure.

The generic `character` entity type is used without branching on genre, universe, or media. Universes remain free to define the character's fields; only a present string `description` is copied as optional source context.

### D3. Stable links live only in Voice Lab SQLite

Voice Lab adds two local tables:

- `storyforge_story(story_id PRIMARY KEY, title, last_synced_at)`
- `storyforge_character_link(story_id, entity_id, character_id UNIQUE REFERENCES character(id) ON DELETE CASCADE, source_description, source_updated_at, active, last_synced_at, PRIMARY KEY(story_id, entity_id))`

The normal additive `db.init_db()` migration creates these tables and indexes. This is local SQLite state, so Supabase RLS does not apply. StoryForge adds no persisted table or column; StoryForge authorization is enforced before the browser receives the sync snapshot.

On first sync, a StoryForge entity gets a new Voice Lab character plus a link in one transaction. Later syncs update the linked character's name and link metadata but preserve `voice_kind`, `voice_ref`, variants, samples, aliases, pitch/speed, appearance, renders, and local Voice Lab settings. Existing unlinked Voice Lab rows are never silently claimed by matching name; the stable link, not a name collision, establishes identity.

Linked records absent from a complete later snapshot are marked inactive for that story, not deleted. Their assets remain recoverable, and a later reappearance reactivates the same link. Deleting a linked Voice Lab character is explicit and removes only the local link/assets through the existing delete workflow; the next sync may recreate an unvoiced local record for the still-active StoryForge entity after a clear warning.

### D4. Field ownership is visible and one-directional

StoryForge owns the linked character's source story ID, source entity ID, current name, source description, source type, source update timestamp, and active state. Voice Lab owns voice description/tuning, aliases used for speaker matching, assigned preset or clone, samples, variants, appearance configuration, and generated media.

The embedded Roster identifies linked rows and prevents editing the StoryForge-owned name in Voice Lab. A user follows a link back to the StoryForge entity to rename it. Voice Lab-owned changes are immediately visible throughout the embedded Voice Lab UI and are exposed to StoryForge only as a local status summary (linked/unlinked and assigned/unassigned); they are never written into StoryForge's structured entity data.

Full two-way entity editing was rejected because it would let a local unauthenticated sidecar mutate canonical cloud story state and create conflict resolution requirements. Explicit ownership gives the user one correct edit location per field.

### D5. Story-scoped Voice Lab queries preserve standalone compatibility

`GET /characters` gains an optional `story_id`. With no filter it retains current standalone behavior. With a story ID it returns active characters linked to that story. The Vite app reads embedded query parameters once, passes the scope to roster-dependent API calls, and keeps its Chapter screen mounted across its internal tab changes as it does today.

Standalone-created characters remain available in standalone mode and are not injected into an embedded story unless explicitly linked in a future change. Global Voice Lab settings remain machine-wide.

### D6. Chapter rendering prefers stable links

StoryForge chapter-render requests include the story ID and, where available from parsing, a source entity ID/name map. Voice Lab first resolves a speaker through an active link for that story, then through that linked character's local aliases, then through the existing name match, and finally through the narrator fallback. This preserves old behavior while preventing a StoryForge rename from detaching an assigned voice.

### D7. Availability and failure remain non-blocking

The StoryForge shell separately tracks sidecar health, sync status, and iframe readiness. A timeout or invalid response shows a recoverable local-service card with **Retry**, **Open Voice Lab separately**, and launcher guidance. The last successful local data remains untouched. Sync is not automatically retried in a tight loop, and retry exhaustion has no effect on chapter generation or publication.

Invalid sync payloads return a validation error without partial writes. SQLite sync is transactional. If iframe readiness does not arrive within a bounded interval, StoryForge reports the UI as unavailable even when the FastAPI sidecar is healthy. No AI output is involved, so model-output validation and model retry behavior do not apply.

## Risks / Trade-offs

- **Cross-origin iframe browser behavior** → Use explicit local origins, an exact-origin readiness handshake, and only the microphone/autoplay permissions Voice Lab needs.
- **Hosted HTTPS blocks embedded HTTP localhost on some browsers** → Treat this as a local-deployment feature, detect failure, and offer the standalone local URL. Do not weaken global browser security headers.
- **Two browser tabs sync stale snapshots in different orders** → Compare `source_updated_at`; older entity data cannot overwrite a newer link. A complete snapshot may change activity only when its sync timestamp is not older than the last accepted story sync.
- **Existing Voice Lab character has the same name** → Create a separate stable linked record; never merge voice assets based on name alone.
- **StoryForge character is deleted accidentally** → Mark the link inactive and retain every Voice Lab asset; no automatic local deletion occurs.
- **Voice Lab is started without the Vite UI** → Show sidecar health separately from iframe readiness and allow retry once both processes are running.
- **Roster synchronization exposes story data locally** → Copy only bounded character identity fields into a loopback-only database; do not send chapters, canon, members, or credentials during sync.

## Migration Plan

1. Add the two SQLite tables and sync/query helpers through additive startup migration.
2. Add and test the bounded FastAPI sync API and story-scoped roster query without changing default `/characters` behavior.
3. Add Voice Lab embedded mode and readiness handshake while verifying standalone mode remains unchanged.
4. Add the authenticated StoryForge route, navigation entry, client sync bridge, status shell, and iframe.
5. Update chapter rendering to prefer stable links and retain its existing fallback chain.
6. Document combined-launcher and integrated-workspace behavior.

Rollback removes the StoryForge navigation/page and ignores the new local tables. Existing Voice Lab character and audio rows remain intact; the additive tables can remain harmlessly on disk.

## Open Questions

None. This proposal deliberately uses one-way identity synchronization with local voice ownership; broader two-way canonical editing is outside scope.
