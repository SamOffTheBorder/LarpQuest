## 1. Voice Lab render job

- [x] 1.1 Add validated chapter-render request and job-status API models to the Voice Lab sidecar.
- [x] 1.2 Implement a non-blocking, cache-aware background speech render job that reuses existing parser, character dispatch, and narrator fallback behavior.
- [x] 1.3 Limit Voice Lab CORS to existing origins plus StoryForge local development origins and add sidecar tests for render job behavior.

## 2. StoryForge controls

- [x] 2.1 Add a browser-local GM render-mode control with Off, Manual, and Auto choices.
- [x] 2.2 Add a reusable client bridge that starts a local Voice Lab render without blocking StoryForge.
- [x] 2.3 Add manual chapter controls and automatic initiation after the published-chapter SSE completion event.

## 3. Verification and documentation

- [x] 3.1 Add focused StoryForge tests for mode persistence, manual requests, automatic completion requests, and sidecar failure handling.
- [x] 3.2 Document local Voice Lab chapter rendering setup, modes, and resilience behavior.
- [x] 3.3 Run targeted Voice Lab and StoryForge tests, type checks, and OpenSpec validation.
