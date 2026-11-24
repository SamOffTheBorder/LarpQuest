# Done note: self-host distribution plan

By: Claude (Opus subagent, planner lane) · Date: 2026-11-24 · Handoff: Manager brief in chat (owner ask of 2026-11-24: Docker install for other people, private material kept out, a demo)

## Result

Proposal written and valid. The OpenSpec change `openspec/changes/self-host-distribution/` is complete (proposal, design, tasks, three capability specs) and passes `openspec validate`, both normal and `--strict`. Nothing was implemented, and nothing outside the change folder and this note was changed.

## What was done

- `openspec/changes/self-host-distribution/.openspec.yaml`
- `proposal.md`: why, the build-plan phase (Phase 8 / post-phase packaging; no tables, roles or migrations), what changes, non-goals, capabilities, impact.
- `design.md`, decisions 1-14:
  - the stack comparison (CLI stack, Supabase self-host images, plain Postgres) and the compose layout;
  - the one-URL problem and how to solve it;
  - the app image, and setup, secrets and migrations;
  - accounts, bridges and Ollama;
  - the background-work scheduler;
  - the optional-parts table and the ports and bind addresses;
  - the public/private table with its keep-out mechanisms;
  - the three options for the already-public history, with what each needs from the owner;
  - the demo;
  - AI roles, RLS and failure behavior.

  It ends with the flags, a phase check and 13 open questions, each with a recommendation.
- `tasks.md`: 12 groups and 62 tasks, each two hours or less. Group 1 holds the owner GATE tasks. There are no migrations and no git or visibility actions.
- `specs/self-host-install/spec.md`: 9 requirements.
- `specs/public-private-boundary/spec.md`: 5 requirements.
- `specs/demo-instance/spec.md`: 5 requirements.

## Recommendation in five lines

1. Ship a Docker Compose stack built from pinned, trimmed Supabase self-host images plus a locally built Next.js standalone app image. It runs on Windows, macOS and Linux and needs only Docker.
2. `storyforge setup` generates every secret into a git-ignored `instance/.env` and never overwrites it. Migrations apply automatically and are compatible with the Supabase CLI. The default bind is loopback, LAN is opt-in (signup off, SMTP required), and Postgres is never published.
3. Publish a new organization repository from an allow-list export. The owner makes the old public repository private, which removes the photos and NarutoLarp from public view (anyone who already cloned or forked it keeps a copy). No agent rewrites history or pushes.
4. Keep private material (campaigns, chapters, images, photos, handoffs) in a private repository or a folder outside the repo. A versioned pre-push guard, also run in CI, blocks private paths, media, `.env`, secrets, large files, and names from a private term list stored outside the repo.
5. The demo is the fictional campaign "Lanternfall", seeded by the deterministic importer with zero model calls. It can be read with no key and played with a free OpenRouter key, Ollama, or the person's own Claude subscription. The stub narrator is deferred because it needs a gateway change.

## Checks

| Check | Result | Output or evidence |
|---|---|---|
| `openspec validate self-host-distribution` | Pass | `Change 'self-host-distribution' is valid` (exit 0) |
| `openspec validate self-host-distribution --strict` | Pass | `Change 'self-host-distribution' is valid` (exit 0) |
| Scenarios use exactly four hashes | Pass | All `#### Scenario:` headers; validator accepted every requirement |

## Failed or skipped

- No runtime checks were run (brief: no docker, database or git-write commands). Every "verify" item in the design is unconfirmed. Each one is a task:
  - the pinned Supabase images accepting the legacy HS256 keys (4.2);
  - the shared-namespace LAN hairpin (4.6);
  - Docker Desktop reaching host loopback through `host.docker.internal` (8.4);
  - the Inngest 4 self-host flags (9.1);
  - pdfkit file tracing (3.4);
  - the Sentry build exiting 0 without a token (3.3);
  - the importer making zero model calls (10.4).
- Upstream Supabase and Inngest documentation was not checked against current releases during planning.
- Finding, not verified at runtime: local extraction has no drain on the `.bat` path (no cron, no launcher loop). The compose scheduler covers Docker installs. The `.bat` path is left unchanged.
- `StoryForgeLoginTest` was deliberately not read. No `.env*` file other than `.env.example` was read.
- I did not append to `handoffs/history/done-notes-log.md`, because the brief limits writes to the change folder and this note. The Manager may add the line.
- Overlap to note: the sibling draft `openspec/changes/player-privacy-and-profiles/` proposes a site-level roles table (`story-and-site-roles`). This change deliberately adds no instance-admin table. If that change lands first, `storyforge add-user` could later assign a site role, but nothing here depends on it.

## Questions for the owner

Each has a recommendation; full text is in `design.md` under "Open questions".

1. **Repository strategy.** New organization repository from a clean export, and make the old repository private.
2. **Licence.** Choose one before the first push: AGPL-3.0 so hosted forks share changes, Apache-2.0 or MIT for the widest reuse, or source-available to keep commercial use.
3. **"Story structure" public?** The format, the scrubbed GM rule framework and the fictional example go public. Real campaign structure stays private.
4. **"Get as much stuff off of a local model".** Did you mean run more on local models, or less? The plan supports both; the demo needs no paid key and no GPU. Please confirm so the docs lead with the right default.
5. **"Demo out".** Self-hosted seeded demo plus a docs page first. A hosted public demo comes after the Cloudflare work.
6. **Network access.** Loopback only for the first release; LAN mode with SMTP second.
7. **Subscription bridges.** Operator-only, documented as personal use. Check the Anthropic and Google terms first.
8. **Accounts.** No instance-admin table; the operator adds LAN users with `add-user`.
9. **Old repository and photos.** Make it private now, separately from this change.
10. **`StoryForgeLoginTest`.** Please check it yourself and rotate it if it is a credential.
11. **Plan files.** Keep `LAUNCH_PLAN.md` and `FUTURE_IDEAS.md` private. Publish the build plan and `legal/` only after a read.
12. **Prebuilt image on GitHub Container Registry.** Later; build locally first.
13. **Default local preset.** Ship a neutral default and document the abliterated models as an option.

## Review

Not yet reviewed. Different-model review needed (Codex B or Gravity) before tasks start.

## Next

1. The owner answers gates 1.1-1.4.
2. A reviewer checks this change.
3. Builder tasks start with group 2 (export and guard) and group 3 (app image), which do not depend on each other.
