## Why

Voice Lab can already turn a Markdown chapter into locally rendered speech, but
moving a completed StoryForge chapter into that workflow is manual and easy to
forget. GMs need a clear choice between never using Voice Lab, asking it to
render selected chapters, or automatically starting a local render when their
chapter generation finishes.

**Build-plan phase:** Phase 8 (Polish). This is an opt-in presentation-sidecar
integration layered on top of published chapters; it does not alter durable
narrative state or the turn loop.

## What Changes

- Add a GM-visible Voice Lab rendering preference with three local-browser
  modes: **Off**, **Manual**, and **Automatic after chapter completion**.
- Add manual controls on published chapter cards to start a Voice Lab render.
- When Automatic mode is selected, have the generating GM's browser request a
  local Voice Lab chapter render immediately after StoryForge confirms the
  chapter is published.
- Add a loopback-only Voice Lab API that accepts a completed chapter, parses
  it with the existing roster-aware parser, and renders its speakable segments
  in the background using the existing character/preset voice dispatch.
- Report unavailable or failed local-sidecar requests without affecting
  StoryForge chapter publication or retries.

## Capabilities

### New Capabilities

- `voice-lab-chapter-rendering`: optional, local-browser initiation and
  background rendering of completed StoryForge chapters through the existing
  Voice Lab sidecar.

### Modified Capabilities

None.

## Non-goals

- No StoryForge chapter prose, state, settings, or voice assets are stored in
  Voice Lab's cloud services; the sidecar remains loopback-only.
- No chapter publication, extraction, indexing, or retry waits for Voice Lab.
- No audio playback UI, synchronization, or binary audio storage is added to
  StoryForge.
- No automatic scene-image generation is started by this integration.
- No genre, universe, or media-specific behavior is introduced.

## Impact

- StoryForge gains small GM-only client controls and a browser-local
  preference; no Supabase migration or RLS change is required.
- Voice Lab gains a local background-render endpoint and allows the local
  StoryForge development origin through its existing CORS configuration.
- The feature requires the Voice Lab sidecar at `http://localhost:8000`; Off
  mode makes no network request to it.
