# Done: fixes for review of groups 4 and 5.1-5.2

Handoff: `handoffs/2026-11-27-sonnet-fix-groups-4-5-review.md`. Builder: Claude Sonnet. Not self-reviewed; needs a different-model review.

## Per finding (root cause, fix)

1. **Retry re-ran diff extraction.** Root cause: the speaker retry re-queues the whole job, and `runOneExtraction` always ran `extractAndApply`. Fix (`extraction-worker.ts`): after the claim, read `chapters.extraction_status`. If already `complete`, skip extraction and only mark the queue row `complete`. The catch marks the chapter or job `failed` only if the diff path actually started (`diffPathStarted`). A failed speaker retry cannot flip a complete chapter.
2. **Stale tags after a prose edit.** Root cause: `edit_chapter_prose` leaves `speaker_tags`, and tags were reused blindly. Fix (`speaker-tags.ts`, `speaker-extraction.ts`): tags are stored as `{ prose_sha256, tags }` inside the existing jsonb (no new column, no SQL change). `parseStoredSpeakerTags(value, prose)` returns null on a hash mismatch; legacy bare arrays stay readable. `processChapterSpeakers` clears `speaker_tags` to null when a stored value no longer matches, then regenerates.
3. **GM-note leak.** Root cause: `numberProseLines` used its own paragraph splitting (whitespace-only line ended a paragraph), unlike the canonical detector. Fix: `promptLines` builds from `maskGmNotes` (keeps line positions), skips blank/masked lines. `sanitizeSpeakerTags` now takes the set of sent indexes and drops tags on unsent lines. Parity test against `stripGmNotes` added.
4. **Speaker step inside the worker try.** Fix: `runSpeakerStep` now runs after the try/catch, in its own backstop try/catch. Worker tests added: runs after `complete`; a rejecting step leaves chapter and job `complete`; re-queued complete chapter skips the extractor (no chapter writes, entities unchanged) and runs the speaker step; failing retry never flips a complete chapter.
5. **Unchecked re-queue write, no trace on final failure.** Fix (`runSpeakerStep`): the update's `{error}` is checked and logged via `console.error`. `last_error` is always written; `status: 'queued'` only when not permanent and under `MAX_SPEAKER_ATTEMPTS`. Attempt-limit test now starts from a `complete` row (production state) and asserts it stays `complete` with `last_error` set.
6. **Near-duplicates (cheap part).** Known characters in the prompt now list aliases ("Name (also called: a, b)"); the prompt asks for the main name. A single-token speaker matching the first token of exactly one existing name counts as known; a first name shared by two entities does not. No fuzzy matching.

Also: schema-validation failures (`SchemaValidationError`) and a null story owner are permanent: `last_error` is prefixed `speaker step (permanent)` and the row is not re-queued. Tests cover both.

## Files

- `apps/web/src/lib/engine/speaker-tags.ts`, `speaker-extraction.ts`, `extraction-worker.ts`
- Tests: `speaker-tags.test.ts`, `speaker-extraction.test.ts`, `extraction-worker.test.ts` (same folder)

## Checks (PowerShell, from `apps/web`)

- `npx vitest run src/lib/engine src/lib/markdown src/inngest`: 96 files passed, 1503 passed, 2 skipped (pre-existing).
- `npm run typecheck`: exit 0, no errors.

Along the way, a scripted edit wrote literal newlines inside string literals in `speaker-tags.ts` and its test; found by the failing run and fixed. Two of my new test fixtures were wrong (a GM note must start its own paragraph); corrected the tests, not the code.

## Skipped

- `npm run build`, git, db commands, migrations, network and real model calls: not run, per scope. `edit_chapter_prose` SQL unchanged.
- Findings 7 (NPC type fixed to `character`), 8 (NPCs not tied to a chapter) and 9 (on by default, no cost measurement) left as owner decisions.
- Python for Voice Lab (5.3) must split with `re.split(r'\r?\n', prose)` on raw `chapters.prose`, per the review.
