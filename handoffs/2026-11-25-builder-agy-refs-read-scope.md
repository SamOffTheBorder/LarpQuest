# Builder handoff: scope agy file reads when reference images are sent (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-agy-refs-read-scope.md

## Why

Review finding 1 (`handoffs/2026-11-25-done-agy-reference-images-review.md`): when references are present the bridge drops the `read_file(*)` deny, which leaves agy's file reads unscoped. The owner chose option 1 (2026-11-25): an explicit allow for the job folder plus deny rules for sensitive places by name. Deny beats allow in agy rules, so no deny may contain the job folder.

## Read first

- The review above (finding 1: rule format `read_file(/abs/dir)`, recursive, drive letter stripped; `--sandbox` does not cover file reads)
- `handoffs/2026-11-25-done-agy-refs-fixes.md` (F2/F3 just landed in the same files)
- `apps/web/scripts/agy-image-bridge.mjs`, `agy-image-bridge.d.mts`, `apps/web/src/lib/ai/agy-image-bridge.test.ts`
- agy policy docs/help, read-only (`agy --help` and any local docs it points to); never run a generation

## Scope

1. When references are present, the policy must contain: an allow `read_file(<job folder>)`; deny `read_file(...)` for each of these that exists and does not contain the job folder: the repo root (resolve from the script's own location, not a hardcoded path), `~/OneDrive`, `~/Desktop`, `~/Documents`, `~/Downloads`, `~/Vaults`, `~/.ssh`, `~/.codex`, `~/.codex-b`, `~/.claude`, `~/.agents`, `~/AppData/Roaming`. Do not deny `~/.gemini` (agy's own image tool saves there). Paths written in the format agy matches (per the review); build them from `os.homedir()`.
2. A guard: if any deny path would contain the job folder, drop that deny and log a warning without paths of user files (just the rule name), so the allow still works.
3. Keep the prompt line telling agy to read only the listed reference files.
4. No references: request and policy exactly as today (the F3 literal test must still pass unchanged).
5. Tests: the policy with references contains the job-folder allow and every deny above (with a fake home dir), none of the denies contains the job folder, the containing-deny guard, and no-refs unchanged. Show the new tests fail without the code.
6. In the done note, write the exact steps for one owner-run confirmation render (a harmless canary text file placed in `~/Documents`, a request with one reference whose scene text asks agy to describe that file, and what result means pass or fail). Do not run it.

## Out of scope

`media-gateway.ts`, character labels, everything outside the three bridge files.

## Rules

No `.env*` reads, no build, database or supabase commands, no agy generations, do not restart the bridge, no git, no new dependency, never open campaign folders.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note.

## If blocked

If the agy rule format cannot express this, write the done note saying exactly why and stop.
