## Context

The repository already has independent Windows launchers:
`storyforge-local.bat` starts StoryForge's local Supabase-backed web app and
`experiments/voice-lab/voice-lab.bat` starts the experimental Vite UI and its
local TTS sidecar. Their separate prerequisite checks, dependency installation,
service startup, browser opening, and user-facing status messages are proven
and remain their owners' responsibility.

## Goals / Non-Goals

**Goals:**

- Provide a one-click local session entry point that starts both applications.
- Fail before launching either child when either expected launcher is absent.
- Keep all startup logic in the existing child launchers.
- Make the independently hosted URLs and shutdown model discoverable.

**Non-Goals:**

- Add application, API, database, or authentication integration.
- Manage child-process lifetime or attempt to stop Supabase, Vite, or TTS
  processes automatically.
- Duplicate prerequisite checks or install Voice Lab dependencies directly.

## Decisions

### Root orchestration batch delegates rather than merges scripts

The new `storyforge-voice-lab.bat` will live at the repository root, resolve
its paths from `%~dp0`, verify both child `.bat` files, then launch each via
its own `cmd` process. This keeps a double-clicked session usable from any
working directory and lets each app retain its existing prerequisite and
first-run behavior.

Alternatives considered:

- **Copy both launch scripts into one file:** rejected because paths,
  environment setup, and future fixes would drift.
- **Call child scripts sequentially:** rejected because both scripts wait and
  open long-running windows, so the second application would never start.
- **Embed Voice Lab in the StoryForge web app:** rejected because it crosses
  the experiment boundary and is outside this launcher-only change.

### One readiness-independent process window per child launcher

Each child is started in its own titled `cmd` process. The combined launcher
does not probe application ports or impose a startup order: StoryForge already
manages its local stack and Voice Lab already manages its local TTS service.
Both child scripts own browser timing and startup failures.

### Documentation makes the boundary explicit

The root README will describe this as a convenience launcher, list StoryForge
at `http://localhost:3100` and Voice Lab at `http://localhost:5173`, and state
that no runtime data is exchanged between them.

## Risks / Trade-offs

- **A child prerequisite is missing** → the delegated launcher presents its
  existing diagnostic; the parent validates only launcher presence.
- **A child fails after its window opens** → its console remains visible with
  the error; the other application is unaffected.
- **Port collisions or slow services** → child launchers retain their current
  behavior and diagnostics; the parent does not mask their output.
- **Users infer an application integration** → the batch name and README
  explicitly call this a local-session convenience, not a data connection.

## Migration Plan

No data or deployment migration is required. Add the launcher and docs;
removing the new launcher later has no effect on the standalone launchers or
on running services.

## Open Questions

None. The requested connection is implemented as a joint Windows launcher;
production Voice Lab integration remains a separate, future StoryForge change.
