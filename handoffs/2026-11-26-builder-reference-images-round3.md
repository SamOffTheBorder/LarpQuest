# Handoff: reference images importer, round 3 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-26-done-reference-images-followups-review.md`. Read all of it.
- Prior brief and done note: `handoffs/2026-11-26-builder-reference-images-followups.md`, `handoffs/2026-11-26-done-reference-images-followups.md`.

## Fixes (Manager decisions)

1. **Fix-now: encoded Secret.** In `cutLine` (`apps/web/scripts/import-reference-images.mjs`), test each whole line with `mentionsSecret` after lenient percent-decoding, before any split on `#`, `?` or image filtering: decode up to 3 passes; a sequence that fails to decode stays as-is and decoding continues on the rest. The cut is the earlier of the raw-line match and the decoded-line match; the existing move-up and front-matter rules apply unchanged. Tests: fragment (`%23`, `#%73ecret`), query (`%3F`), remote and non-image targets, a target that fails to decode, double encoding (`%2573ecret`), a decoded match moving up through a paragraph, and one on a heading line. If this replaces the per-line `parseImageRefs` pass, say so and report timing for a 5,000-line note.
2. **"(matched by name)"** prints only when the match used the bare file name alone (one path segment) and the reference had more than one segment. A vault-absolute reference matched by a multi-segment suffix is not flagged. Update the tests.
3. **Log escaping.** `escapeControl` also escapes U+0085, U+2028, U+2029, C1 controls (U+0080-U+009F) and bidi controls (U+202A-U+202E, U+2066-U+2069, U+200E, U+200F) as `\u` escapes. Stored paths stay unchanged. Add a test with control characters in a `rel` label.

Resolution, ordering, the ambiguity rule, containment rules and the realpath gate stay unchanged.

## Out of scope

- Only `import-reference-images.mjs`, `import-reference-images.d.mts` and `apps/web/src/lib/engine/import-reference-images.test.ts`.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. Never run the importer on a real folder or with `--apply`. Synthetic fixtures, invented names.
- No build, database, SQL, git (including read-only), network, real model or agy calls. No restarts. Never read `.env` files.

## Acceptance

From `apps/web` in PowerShell, paste real output:
- `npx vitest run src/lib/engine/import-reference-images.test.ts`
- `npm run typecheck`

Line endings: `.mjs` CRLF with 0 bare LF, the other two LF. Report byte counts.

## Return

Done note: `handoffs/2026-11-26-done-reference-images-round3.md` — each fix with file and line, check output, timing, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
