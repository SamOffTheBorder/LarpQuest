# Re-review: fixes for groups 4 and 5.1-5.2

Reviewer: Claude Opus (subagent). I did not write this code; the builder was Claude Sonnet. This was a read-only review.
Inputs: `handoffs/2026-11-27-review-groups-4-5.md`, `handoffs/2026-11-27-sonnet-fix-groups-4-5-review.md`, `handoffs/2026-11-27-done-fix-groups-4-5.md`, `openspec/changes/voice-lab-speaker-reliability/`, root `CLAUDE.md` constraints 1-8, and the code and tests listed in the brief.

## Verdict

**Approve, with two small fix-now follow-ups (R1, R2).** All seven original findings are resolved. No regressions against constraints 2, 3, 7 or 8. R1 is a concurrency gap next to finding 1's fix. R2 is a stale comment in the migration that 5.3 readers would trust.

## Checks run (PowerShell, from `apps/web`)

- `npx vitest run src/lib/engine src/inngest src/lib/markdown`: 96 files passed, 1503 tests passed, 2 skipped. Exit 0. This matches the done note.
- `npm run typecheck`: `tsc --noEmit`, exit 0.
- Scan for file corruption in the six files (`speaker-tags`, `speaker-extraction`, `extraction-worker` and their tests):
  - Every file is consistently CRLF, with CR count equal to line count.
  - No tabs.
  - No non-ASCII characters in the speaker files. The 4 + 1 non-ASCII characters in `extraction-worker(.test).ts` are em dashes in comments.
  - No broken string literals remain. Typecheck and the tests would catch a split literal.

## Per-finding verification

1. **Retry does not re-run diffs: resolved.** `extraction-worker.ts:66-92` reads `extraction_status`. If it is `complete`, the worker skips `extractAndApply` and only marks the queue row `complete`. The catch at `:107` writes `extraction_status = 'failed'` only when `diffPathStarted` is set. `edit_chapter_prose` resets the status to `pending` (`20260905000003_chapter_lifecycle.sql:435`), so real re-extractions still run. Test `extraction-worker.test.ts:318-336` would fail without the guard: the prompt is captured, the chapter writes, and the entity changes.
2. **Prose-hash tags: resolved.**
   - Tags are stored as `{prose_sha256, tags}` (`speaker-tags.ts:157-167`). The hash is SHA-256 hex over the UTF-8 of the raw stored `prose`, which is the same string `split(/\r?\n/)` indexes. Python's `hashlib.sha256(prose.encode('utf-8')).hexdigest()` on raw `chapters.prose` matches.
   - A mismatch reads as null (`:198`).
   - Bare legacy arrays still parse (`:186`).
   - `processChapterSpeakers` clears tags that don't match before it regenerates them (`speaker-extraction.ts:216-228`).
   - Tests `speaker-tags.test.ts:93-103` and `speaker-extraction.test.ts:234-247` cover this.
3. **GM-note masking: resolved.**
   - `promptLines` builds from `maskGmNotes` (`speaker-tags.ts:81-93`), which replaces only non-CR/LF characters, so the line count stays the same.
   - A line is sent only if its masked form is non-blank. A note paragraph always covers whole lines, because paragraphs split on newlines, so no partial note line can be sent.
   - `sanitizeSpeakerTags` drops any index that was not sent (`:137-154`).
   - The only other model input is entity names and aliases, so GM text cannot reach the prompt or tags except through R4's edge case.
   - If `maskGmNotes` cannot place a note, it throws (fails closed) before `callStructured`, so no tokens are billed.
   - The whitespace-line case from the first review is tested (`speaker-tags.test.ts:58-65`).
4. **Speaker call outside the try: resolved.** `extraction-worker.ts:121-125` runs after the try/catch, inside a backstop catch. The worker tests still mock `runSpeakerStep`, but the mock now records call order and chapter status and can reject. Tests `:295-348` would fail if the call moved back inside the try.
5. **Re-queue write: resolved.** `speaker-extraction.ts:318-325` checks `{error}` and logs it. `last_error` is always written. The status goes to `queued` only when the failure is not permanent and `attempt_count < 3`. `claim_extraction_job` increments `attempt_count`, so the step gets exactly 3 attempts. The test starts from a `complete` row, which is the production state (`speaker-extraction.test.ts:330-341`). The error-logging branch itself is untested, because the mock never returns an error. That is minor.
6. **Aliases and unique first name: resolved, no fuzzy matching.** `formatKnownCharacter` lists aliases (`speaker-tags.ts:103-109`). A speaker counts as known when it is a single token that matches the first token of exactly one entity's name (`speaker-extraction.ts:102-123`). Both the positive and the shared-first-name cases are tested.
7. **Permanent errors are not retried: resolved.** A null owner throws `SpeakerStepPermanentError` (`:253-257`). Schema-only NPC failures throw it at `:279`. A mix with a transient failure still retries, which is correct. `runSpeakerStep` does not re-queue on a permanent error. Both cases are tested.

**Constraints:**
- (2) Publication fields are never written. The only chapter writes are `speaker_tags`, plus `extraction_status` on the diff path only.
- (3) `createEntity` and history are unchanged.
- (7) Model output is parsed by Zod in the gateway. Stored tags are also parsed with Zod on read.
- (8) The gateway's usage recorder is unchanged.
- (1) No genre or universe branching.

## New findings (ranked)

