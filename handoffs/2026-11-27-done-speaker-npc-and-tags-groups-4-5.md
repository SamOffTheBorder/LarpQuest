# Done: speaker NPC extraction and speaker tags (tasks 4.1, 5.1, 5.2)

Handoff: `handoffs/2026-11-27-sonnet-speaker-npc-and-tags-groups-4-5.md`. Builder: Claude Sonnet. Not self-reviewed; needs a different-model review.

## What was done

- **5.1 storage:** new nullable `speaker_tags jsonb` column on `chapters`. Migration file only, not applied.
- **5.2 tags:** Zod schema for `{ line_index, speaker }[]` (wrapped as `{ tags: [...] }` for the model root), a prompt, one structured call with role `extractor`. The gateway's `callStructured` does the one retry with the error appended; a second failure becomes the typed `SpeakerTagError`. Out-of-range and duplicate indexes are dropped. Tags are stored on the chapter. Old chapters keep null; `parseStoredSpeakerTags` is null-safe and treats malformed values as absent.
- **4.1 NPCs:** a post-publish speaker step finds speakers with no entity name or alias match (case-insensitive, whitespace-normalised, placeholder words like "Narrator"/"Unknown" ignored) and creates each through `createEntity` (type `character`, `controlledBy` null, creator = `stories.owner_id`). `createEntity` calls `create_entity_with_history`, so the history row is written.
- **Wiring:** `runOneExtraction` calls `runSpeakerStep(job)` after the queue row and chapter are already marked `complete`. The step never throws. On failure it sets the queue row back to `queued` with `last_error` ("speaker step: ...") while `attempt_count` is under 3 (`MAX_SPEAKER_ATTEMPTS`), so the existing queue and sweep retry it. The chapter is never touched except `speaker_tags`. No genre/media conditionals.
- Tags are stored before NPC creation, and a retry reuses stored tags (no second model call), finds already-created NPCs by name and skips them.

## RLS

No new policy needed. `chapters` already has RLS gated through story membership (`chapters_select`, `chapters_update`) and there are no column-level grants, so the new column inherits that protection. Writes come from the service role. Stated in the migration header too.

## Files

- New: `supabase/migrations/20261127000001_chapter_speaker_tags.sql`
- New: `apps/web/src/lib/engine/speaker-tags.ts` (schema, prompt, numbering, sanitising, typed error)
- New: `apps/web/src/lib/engine/speaker-extraction.ts` (tag call, matching, NPC creation, retry wrapper)
- New tests: `speaker-tags.test.ts`, `speaker-extraction.test.ts` (same folder)
- Edited: `apps/web/src/lib/engine/extraction-worker.ts` (call `runSpeakerStep`), `extraction-worker.test.ts` (mock the new module)
- Edited: `apps/web/src/lib/markdown/gm-notes.ts` (`GM_NOTE_LEAD_IN` now exported, so GM-note paragraphs are blanked from the tagging prompt)
- Edited: `apps/web/src/lib/supabase/database.types.ts` (hand-added `speaker_tags` to chapters Row/Insert/Update, since the migration is not applied and types were not regenerated; regenerate after apply)
- Edited: `openspec/changes/voice-lab-speaker-reliability/tasks.md` (4.1, 5.1, 5.2 ticked)

## Checks (PowerShell, from `apps/web`)

- `npx vitest run src/lib/engine src/lib/markdown src/inngest`: 96 files passed, 1489 passed, 2 skipped (pre-existing skips).
- `npx vitest run speaker-tags.test.ts speaker-extraction.test.ts extraction-worker.test.ts` (after the final edit): 3 files, 25 tests passed.
- `npm run typecheck`: exit 0, no errors (one `owner_id` null error found and fixed along the way).
- `npm run build`: not run, per scope.

Spec scenarios covered: new speaker creates NPC; name and alias matches create none; NPC failure keeps chapter published and queues retry; valid tags stored; invalid tags raise `SpeakerTagError` with null tags and publication intact.

## Skipped or limits

- Migration not applied, no db commands, so nothing was run against a real database; the RPC and queue behaviour are tested through mocks.
- "Retry once with error appended" is the existing gateway behaviour; my test mocks `callStructured` throwing `StructuredOutputError` and asserts it becomes `SpeakerTagError`. The retry itself is covered by the gateway's own tests, not duplicated here.
- Prompt growth: one extra call per chapter (not added to an existing prompt). Its input is roughly the chapter text again plus about 40 lines of instructions and the entity name list, so about chapter tokens + 250. Output is small (one short object per dialogue line, roughly 12 tokens each).

## Questions for the owner

1. A speaker-step failure re-queues the whole job, so diff extraction runs again on retry (stale `from` values get rejected, and it costs an extractor call). Acceptable, or should the queue get a separate step marker? That would need a schema change.
2. `line_index` is a 0-based index into `prose.split(/\r?\n/)` of the stored prose, GM notes included (blanked only in the prompt). Task 5.3 (Voice Lab) must use the same split. Confirm.
3. NPCs are created as type `character`. A story pinned to a universe schema without a `character` type will fail validation, and the failure just retries up to 3 times. Needs a per-universe default type decision if that matters.
4. Only exact name or alias matches are made. First-name or nickname matching ("Kestrel" vs "Kestrel Vane") is not done, so a tagger that varies spellings could create near-duplicate NPCs.
5. `stories.owner_id` is used as the creator for `createEntity` (it needs a user and checks membership). If a story can have a null owner the step throws and retries; none handled beyond that.
