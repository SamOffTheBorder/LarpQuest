## ADDED Requirements

### Requirement: Public tree built from an allow-list

The public repository content SHALL be produced by an export script that copies only allow-listed paths into a folder outside the working repository. The export script SHALL NOT run git commands, push, change repository settings or delete anything outside its own fresh target folder.

#### Scenario: Export to a new folder
- **WHEN** the export runs with an empty target folder outside the repository
- **THEN** only allow-listed paths are copied and the guard runs on the result

#### Scenario: Unsafe target refused
- **WHEN** the export target is inside the working repository or is not empty
- **THEN** the export exits non-zero without copying

#### Scenario: Unlisted path stays out
- **WHEN** a new top-level folder is added to the working repository and not added to the allow-list
- **THEN** the next export does not contain it

### Requirement: Private material lives outside the public tree

Real campaigns, chapters and story data, generated images and media, real-life photos, secrets, operations notes and unrelated projects SHALL NOT be in the public tree. They SHALL live in database and storage volumes, a private repository or a folder outside the repository. The public tree SHALL ignore `instance/`, `campaigns/`, `GenImages/`, `experiments/` and `.env*` files other than `.env.example`.

#### Scenario: Importing a private campaign
- **WHEN** the operator imports a private campaign
- **THEN** they pass a folder path outside the public tree to the importer, and nothing is copied into the repository

#### Scenario: App-created chapters
- **WHEN** chapters are generated and published in a self-hosted install
- **THEN** they exist only in the database volume and never in the repository

### Requirement: Pre-push guard

A guard script SHALL fail on: denied private paths; image, audio or video files outside `docs/static/` and `examples/`; `.env*` files other than `.env.example`; files over 1 MB; strings shaped like JWTs, OpenRouter keys or Anthropic keys; the operator's home path; and any term from a private term list read from outside the repository. It SHALL run from a versioned pre-push hook and in CI. The private term list SHALL NOT be stored in the repository.

#### Scenario: Photo blocked
- **WHEN** a push includes a `.jpg` outside `docs/static/` and `examples/`
- **THEN** the guard exits non-zero naming the file and the hook stops the push

#### Scenario: Private name blocked
- **WHEN** a pushed file contains a term from the private term list
- **THEN** the guard exits non-zero naming the file and line without printing the term list

#### Scenario: CI without the term list
- **WHEN** the guard runs in CI and no private term list secret is configured
- **THEN** it runs every other rule and reports that the name rule was skipped

### Requirement: No private defaults or real names in public code

Public code, tests, fixtures and docs SHALL NOT default to a private campaign folder and SHALL NOT contain real player names.

#### Scenario: Importer with no folder argument
- **WHEN** `run-import.ts` is run without a campaign folder argument
- **THEN** it exits with a usage message instead of reading a private folder

#### Scenario: Test fixtures
- **WHEN** the guard runs with the private term list over the allow-listed source and test files
- **THEN** it reports zero name findings

### Requirement: History remediation is owner-executed only

No agent or script in this change SHALL rewrite git history, force-push, push, change repository visibility, create or delete repositories or organizations. The options for already-public history SHALL be documented with what each needs from the owner.

#### Scenario: Agent finishes export work
- **WHEN** the export and guard tasks are complete
- **THEN** the public tree exists only as a local folder and the first commit and push are left to the owner

#### Scenario: Owner reviews history options
- **WHEN** the owner reads the history section of the design
- **THEN** each option lists the actions it needs from the owner and the exposure that remains
