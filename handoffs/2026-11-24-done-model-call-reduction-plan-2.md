# Done: model-call-reduction plan revision 2

Date: 2026-11-24. Author: Claude (Opus), Manager planning lane. Input: `handoffs/2026-11-24-done-model-call-reduction-spec-review.md`.

Planning only. No code, nothing in `supabase/migrations/`, no database, docker or git-write commands, no model calls, nothing deleted. Every file changed is under `openspec/changes/model-call-reduction/`, plus this note.

## Validation

```
> openspec validate model-call-reduction --strict
Change 'model-call-reduction' is valid
exit=0
```

## What changed, per required change

1. **Slice 2 FTS.**
   - `drafts/arc_summaries_search_vector.sql` now excludes hidden, archived and rolled-back chapters (plus any chapter sharing a turn number with a non-live one, matching the app's turn-number exclusion) and drops any arc whose range contains a non-live chapter, all in SQL. Granted to `service_role` only; the caller must pass an authorized story id.
   - The `fts` path makes no `embedText` call: `embedText` moves inside the `vector` and `hybrid` dispatch entries, and the `shouldSkipRetrieval` check moves behind mode resolution (design D3, spec lexical-retrieval, task 2.2).
   - `match_summaries_live_only.sql` is kept as its own held task 2.7 behind new owner decision 7; its header, design D3 and the spec state that it changes vector top-K for existing stories. `OVERFETCH` and the app-side filter stay.
2. **0.2 split.** `withNewStoryPassDefaults` sets only `gatekeeper: 'batch'`. The `retrieval: 'fts'` new-story default moves to task 2.8 (needs 2.2, 2.4 and owner decision 8).
3. **Embedder routing.** `claude-code/` is rejected alongside `ollama/` and `agy/`. New owner decision 5 (existing stories with an unusable embedder: A silent FTS, B FTS plus Settings notice (recommended), C unchanged) and owner decision 6 (backfill on a mode switch, recommendation no). Routing is split into 2.3a (pure, unwired) and 2.3b (wiring, after decision 5). The settings action rejects an unusable embedder only when the embedder value changes.
4. **Slice 1.** Findings are routed by owning rule visibility: member findings to the member call; `gm` findings to the private call only, never to the member call, a public explanation or the narrator. The overflow rule is a requirement with a scenario: up to 8 lines; above 8, the first 7 plus `and N more`; the owning validator call gets every finding.
5. **Slice 3.** Terms live in the GM-only `story_moderation_terms` table (`drafts/story_moderation_terms.sql`): RLS in the creating migration, select via `can_read_private_story`, no `authenticated` writes, service-role writes from an owner/GM action. The same draft replaces `begin_turn_moderation` (same signature and owner, so `guard_moderation_completion` still trusts it) to put `moderation_terms` in the frozen claim; the pre-filter reads only the claim. `drafts/stories_moderation_terms.sql` is marked SUPERSEDED (not deleted). Fail-open stays narrow, justified (spec plus design D4).
6. **Slice 4.** Marked DEFERRED in proposal, design D5, the spec (a requirement with a "builder stops" scenario), tasks and the draft header. Blockers listed: owner decision 2, plpgsql output shadowing, coupled `attempt_count`, non-atomic release (needs `release_bookkeeper_job`), lock order with legacy claims, partial-failure re-entry, and the legacy-path regression test (review S4-4).
7. **Drafts.** Ready drafts use placeholder names `2026112400XXXX_<name>.sql` above `20261124000005` and are idempotent (`if not exists`, `create or replace`). Stale `20261123000031` references remain only inside the DEFERRED bookkeeper draft, flagged as stale in its header.
8. **Owner decisions.** Hidden-chapter exclusion and beat-check isolation are now decided requirements (design "Decided requirements", proposal). Decisions renumbered 1-8; the two from point 3 are decisions 5 and 6.
9. **Buildable now** section added to `tasks.md`.

## Buildable now, compared with the review

Mine: 0.1, 0.2 (gatekeeper only), 0.3, 1.1, 1.2, 1.4 (own fixture), 2.5a, 2.6, 3.1, 3.3, 5.1, 5.2 (after 0.1). Optional: 2.3a.

Review: 0.1, gatekeeper-only 0.2, 0.3, 1.1, 1.2, 1.4, 3.1, 3.3, 2.5 unwired, 2.6, 4.1, 5.1, 5.2.

Difference: 4.1 removed; 2.3a added as optional.

## Disagreements with the review, with reasons

- **4.1 is not buildable.** Slice 4 is deferred, and adding the `chapter_bookkeeper` role makes `model-settings.tsx` render a picker for it that does nothing.
- **Slice 4 deferred rather than repaired.** Seven blockers, one of them an owner decision. Fixing the claim SQL now would be design work on a slice that may not ship.
- **Fail-open kept narrow, not widened.** Widening to network or budget errors would let unmoderated text generate during an outage. The retryable path loses nothing because submissions persist (rule 4).
- **Migration baseline.** The review cited `20261124000001`; the latest local migration is `20261124000005`.
- **Fixtures.** The validator known answers have no status cases, so 1.4 uses a hand-built snapshot fixture. The moderator fixture has only 2 positives, so 3.3 is a smoke test, not a safety proof. 2.5b needs a 50+ chapter fixture.

## New findings the review did not raise

- `chapters.search_vector` covers prose, which can include GM notes. FTS uses a new summary-only `chapters.summary_search_vector`; this is a decided requirement.
- I read `begin_turn_moderation` directly (`20261123000010_moderation_completion.sql:78-104`). It captures only `content_rating` and `model_config`, and the guard trusts it by regprocedure. That is why the replacement has to keep the same signature and owner.

## Skipped or not done

- No SQL was executed, so none of the drafts have been run against a database. Each migration task does that on the local stack.
- Specs were not cross-checked by a second model in this round. The next step is a different-model re-review.

## Open questions for the owner

Owner decisions 1-8 in `openspec/changes/model-call-reduction/design.md`, "Open owner decisions". The ones that block buildable work soonest are 5 (unusable embedder behaviour) and 7 (live-only vector RPCs).
