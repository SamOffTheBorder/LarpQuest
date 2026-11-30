# Handoff: reference images `--images` round 2 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- The review: `handoffs/2026-11-25-done-reference-images-images-folder-review.md`. Read all of it.
- Your earlier done note: `handoffs/2026-11-25-done-reference-images-images-folder.md`.
- `apps/web/scripts/import-reference-images.mjs` (CRLF), `apps/web/scripts/import-reference-images.d.mts` and `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Fixes (all in scope)

1. **Duplicate file names must not pick the wrong image.** Root cause: the file index is keyed by bare file name, and the first match wins when two files share one (`import-reference-images.mjs` about lines 248-263). In the reviewer's probe, two different `portrait.png` files resolved to the same upload.
   - When a reference carries a path, such as `Tobin/portrait.png`, match the longest path suffix first. It must match whole path segments, compared case-insensitively.
   - When a bare name, or the longest suffix, matches more than one file, skip that image. Log a skip that names the reference and says it is ambiguous, with the count of matches. Do not print note text.
   - **Apply this with and without `--images`.** Manager decision: uploading the wrong image is a bug whichever folder is searched, and a skip is easy to recover from. Existing tests stay unmodified unless one asserts first-match behaviour for duplicate names. If one does, say which test, and change only that assertion.
   - When an image is uploaded or planned, log its path relative to the folder it was found in, not just the bare file name. That way two same-named files can be told apart in the dry run.
2. **Wrong test expectation.** `import-reference-images.test.ts:366` expects `path escapes the folder`. Links are not indexed, so the real result is the "not found in the folder" skip. Change the expectation to what the code really does, and confirm the reason with a probe.
3. **Junction test.** Add a test that creates a directory junction inside a temp images folder, pointing outside it, with `fs.symlinkSync(target, linkPath, 'junction')`. A reference through the junction must be skipped and must never be uploaded or planned. Junctions need no admin rights on Windows, so this test should run here. Guard it so that a refusal skips the test with a message, as the symlink tests do.
4. **`--images=x`.** Reject it with a specific message: `--images takes its value as the next argument (use --images <folder>)`. Exit code 2, as today. Add a test.

## Not to change

- Hard links to outside files stay accepted; this is a documented limit.
- The Secret-section checks, their order, and the known owner-decision limits.
- Containment rules 1-3 from round 1, which the review found sound.

## Out of scope

- Never open `HunterXHunterLarp/` or read any Secret section. Use synthetic temp fixtures only.
- No `--apply`, uploads, database, build, git (including stash), network, real model or agy calls. Do not restart any process.

## Acceptance checks

From `apps/web`, in PowerShell, run these and paste the real output:
- `npx vitest run src/lib/engine/import-reference-images.test.ts`. The junction test must run, not skip, unless the OS refuses; if it does, paste the error.
- `npm run typecheck`

Also report the `.mjs` line-ending count, by byte read: CRLF line endings and bare LF line endings.

## Return

Write the done note at `handoffs/2026-11-25-done-reference-images-images-folder-fixes.md`. It covers:
- each fix with file and line;
- the root cause of fix 1;
- which existing tests changed, if any, and why;
- the check output;
- anything skipped.

If blocked, write the blocker there and stop.
