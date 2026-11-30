# Builder handoff: universe-only import from an Obsidian vault (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-universe-from-vault.md

## Goal

Owner wants a new StoryForge universe built from their Hunter x Hunter Obsidian world notes, without the player characters or played chapters, so they can start a new story pinned to it from the existing universe picker on `/stories/new`. Today the only folder import (`scripts/run-import.ts` → `campaign-importer.ts`) always creates a story; universes otherwise come only from the research-draft flow (pasted text). Add a universe-only mode.

## Read first

- `CLAUDE.md` (rules 1, 6, 7, 8; no genre conditionals)
- `apps/web/scripts/run-import.ts`, `dry-run-import.ts`
- `apps/web/src/lib/import/campaign-importer.ts` (esp. ~254-268 createUniverse + pin), `campaign-import-config.ts`, `private-content.ts`, `campaign-audience.ts`, `campaign-preflight.ts`
- `apps/web/src/lib/engine/universes.ts` (`createUniverse`, `universeVersionInputSchema`, `listPinnableUniverses`)
- `apps/web/scripts/import-reference-images.mjs`: its "secret" detection (`mentionsSecret`, letters-only test, look-alike map) is reviewed and hardened; reuse it rather than writing a new one (extract to a shared module if needed, keep that script's tests green).

## Vault layout (folder names only; do not open the vault)

`00 Start Here`, `01 How We Play`, `02 Session Zero`, `03 World/{Eras,Groups,Guide,Map,Nen,People,Places}`, `04 Characters` (player characters), `05 Chapters/Story` (played chapters), `06 Images`, `07 Notebooks`, `Attachments`, `Templates`, `.obsidian`.

## Scope

1. New script mode, e.g. `run-import.ts --universe-only <owner-id> <vault-folder> --name "<name>" [--schema-from-universe <id>] [--dry-run]` (or a separate script; your choice, explain it). It creates a universe + version via `createUniverse` and no story, no entities, no chapters.
2. Default excludes for this mode: `04 Characters/**`, `05 Chapters/**`, `06 Images/**`, `07 Notebooks/**`, `Attachments/**`, `Templates/**`, `.obsidian/**`, non-`.md` files. Overridable by flag.
3. Public vs private: in each note, everything from the first "secret" line onward (same rule as the reference-image script) and any note whose front matter marks it GM/private goes to `privateCanonBible`, never to `canonBible`. An unclosed front matter fence makes the whole note private. Rules notes (`01 How We Play`) may feed validation rules only if the existing importer already has a generic path for that; otherwise canon only.
4. `--schema-from-universe <id>` copies entity schema, progression model/config, resolution model/config and context policy from that universe's latest version (owner will pass the existing "Hunter x Hunter LARP" universe so new stories get the same sheet fields). Without it, use the importer's existing defaults.
5. `--dry-run` prints only: file paths included, file paths excluded, per-file counts of public vs private characters, total sizes. It must never print note text (public or private).
6. Tests colocated with made-up fixture folders under the test's temp dir (never the real vault): excludes honoured; secret cut routes to private; front matter private; unclosed fence → private; dry-run output contains no note text; no story/entity writes in universe-only mode (mock Supabase).

Not in scope: running it for real (Manager runs it with owner approval: `compressCanonBible` makes model calls), UI changes, seeding entities into new stories, migrations.

## Rules

No build, database, supabase, git (including stash) commands, no real model or agy calls, no restarting the owner's processes, no `.env*` reads, never open `HunterXHunterLarp/` or any campaign folder. No new npm dependencies. Another Builder may be editing `turns.ts`/inngest files; do not touch them. Run `npm run typecheck` and `npm test` from `apps/web` in PowerShell (Bash vitest has an env issue); paste real tails.

## Acceptance

Scope 1-6 done; typecheck and full suite pass; done note lists files changed, exact command line for the Manager's dry run and real run, real check output, anything skipped.

## If blocked

Write the question in the done note; do not guess on design.
