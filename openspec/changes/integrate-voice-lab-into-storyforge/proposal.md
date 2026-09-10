## Why

StoryForge can request a Voice Lab chapter render, but Voice Lab still feels like a separate application: GMs must switch windows, maintain a second roster by hand, and rely on matching names. StoryForge needs an in-story Voice Lab workspace backed by stable character links so voice work follows the story without merging cloud story state with local voice assets.

**Build-plan phase:** Phase 8 (Polish). This extends the optional local presentation workflow after chapter publication and does not alter the turn loop or make audio part of durable narrative state.

## What Changes

- Add a GM-only **Voice Lab** destination to each StoryForge story.
- Present the complete existing Voice Lab interface inside that StoryForge destination, with an embedded mode that removes duplicate outer chrome while retaining Voice Lab's Roster, Assign preset, Record sample, Variants, Line player, Chapter, History, and Settings screens.
- Automatically synchronize eligible StoryForge character entities into a story-scoped Voice Lab roster using stable StoryForge story and entity IDs rather than names.
- Make StoryForge authoritative for synchronized character identity and activity, while Voice Lab remains authoritative for local voices, recordings, variants, appearance references, generated audio, and Voice Lab settings.
- Display connection and synchronization status in StoryForge, including recoverable controls when the local Voice Lab service or UI is unavailable.
- Preserve unlinked standalone Voice Lab characters and protect voice assets when StoryForge entities are renamed, removed, archived, or temporarily absent.
- Use stable roster links for chapter speaker dispatch, retaining narrator/name fallback for characters that are not linked.

## Non-goals

- Porting Voice Lab's React screens into the Next.js source tree or replacing its local FastAPI service.
- Storing voice samples, generated audio, local paths, Voice Lab settings, or cloned-voice data in Supabase.
- Allowing Voice Lab to edit StoryForge entity state, canon, prose, permissions, or story membership.
- Making Voice Lab required for opening, editing, generating, publishing, or reading a StoryForge story.
- Deleting local voice assets automatically when a StoryForge entity disappears.
- Adding genre-, universe-, or media-specific entity rules.

## Capabilities

### New Capabilities

- `story-voice-lab-workspace`: An authenticated, GM-only StoryForge story destination that hosts the full local Voice Lab UI and reports local availability.
- `story-voice-roster-sync`: Stable, story-scoped synchronization between eligible StoryForge characters and Voice Lab roster records with explicit field ownership and safe lifecycle behavior.

### Modified Capabilities

None.

## Impact

- StoryForge gains a `/stories/[storyId]/voice-lab` page, navigation entry, browser-side local-service bridge, connection/sync status UI, and focused tests.
- Voice Lab web gains an embeddable story-scoped mode while remaining usable as a standalone Vite application.
- Voice Lab FastAPI/SQLite gains stable source identifiers, activity/sync metadata, story-scoped roster queries, and an idempotent StoryForge roster-sync endpoint.
- The combined launcher continues to start both local apps; the StoryForge integration still depends on Voice Lab at `localhost:5173` and its sidecar at `localhost:8000`.
- No StoryForge/Supabase migration or new AI model call is required.
