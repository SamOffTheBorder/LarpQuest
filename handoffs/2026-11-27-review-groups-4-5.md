# Review: speaker NPC extraction and speaker tags (tasks 4.1, 5.1, 5.2)

Reviewer: Claude Opus (subagent), not the author (builder was Claude Sonnet). Read-only review.
Done note reviewed: `handoffs/2026-11-27-done-speaker-npc-and-tags-groups-4-5.md` (claims checked, not trusted).

## Verdict

**Approve with fixes.** Findings 1-3 must be fixed before this ships. Role, usage_log, Zod/typed error, entity_history via `createEntity`, the migration and constraint 1 (no genre conditionals) are all fine.

## Check run

`npx vitest run src/lib/engine/speaker-tags.test.ts src/lib/engine/speaker-extraction.test.ts src/lib/engine/extraction-worker.test.ts` from `apps/web`: 3 files, 25 tests passed, exit 0. This matches the done note. Typecheck and build were not run (out of scope).

## Findings (ranked)

### 1. HIGH, fix-now: re-queuing a completed job runs diff extraction again
`apps/web/src/lib/engine/speaker-extraction.ts:254-257` sets the queue row back to `queued`. `claim_extraction_job` then hands it to `runOneExtraction` (`extraction-worker.ts:56-63`), which runs `extractAndApply` again on a chapter whose diffs were already applied. The effects:
- The extractor now sees the state after the chapter. A relative change in the prose ("takes 3 more damage") can come back as a fresh diff whose `from` matches the current value, so it gets applied a second time. The `from` check does not stop this. The result is real entity corruption plus duplicate `entity_history` rows tied to the chapter.
- `chapters.extracted_diffs` is overwritten with the second run's output.
- If the second diff run fails, the catch block (`extraction-worker.ts:83-88`) changes a chapter that was `complete` to `extraction_status = 'failed'` and the queue row to `failed`. The speaker retry is then lost, because `failed` rows are not claimable.
- Each retry costs an extra extractor call. A non-transient speaker failure (findings 7 and 8) causes 2 needless re-runs.

Fix (no schema change): after claiming in `runOneExtraction`, read `chapters.extraction_status`. If it is already `complete`, skip `extractAndApply` and run only the speaker step. `edit_chapter_prose` resets the status to `pending`, so real re-extractions still run. The other option is a separate marker or queue for the speaker step. Add a worker test for the re-queue path either way.

### 2. HIGH, fix-now: stale tags are reused after a prose edit
`edit_chapter_prose` (`supabase/migrations/20260905000003_chapter_lifecycle.sql:433-445`) rewrites `prose` and re-queues extraction, but leaves `speaker_tags` alone. `processChapterSpeakers` (`speaker-extraction.ts:184-202`) then sees non-null stored tags, skips tagging, and reuses tags that point into the old prose. Speakers added by the edit never become NPCs, and Voice Lab (5.3) will attribute lines by out-of-date indexes. Fix with either or both:
- A migration that `create or replace`s `edit_chapter_prose` to also set `speaker_tags = null`.
- Storing a prose hash or line count with the tags (for example `{ prose_sha256, tags }`) and treating a mismatch as absent. This also guards 5.3 readers. It is cheap to do now, before 5.3 reads the column.

### 3. MEDIUM, fix-now: GM-note blanking does not match the canonical detector
`numberProseLines` (`apps/web/src/lib/engine/speaker-tags.ts:72-98`) ends a paragraph at any whitespace-only line. `extractGmNotes` (`apps/web/src/lib/markdown/gm-notes.ts:36-38`) splits only on `/\n{2,}/`. Take `**GM note:** x\n   \nsecret line`: the canonical detector treats all of it as one GM-note paragraph, but `numberProseLines` sends `secret line` to the model. That breaks "GM notes must not enter any model's context". A name in that text can also become a player-readable tag or NPC. Fix: build the numbered text from `maskGmNotes` (`apps/web/src/lib/engine/private-content-check/prepare.ts:40`), which uses the canonical detector and keeps line positions. Then number the non-blank lines and add a parity test against `stripGmNotes`. Also make `sanitizeSpeakerTags` (`speaker-tags.ts:122`) drop tags whose index was not in the prompt (blank or GM lines), not only out-of-range ones.

### 4. MEDIUM, fix-now: no worker-level test that publication is safe from the speaker step
`extraction-worker.test.ts` mocks `runSpeakerStep` as a no-op and checks nothing about it. Nothing tests the ordering (called after both `complete` writes) or what happens if it rejects. The call sits inside the worker's `try` (`extraction-worker.ts:68`), so if a future change made it throw, the catch would mark a complete chapter `failed`. Move the call after the try/catch, or wrap it locally. Then add a test where a rejecting `runSpeakerStep` leaves `extraction_status = 'complete'`.

