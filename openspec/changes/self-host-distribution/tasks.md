Each task is two hours or less. No task adds a migration, table, AI role or
model-routing change. No task runs git history rewrites, pushes, visibility
changes or deletes; those are owner actions (design decision 12).

## 1. Owner gates

- [ ] 1.1 GATE: owner chooses the repository strategy (design decision 12; recommended option 1, new organization repository from a clean export) and decides separately whether to make the old repository private now
- [ ] 1.2 GATE: owner chooses a licence before the first public push (open question 2)
- [ ] 1.3 GATE: owner confirms the public/private reading of "story structure" (open question 3) and which of `STORYFORGE_BUILD_PLAN.md`, `gm-rules/`, `legal/`, `LAUNCH_PLAN.md` and `FUTURE_IDEAS.md` go on the allow-list (open question 11)
- [ ] 1.4 GATE: owner confirms what "get as much stuff off of a local model" and "a demo out" mean (open questions 4 and 5) so the docs lead with the right default
- [ ] 1.5 Owner checks `StoryForgeLoginTest` and rotates the credential if it is one (open question 10); agents do not read it

## 2. Public export and guard

- [ ] 2.1 Write `scripts/public-export/allowlist.txt` from the design decision 11 table (paths and globs; everything else excluded), pending gate 1.3 for the owner-decision rows
- [ ] 2.2 Write `scripts/public-export/export.mjs`: copy allow-listed paths into a target folder outside the working repository, refuse a target inside it, run the guard on the result, exit non-zero on any finding; no git commands, no deletes outside the fresh target, refuse a non-empty target
- [ ] 2.3 Write `scripts/public-export/guard.mjs` with the rules in design decision 11 mechanism 4 (denied paths, media outside `docs/static/` and `examples/`, `.env*` other than `.env.example`, files over 1 MB, JWT / `sk-or-` / `sk-ant-` shaped strings, the home path, terms from the private list outside the repository); unit tests with fictional fixtures
- [ ] 2.4 Add `.githooks/pre-push` calling the guard on the files being pushed, and document `git config core.hooksPath .githooks`
- [ ] 2.5 Add a CI job that runs the guard on every push; it uses the private term list only when present as an encrypted secret and otherwise runs the other rules
- [ ] 2.6 Inventory tests, fixtures and scripts that contain real player names or the `NarutoLarp` folder name (search driven by the private term list, not by a list in the repo); record the file list in the done note only
- [ ] 2.7 Replace the names found in 2.6 with fictional names in tests and fixtures; `npm test` still passes
- [ ] 2.8 Remove the `NarutoLarp` default from `apps/web/scripts/run-import.ts`; the campaign folder becomes a required argument with a usage message
- [ ] 2.9 Scrub the docs pages and archived OpenSpec changes that name players or the private campaign, for the allow-listed set only
- [ ] 2.10 Add the public ignore rules to the root `.gitignore` (`instance/`, `campaigns/`, `GenImages/`, `experiments/`, `*.local`, `.env*` except `.env.example`; `handoffs/` in the export only)
- [ ] 2.11 Dry-run the export into a scratch folder outside the repository and confirm the guard reports zero findings; record the finding counts per rule before and after

## 3. App image

- [ ] 3.1 `next.config.ts`: set `output: 'standalone'` only when `NEXT_OUTPUT=standalone`; add `outputFileTracingIncludes` for `legal/*.md` and pdfkit font data; confirm a normal `npm run build` output is unchanged
- [ ] 3.2 Write `docker/app.Dockerfile`: multi-stage, pinned Node LTS, `npm ci`, `next build` with `NEXT_PUBLIC_*` build args, runtime stage with `.next/standalone`, `.next/static` and `public`, non-root user
- [ ] 3.3 Confirm the image build exits 0 with empty Sentry DSNs and no `SENTRY_AUTH_TOKEN`
- [ ] 3.4 Smoke-test a PDF export and a legal page in the running container to prove the traced files are present

## 4. Supabase compose

- [ ] 4.1 Vendor Kong config and database init SQL from Supabase's `docker/` directory at a pinned release into `docker/supabase/`, with the Apache-2.0 notice and the source release recorded
- [ ] 4.2 Verify the pinned images accept the legacy HS256 `anon` and `service_role` keys the app sends; record the image tags and the result
- [ ] 4.3 Write `docker/compose.yml` core services (`db`, `auth`, `rest`, `realtime`, `storage`, `meta`, `kong`, `mailpit`) with pinned tags, named volumes, every published port on `BIND_ADDRESS`, and Postgres unpublished
- [ ] 4.4 Add health checks and `depends_on` conditions: `db` healthy, then `auth` and `storage` healthy, then `migrate` completed successfully, then `app` and `scheduler`
- [ ] 4.5 Configure the shared namespace (design decision 3a): `app` with `network_mode: service:kong`, Kong listening on 55321 internally, app port 3100 published on `kong`, `extra_hosts: host.docker.internal:host-gateway` on `kong`
- [ ] 4.6 Verify 3a: browser and app server both reach `http://localhost:55321`; sign-in cookie is shared; a signed Storage URL opens in the browser. If the LAN hairpin fails on a supported OS, stop and report so the 3b fallback can be scoped as its own tasks
- [ ] 4.7 Configure GoTrue site URL and redirect allow list from `instance/.env` so magic links land on the chosen host

## 5. Setup and migrations

