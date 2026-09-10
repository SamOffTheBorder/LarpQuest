## MODIFIED Requirements

### Requirement: One-step local launcher

The repository SHALL provide a double-clickable Windows launcher that brings
up the local deployment (local Supabase stack and the web app) without the
user hand-running each command, and MUST NOT overwrite an existing hosted
`.env.local`. The repository SHALL also provide an optional root-level
Windows launcher that starts this StoryForge launcher and the independent
Voice Lab launcher from `experiments/voice-lab` in separate console windows.
The combined launcher SHALL validate both delegated launcher files before
starting either application, SHALL parse successfully when launched by
double-clicking or through `cmd.exe`, and SHALL NOT copy, alter, or merge
their startup logic.

#### Scenario: Launcher checks prerequisites before starting anything

- **WHEN** the StoryForge launcher runs and Docker or Ollama is not reachable
- **THEN** it reports which prerequisite is missing and exits without
  attempting to start the stack

#### Scenario: Launcher generates local env overrides without touching hosted config

- **WHEN** the StoryForge launcher runs for the first time and no local env
  file exists yet
- **THEN** it creates a separate local-only env file loaded before the
  existing `.env.local`, and the existing `.env.local` is left byte-for-byte
  unchanged

#### Scenario: Re-running the launcher does not regenerate an existing config

- **WHEN** the StoryForge launcher runs again after the local env override
  exists
- **THEN** it does not overwrite that file, preserving any values the user
  has since edited into it

#### Scenario: Combined launcher starts both local tools

- **WHEN** a user runs the root-level combined launcher and both delegated
  launcher files exist
- **THEN** it parses successfully, starts StoryForge and Voice Lab in separate
  console windows, and allows each delegated launcher to perform its own
  checks and startup work

#### Scenario: Combined launcher detects an incomplete checkout

- **WHEN** a user runs the combined launcher and either the StoryForge or
  Voice Lab delegated launcher is absent
- **THEN** it names the missing file, starts neither application, and exits
  with a non-zero status

#### Scenario: Combined launcher preserves service ownership

- **WHEN** the combined launcher starts both delegated launchers
- **THEN** it does not probe, configure, or exchange data with either
  application's services, and their existing standalone URLs and shutdown
  behavior remain unchanged

#### Scenario: Combined launcher handles literal diagnostic text

- **WHEN** the combined launcher reports missing delegated launcher files
- **THEN** diagnostic text containing literal parentheses does not terminate a
  batch control block or prevent either application from starting when both
  files are present
