## ADDED Requirements

### Requirement: Container install from a clean checkout

The project SHALL install and run from a clean checkout on Windows, macOS and Linux with Docker (Docker Desktop or Docker Engine with Compose) as the only required prerequisite for the core install. The core install SHALL include the web app built as a production image, the Supabase services the app uses, a one-shot migration service, a scheduler and a local mail catcher.

#### Scenario: First install with only Docker
- **WHEN** a person with Docker and no host Node runs `storyforge setup` and then `storyforge up` in a fresh clone
- **THEN** every core service starts, the app answers on `http://127.0.0.1:3100`, and the person can request a magic link and sign in

#### Scenario: Optional parts are not required
- **WHEN** the core install runs with no compose profiles enabled and no model keys set
- **THEN** the app starts, pages that need no model load, and no Inngest, Ollama, Studio or Voice Lab service is running

### Requirement: Secrets generated locally and never shipped

Setup SHALL generate every secret the install needs on the person's machine, write them to a git-ignored `instance/.env`, and SHALL NOT overwrite an existing instance file. The repository SHALL contain no secret values and no default passwords.

#### Scenario: Setup writes unique secrets
- **WHEN** setup runs on two machines
- **THEN** each machine gets a different database password, JWT secret, signed anon and service keys, encryption key, worker secret and bridge tokens

#### Scenario: Setup refuses to overwrite
- **WHEN** setup runs and `instance/.env` already exists
- **THEN** setup exits non-zero, leaves the file unchanged and explains how to rotate a single rotatable secret

#### Scenario: Secret values are not echoed
- **WHEN** setup completes
- **THEN** it prints the location of `instance/.env` and a warning not to share it, and prints no secret value except the Studio password once when the Studio profile was chosen

### Requirement: Loopback by default, LAN by opt-in

Every published port SHALL bind the configured bind address, which SHALL default to loopback. The database port SHALL NOT be published. LAN access SHALL require an explicit setup choice.

#### Scenario: Default install is not reachable from the network
- **WHEN** the install runs with default settings
- **THEN** the app, Supabase gateway and mail UI listen only on `127.0.0.1`, and Postgres has no published port

#### Scenario: LAN mode chosen
- **WHEN** the operator chooses LAN mode in setup
- **THEN** the app and Supabase gateway bind the chosen interface, and setup reports that the connection is plain HTTP without TLS

### Requirement: Ordered, idempotent, CLI-compatible migrations

The migration service SHALL apply every unrecorded file in `supabase/migrations/` in filename order, each in its own transaction, record each applied version in `supabase_migrations.schema_migrations` in the same format the Supabase CLI uses, and SHALL NOT edit or delete recorded rows. The app SHALL NOT start until migrations complete successfully.

#### Scenario: Empty database
- **WHEN** `storyforge up` runs against a new database volume
- **THEN** all migration files apply in order and each version is recorded

#### Scenario: Re-run with nothing new
- **WHEN** `storyforge up` runs again with no new migration files
- **THEN** the migration service applies nothing and exits successfully

#### Scenario: A migration fails
- **WHEN** a migration file fails to apply
- **THEN** the migration service exits non-zero naming the file, later files stay unapplied, earlier versions stay recorded, and the app service does not start

### Requirement: Accounts without an instance-admin table

The install SHALL NOT add an instance-administrator table or role. In loopback mode signup SHALL be open. In LAN mode signup SHALL be disabled and the operator SHALL add people with an `add-user` command that uses the GoTrue admin API from inside the compose network.

#### Scenario: Loopback signup
- **WHEN** a person on the host machine requests a magic link for a new email in loopback mode
- **THEN** the account is created and the link arrives in the local mail UI

#### Scenario: LAN signup closed
- **WHEN** someone on the network requests a magic link for an email the operator has not added in LAN mode
- **THEN** no account is created

#### Scenario: Operator adds a user
- **WHEN** the operator runs `storyforge add-user friend@example.com` in LAN mode
- **THEN** the account exists and can sign in by magic link, and the service key is not printed

### Requirement: LAN mode requires real mail and keeps the mail catcher private

LAN mode SHALL require SMTP settings, and the local mail catcher UI SHALL stay bound to loopback in every mode.

#### Scenario: LAN without SMTP
- **WHEN** the operator chooses LAN mode without providing SMTP settings
- **THEN** setup refuses to finish and explains that the mail catcher would expose every sign-in link

#### Scenario: Mail UI in LAN mode
- **WHEN** the install runs in LAN mode
- **THEN** the mail catcher UI is reachable only from the host machine

### Requirement: Background work drains without manual calls

The install SHALL include a scheduler that calls the extraction, memory and deadline worker routes on a fixed interval with the existing worker secret. Publication SHALL NOT depend on the scheduler.

#### Scenario: Extraction drains
- **WHEN** a chapter is published and the scheduler is running
- **THEN** its extraction is claimed and processed within a few scheduler intervals without anyone calling the routes by hand

#### Scenario: Scheduler down
- **WHEN** the scheduler is stopped and a chapter is published
- **THEN** the chapter publishes, the extraction stays queued, and it drains once the scheduler runs again

### Requirement: Subscription bridges reachable and token-protected

The Claude and Antigravity bridges SHALL remain optional host programs that the app container can reach on every supported OS. Each bridge SHALL have a bind-host setting defaulting to loopback, and SHALL refuse to start without a token when bound to a non-loopback address, regardless of any allow-no-token setting.

#### Scenario: Bridge started by the wrapper
- **WHEN** the operator runs `storyforge bridges` with a signed-in `claude` CLI
- **THEN** the bridge starts with the token from `instance/.env` and the app's Claude route works through `host.docker.internal`

#### Scenario: Non-loopback bind without a token
- **WHEN** a bridge is started with a non-loopback bind host and no token
- **THEN** it exits with an error and does not listen

#### Scenario: Bridge not running
- **WHEN** a turn uses the Claude route and the bridge is not running
- **THEN** the preflight shows the bridge as unavailable, the turn fails with a typed error, and its submissions are kept for retry

### Requirement: Existing deployment paths unchanged

The self-host install SHALL NOT change the behavior of the Supabase CLI launcher path, the Vercel build or the Cloudflare build.

#### Scenario: Standard build unchanged
- **WHEN** `npm run build` runs without the standalone switch
- **THEN** the build output is the same kind as before this change and all tests pass

#### Scenario: Developer launcher unchanged
- **WHEN** the owner runs `storyforge-play.bat`
- **THEN** it starts the Supabase CLI stack and the dev server as before