### 5. LOW, fix-now: the re-queue write is unchecked and the final failure leaves no trace
`speaker-extraction.ts:254-257` ignores the `{ error }` that supabase returns. It does not throw, so the try/catch never sees it. On the final attempt (`attempt_count >= 3`) nothing is recorded: the row stays `complete` with a stale or empty `last_error`. Write `last_error` on the final failure too, without changing the status. The "stops re-queuing" test asserts `claimed`, which never happens in production, where the row is already `complete`.

### 6. LOW, owner-decision: near-duplicate NPCs (builder Q4)
Exact name or alias matching (`speaker-extraction.ts:77-105`) means "Kestrel" against "Kestrel Vane" creates a duplicate. Two cheap ways to reduce it:
- (a) List aliases in the prompt's Known characters (`speaker-extraction.ts:190` passes names only) so the model can use the canonical name.
- (b) Skip creation when a single-token speaker uniquely matches the first token of an existing name.

Going further (fuzzy matching, review queue) needs an owner decision.

### 7. LOW, owner-decision: NPC type is a fixed `'character'` (builder Q3)
The fixed type does not break constraint 1, because nothing branches. But if a pinned universe has no `character` type, or that type has required fields while `data: {}` is sent, `validateAgainstPinnedSchema` fails on every attempt, and with finding 1 each attempt re-runs diff extraction. At minimum, treat `SchemaValidationError` as permanent: record it and don't re-queue. Resolving the type per universe needs an owner decision.

### 8. LOW, owner-decision: speaker NPCs are not tied to their chapter
`create_entity_with_history` takes no chapter id, so the NPC's history row has `chapter_id` null. Chapter prose-edit reversal or deletion will never retire an NPC that came from a speaker removed by the edit. This is acceptable if intended; record the decision.

### 9. INFO, owner-decision: on by default with no cost measurement
`design.md` (Risks) says "measure token cost on one chapter before enabling by default". The step runs for every story with no switch, at about one chapter's worth of input tokens per chapter. The budget guard and usage_log are wired. The owner should confirm on-by-default or ask for a measured sample first.

## Checks that passed

- **Role and usage:** `role: 'extractor'` with model from `stories.model_config` and no hardcoded model (constraint 6). `createUsageRecorder` and `createBudgetGuard` are passed to `callStructured`, and the gateway records usage, including failed billed attempts (constraint 8).
- **Zod:** `speakerTagsResultSchema` is parsed by the gateway with one retry that appends the error. `StructuredOutputError` maps to `SpeakerTagError` (`speaker-extraction.ts:137-141`). The retry itself is covered by the gateway's tests (constraint 7).
- **History:** `createEntity` calls `create_entity_with_history`, so the history row is written (constraint 3). The test mocks `createEntity`, which is acceptable.
- **No genre or universe conditionals** (constraint 1).
- **Migration:** a nullable `jsonb` column with no default only changes metadata, with no table rewrite. `chapters` has no column grants (grep of migrations), so its existing member-gated policies cover the column (constraint 5).
- **Null safety:** `parseStoredSpeakerTags` returns null for null, undefined or malformed values.
- **Publication:** `runSpeakerStep` cannot throw, and its only chapter write is `speaker_tags`. `prose`, `published_at` and `turn_id` are never written. Publication can't be reversed. Findings 1 and 2 are about extraction state, not publication.
- **Spec scenarios:** a new speaker creates an NPC; a name or alias match creates none; an NPC failure re-queues while the chapter stays published; valid tags are stored; invalid tags raise the typed error with publication intact. All are covered at unit level, minus the worker-level gap in finding 4.
- **`database.types.ts`:** the `speaker_tags` lines are right. The file's diff also holds unrelated uncommitted additions (`aliases`, `profile_characters`, `story_plan_edits` and others) from other work. Regenerate after the migrations are applied.

## Builder's five questions

1. **Re-queue re-runs diff extraction:** not acceptable. See finding 1. The skip-if-`complete` guard needs no schema change.
2. **`line_index` convention:** confirmed, with conditions. The TS side is stable: 0-based, `split(/\r?\n/)` of the stored prose, GM lines included. For 5.3:
   - Python must use `re.split(r'\r?\n', prose)`, not `str.splitlines()`, which also splits on `\v`, `\f`, `\x1c`-`\x1e`, `\x85` and ` `.
   - Voice Lab must index the raw `chapters.prose`, not an exported or GM-stripped markdown file.
   - Store a prose hash with the tags (finding 2) so a reader can detect drift.
3. **Type `character`:** an owner decision. Meanwhile, make schema-validation failures non-retrying (finding 7).
4. **Near-duplicates:** do the cheap mitigations now (aliases in the prompt, unique first-token match). Anything more is the owner's call (finding 6).
5. **`owner_id` null:** fine as long as it is treated as permanent. Today it retries 3 times and, through finding 1, re-runs diff extraction each time. Log it and don't re-queue.
