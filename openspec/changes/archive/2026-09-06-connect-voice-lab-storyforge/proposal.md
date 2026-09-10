## Why

StoryForge and the offline Voice Lab experiment both have working Windows
launchers, but starting a local storytelling session with narration requires
opening each project separately. A single entry point makes the existing local
tools practical to use together without coupling the experimental service into
the StoryForge application.

**Build-plan phase:** Phase 8 (Polish). This changes only the local developer
experience; it does not alter the engine, narrative state, or turn loop.

## What Changes

- Add a double-clickable root-level Windows batch launcher that starts the
  existing StoryForge local launcher and `experiments/voice-lab` launcher.
- Validate that both delegated launcher files exist before starting either
  project, and report a clear recovery path if the checkout is incomplete.
- Document the combined launcher, its URLs, prerequisites, and shutdown
  behavior alongside the existing local launch instructions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `local-deployment`: local launch support also provides an optional combined
  StoryForge and Voice Lab entry point while retaining the separate launchers.

## Non-goals

- No Voice Lab source code is moved into `apps/web`.
- No StoryForge API, database schema, authentication flow, or turn behavior is
  changed.
- No browser-level, network-level, or data-level integration is introduced;
  the launcher only starts the two independent local applications together.
- No Voice Lab model weights, Python environment, or Node dependencies are
  installed or modified by the new launcher beyond the setup behavior already
  owned by Voice Lab.

## Impact

- New root-level `.bat` launcher plus a small README update.
- Delegates to `storyforge-local.bat` and
  `experiments/voice-lab/voice-lab.bat` without duplicating their startup
  logic.
- Requires the existing StoryForge prerequisites (Docker, Ollama, Node) and
  the existing Voice Lab prerequisites (Node and its Python virtual
  environment).