### R1. MEDIUM, fix-now: the speaker re-queue can un-claim a concurrent prose-edit job
- **Where:** `speaker-extraction.ts:318-321`.
- **Root cause:** the re-queue `update` filters only on `id`.
- **How it goes wrong:**
  1. Worker A finishes diffs for prose P1 and starts the speaker model call, which can take tens of seconds.
  2. Meanwhile `edit_chapter_prose` re-queues the row (`queued`, `attempt_count = 0`, chapter `pending`), and worker B claims it and starts diff extraction on P2.
  3. A's speaker step fails and writes `status = 'queued'` over B's `claimed`.
  4. Worker C claims the row, sees `pending`, and runs diff extraction on P2 concurrently with B. Relative diffs then apply twice.

  This is the same corruption finding 1 was about, reached through a race.
- **Fix:** add `.eq('status', 'complete')` to the re-queue and last_error update. Matching `attempt_count` too is optional. B's own run will do the speaker step for P2 anyway.
- **Test:** a row in `claimed` state stays `claimed` after a failing `runSpeakerStep`.

### R2. LOW, fix-now: the migration's column comment describes the old shape
- **Where:** `supabase/migrations/20261127000001_chapter_speaker_tags.sql:3` and `:15-16`.
- **Root cause:** the storage shape changed in the fix, but the comment was not updated. It still says "Array of {line_index, speaker}", but the value is now `{prose_sha256, tags}` (legacy arrays are still accepted).
- **Why it matters:** the 5.3 Voice Lab reader will be written against this comment.
- **Fix:** update the header and the `comment on column` text, assuming the migration is not yet applied anywhere. The design.md line 16 also says only "list of {line_index, speaker}", so add the hash there too.

### R3. LOW, owner-decision: legacy unhashed tags are reused forever
- **Where:** `speaker-tags.ts:186-189`, used by `speaker-extraction.ts:214`.
- **Root cause:** a bare array has no hash, so a chapter whose tags were stored before the fix keeps them across later prose edits. The brief asked for this backward compatibility.
- **Why it might not matter:** the column was added on 2026-11-27, so legacy rows exist only in dev databases that ran the pre-fix code.
- **Options:**
  - (a) Keep legacy arrays readable, but have the worker treat them as stale and regenerate once.
  - (b) Drop legacy support, if no deployed data has it.

### R4. LOW, fix-now (shared helper): `maskGmNotes` can mask the wrong occurrence
- **Where:** `private-content-check/prepare.ts:45`.
- **Root cause:** it finds each note with `indexOf(note.text, cursor)`. If a note's exact text also appears inside an earlier non-note paragraph (for example `She read: **GM note:** twist` followed by a real `**GM note:** twist` paragraph), the earlier substring is masked and the real note is sent to the model. This is contrived, but it is now on the GM-note-privacy path for the speaker prompt.
- **Fix:** match only at paragraph starts (after `^` or `\n\s*\n`, allowing leading whitespace). Alternatively, in `promptLines`, assert that no kept line matches `GM_NOTE_LEAD_IN` after trim and throw `GmNoteMaskError` if one does.
- **Scope:** this was pre-existing in the helper and affects private-content-check too.

### R5. LOW, fix-now: a stale tag write can overwrite fresh ones
- **Where:** `speaker-extraction.ts:237-240`.
- **Root cause:** the tag write is unconditional. In the race from R1, if B stores tags for P2 and then A stores tags for P1, readers correctly see a hash mismatch and get no tags. But nothing re-queues the chapter, so P2 stays untagged until another edit.
- **Fix:** write only if the prose is unchanged. Either re-read the prose and compare hashes just before the write, or filter the update on `prose` (or a version column).
- **Scope:** this does not corrupt data. It only loses tags.

### R6. INFO: smaller items
- `extraction-worker.ts:72-74`: if the status read fails on a speaker-retry job, the queue row is marked `failed` while the chapter stays `complete`, and the speaker retry is lost. The chapter is not flipped. Acceptable. Optionally record the failure without setting `failed` when the failure came before `diffPathStarted`.
- `GmNoteMaskError` is classed as transient, so it costs 2 needless retries. It is deterministic for the same prose and bills no tokens, so it could be made permanent.
- Not tested: the queue-write error branch (`speaker-extraction.ts:323`), and CRLF prose through `promptLines` and the hash. The code handles both, but a CRLF fixture would pin the index and hash contract that 5.3 relies on.
- For the 5.3 handoff, Python must:
  - accept both stored shapes;
  - compute `sha256(prose.encode('utf-8')).hexdigest()` on raw `chapters.prose` and ignore tags on a mismatch;
  - split with `re.split(r'\r?\n', prose)`.

## Would tests fail without each fix?

| Fix | Result | Test that catches it |
|---|---|---|
| 1 | Yes | `extraction-worker.test.ts:318` |
| 2 | Yes | `speaker-tags.test.ts:97`, `speaker-extraction.test.ts:234` |
| 3 | Yes | `speaker-tags.test.ts:58` |
| 4 | Yes | `extraction-worker.test.ts:305` and `:338` |
| 5 | Final-attempt `last_error`: yes | `speaker-extraction.test.ts:330` |
| 5 | Error-check logging | No test |
| 6 | Yes | `speaker-extraction.test.ts:249`, `:263`, `:274` |
| 7 | Yes | `speaker-extraction.test.ts:343`, `:354` |
