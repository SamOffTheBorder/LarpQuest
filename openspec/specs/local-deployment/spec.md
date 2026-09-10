# local-deployment Specification

## Purpose
TBD - created by archiving change fully-local-deployment. Update Purpose after archive.
## Requirements
### Requirement: Local deployment configuration

The application SHALL run against a local Supabase stack, a local model
provider, and a localhost origin, with no required cloud credential.

#### Scenario: Starting with no OpenRouter key

- **WHEN** the application starts with `OPENROUTER_API_KEY` unset and every
  configured role resolving to a local model
- **THEN** startup succeeds and generation works, because the key is optional
  by design

#### Scenario: Local origin for magic links

- **WHEN** `NEXT_PUBLIC_SITE_URL` is a localhost origin and a user requests a
  sign-in link
- **THEN** the magic link is built against that origin and is delivered to the
  local mail catcher rather than to an external mail provider, so sign-in
  completes with no outbound email

### Requirement: Deployment privacy preflight

The application SHALL report, per role, whether that role currently resolves to
a local or a remote model, and SHALL report whether the database and the access
origin are local. The preflight SHALL report and SHALL NOT block.

#### Scenario: All-local story reports fully local

- **WHEN** a story's every configured role resolves to a local model, the
  database URL is loopback, and the site URL is loopback
- **THEN** the preflight reports every role as local and reports the database
  and origin as local

#### Scenario: A remote role is named

- **WHEN** one role resolves to a remote model while the rest are local
- **THEN** the preflight names that specific role as remote rather than
  reporting a single aggregate status

#### Scenario: A fallback to a remote default is surfaced

- **WHEN** a story's `model_config` has no entry for a role, so the role falls
  back to a remote default model
- **THEN** the preflight reports that role as remote and marks it as resolved
  by fallback rather than by explicit configuration

#### Scenario: Local models but a hosted database

- **WHEN** every role resolves to a local model but the configured database URL
  is not loopback
- **THEN** the preflight reports the deployment as not fully private, naming
  the database as the reason, rather than reporting all-clear on the strength
  of the models alone

#### Scenario: A model provider on another machine is distinguished from local

- **WHEN** a role resolves to a local-provider model but the provider's base
  URL points at a non-loopback host
- **THEN** the preflight distinguishes that from a loopback provider, so a GM
  can tell a same-machine deployment from a self-hosted remote one

#### Scenario: Preflight does not block generation

- **WHEN** the preflight reports one or more remote roles
- **THEN** generation still proceeds normally; the report is informational

### Requirement: One-step local launcher

The repository SHALL provide a double-clickable Windows launcher that brings
up the local deployment (local Supabase stack and the web app) without the
user hand-running each command, and MUST NOT overwrite an existing hosted
`.env.local`. The repository SHALL also provide an optional root-level
Windows launcher that starts this StoryForge launcher and the independent
Voice Lab launcher from `experiments/voice-lab` in separate console windows.
The combined launcher SHALL validate both delegated launcher files before
starting either application and SHALL NOT copy, alter, or merge their startup
logic.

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
- **THEN** it starts StoryForge and Voice Lab in separate console windows and
  allows each delegated launcher to perform its own checks and startup work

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

### Requirement: Local model preset at story creation

Story creation SHALL offer a local model preset that seeds every configurable
text role with a local model, so a story created on a local deployment is
runnable without per-role hand configuration.

#### Scenario: Creating a story with the local preset

- **WHEN** a GM creates a story and selects the local preset
- **THEN** the story's `model_config` is seeded with local models for the
  configurable text roles, and the story generates without further model
  configuration

#### Scenario: Default remains unchanged

- **WHEN** a GM creates a story without selecting the local preset
- **THEN** the story is seeded with the existing defaults, unchanged from
  current behavior

#### Scenario: Preset is a starting point, not a lock

- **WHEN** a story created with the local preset has one role changed to a
  remote model afterward
- **THEN** the change is accepted and the preflight reports that role as remote