- [ ] 5.1 Write `scripts/self-host/setup.mjs`: bind-mode and host prompts or flags, secret generation per design decision 5, HS256 signing of the anon and service keys, `instance/.env` written with mode 600 where supported, refusal when the file exists, `--rotate` limited to bridge tokens and the Studio password; unit tests for key shape and refusal
- [ ] 5.2 Write `storyforge.sh` and `storyforge.cmd` with subcommands `setup`, `up`, `down`, `logs`, `add-user`, `bridges`, `demo`; setup runs in a pinned Node container so the core install needs only Docker
- [ ] 5.3 Make `storyforge up` print the failing service and its last log lines when a dependency is unhealthy
- [ ] 5.4 Write `scripts/self-host/migrate.sh`: create `supabase_migrations.schema_migrations` if absent with the CLI's columns, apply unrecorded files in filename order, one transaction each, `ON_ERROR_STOP`, record each version, never edit or delete rows
- [ ] 5.5 Verify migrate on an empty volume (all 92 files apply), on a second run (no-op), and with a deliberately broken scratch migration in a throwaway copy (stops, names the file, `app` does not start, a fixed re-run resumes)

## 6. Accounts

- [ ] 6.1 Loopback mode: signup open, GoTrue SMTP pointed at Mailpit, Mailpit UI on loopback
- [ ] 6.2 LAN mode: setup sets `GOTRUE_DISABLE_SIGNUP=true`, refuses to finish without SMTP settings, and keeps Mailpit bound to loopback
- [ ] 6.3 Write `scripts/self-host/add-user` (called by `storyforge add-user <email>`): create the user through the GoTrue admin API from inside the compose network using the service key; never prints the key

## 7. Background work

- [ ] 7.1 Add the `scheduler` service: every 60 seconds post to `/api/worker/extract`, `/api/worker/memory` and `/api/worker/deadlines` with `Authorization: Bearer $WORKER_SECRET`; log and continue on failure
- [ ] 7.2 Verify a published chapter's extraction drains without manual calls, and that publication completes while the scheduler is stopped

## 8. Bridges and local models

- [ ] 8.1 Add `CLAUDE_BRIDGE_HOST` to `apps/web/scripts/claude-bridge.mjs` (default `127.0.0.1`); refuse to start without a token when the bind is not loopback, ignoring `CLAUDE_BRIDGE_ALLOW_NO_TOKEN`; tests for both cases
- [ ] 8.2 Same for `AGY_IMAGE_BRIDGE_HOST` in `apps/web/scripts/agy-image-bridge.mjs`
- [ ] 8.3 Write the `storyforge bridges` launcher: reads ports and tokens from `instance/.env`, starts both bridges with host Node; on Linux detects the Docker gateway address and binds it, never `0.0.0.0` by default
- [ ] 8.4 Verify the app container reaches both bridges through `host.docker.internal` on Docker Desktop (Windows) and on Linux; record macOS as verified or not tested
- [ ] 8.5 Document Ollama: host install by default, `OLLAMA_HOST` on Linux set to the gateway address, and the `ollama` profile for NVIDIA GPU users

## 9. Optional profiles

- [ ] 9.1 `research` profile: Inngest service with the generated event and signing keys, app `INNGEST_BASE_URL`, SDK URL through the shared namespace; verify the Inngest 4 self-host flags against the pinned version
- [ ] 9.2 `ollama` profile with NVIDIA GPU reservation
- [ ] 9.3 `studio` profile: Studio behind Kong basic auth with the generated password, bound to loopback only
- [ ] 9.4 Confirm `storyforge up` with no profiles starts none of them and the app works without them (research jobs stay queued, Voice Lab reports unavailable)

## 10. Demo

- [ ] 10.1 Write `examples/demo-campaign/` ("Lanternfall") in the campaign folder format: rules, three to five characters with sheets, a few NPCs, factions and locations, three published chapters; fictional only
- [ ] 10.2 Run the guard with the private term list against `examples/demo-campaign/`; zero findings
- [ ] 10.3 Add the `demo` profile and `storyforge demo`: create a demo user through the GoTrue admin API and run `run-import.ts <user-id> examples/demo-campaign` in a one-shot app-image container; re-running does not duplicate the story
- [ ] 10.4 Verify zero `usage_log` rows after seeding; if any import step calls a model, stop and report rather than changing the importer here
- [ ] 10.5 Verify tier 0 (sign in through Mailpit, read the story with no key) and tier 1 (one turn with a free OpenRouter key on the `openrouter/free` preset); with no route configured, the turn fails visibly and the submission is retryable

## 11. Docs

- [ ] 11.1 Docs page: self-host install, with sections for Windows, macOS and Linux, profiles, bind modes, upgrade (`git pull` then `up`), backup of the two volumes, and the note that the `.bat` path is for one-machine development
- [ ] 11.2 Docs page: public and private material, the export, the guard and the hook setup
- [ ] 11.3 Docs page: demo, including the free-model privacy and rate-limit note and the bridge terms caveat
- [ ] 11.4 Public README for the export: what StoryForge is, quick start, licence line (after gate 1.2)
- [ ] 11.5 `npm run build` in `docs/` stays clean (no broken links)

## 12. Verification

- [ ] 12.1 Fresh install from a clean export on Windows (Docker Desktop) and Linux (Docker Engine): `setup`, `up`, sign in, `demo`, read the story; macOS recorded as verified or not tested
- [ ] 12.2 Run `supabase/tests/rls_coverage.sql` against the compose database through `docker compose exec db psql`; zero gaps
- [ ] 12.3 From `apps/web`: `npm test`, `npm run typecheck`, `npm run build` all pass
- [ ] 12.4 Confirm `storyforge-play.bat` still starts the CLI stack unchanged
- [ ] 12.5 Run the guard on the final export; zero findings
- [ ] 12.6 `openspec validate self-host-distribution` passes
