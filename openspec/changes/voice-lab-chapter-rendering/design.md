## Context

StoryForge publishes chapters through a server-side generation path and reports
completion to the initiating browser through SSE. Voice Lab is an independent,
local FastAPI sidecar at `localhost:8000`; it already parses Markdown,
recognizes its own roster, and caches synthesized lines. A hosted StoryForge
server cannot safely reach a user's loopback sidecar, but the GM's browser can.

## Goals / Non-Goals

**Goals:**

- Give each GM browser an explicit Off, Manual, or Auto choice.
- Start a full local speech-render job after a confirmed chapter publication
  without delaying StoryForge's turn lifecycle.
- Reuse Voice Lab's parser, roster lookup, narrator preset, voice dispatch,
  cache, and append-only render history.
- Show local-sidecar unavailability or job progress as non-blocking feedback.

**Non-Goals:**

- Persist the preference to StoryForge/Supabase or expose it to other members.
- Upload prose or audio outside loopback, synchronize playback, or render
  images.
- Invoke a model role, run LLM attribution, or add a new database table.

## Decisions

### GM browser owns the preference and sidecar request

The mode is kept in browser `localStorage` and controls are rendered only for
GMs. A local TTS sidecar is a machine-specific optional tool, so making a
shared StoryForge record would expose a setting that other devices cannot
honor. The client calls `http://localhost:8000` directly; StoryForge's server
never proxies the chapter or requires a Voice Lab process.

Alternatives considered:

- **Store mode in `stories.turn_config`:** rejected because a remote member or
  hosted deployment cannot access the GM's local sidecar.
- **Call Voice Lab from the generation route:** rejected because it would make
  publication depend on a machine-local service reachable only from the
  browser.
- **Only open the Voice Lab UI:** rejected because it still leaves parsing and
  speech rendering as a manual second step.

### Completion-triggered rendering is client-side and best effort

The generation panel starts an auto render only after it receives the existing
`done` SSE event, which is emitted after `generateTurn` returns a published
chapter id. Manual controls can start the same job for any published chapter.
The action uses the saved chapter prose returned by the Story page, rather than
streamed draft prose.

### Voice Lab renders a bounded in-memory job

`POST /storyforge-render` accepts an opaque StoryForge chapter id and Markdown,
parses without optional LLM attribution, skips headings/explicitly unspeakable
segments, routes matching Voice Lab characters through their existing voice
configuration, and routes all other speech through the saved narrator preset.
The sidecar serializes work through its existing synthesis resources and tracks
an in-memory job with queued/running/completed/failed counts. A status endpoint
supports lightweight UI polling. The job is intentionally ephemeral; rendered
audio is retained by Voice Lab's existing cache/history.

### Failure is isolated

The client aborts its request promptly and displays a recoverable message when
the sidecar is offline or rejects a job. Sidecar job failures are recorded per
line where applicable, increment the job's failure count, and continue with
remaining segments. Neither path retries or changes StoryForge's published
chapter.

### CORS is limited to local development origins

Voice Lab extends its allowed origins to StoryForge's local port 3100
(`localhost` and `127.0.0.1`), while retaining the existing Voice Lab Vite
origins. No wildcard origin is introduced.

## Risks / Trade-offs

- **Browser closes after automatic submission** -> the accepted sidecar task
  continues independently; the StoryForge UI may not show its final status.
- **Voice Lab is not running** -> a visible non-blocking error offers manual
  retry after starting the shared launcher.
- **Long chapter occupies local GPU** -> one sequential job intentionally
  respects existing synthesis/cache behavior; Manual and Off remain available.
- **Character names differ across applications** -> only exact roster matches
  use character voices; all others safely use Voice Lab's narrator preset.
- **Sidecar restarts** -> in-memory job status is lost, but completed audio
  cache/history survives and no StoryForge data is affected.

## Migration Plan

No migration is required. Existing Stories default to Off the first time their
GM opens the controls. Removing browser storage or stopping Voice Lab reverts
the behavior without touching chapters, StoryForge state, or voice assets.

## Open Questions

None. This change defines "rendering" as cached local speech synthesis; scene
images and playback remain explicit Voice Lab UI actions.
