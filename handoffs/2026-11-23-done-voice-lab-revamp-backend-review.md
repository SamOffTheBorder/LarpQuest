# Done: voice-lab-revamp backend review (tasks 1.1, 1.2, 1.3, 2.1, 2.2)

Reviewer: Claude Opus. The author was Claude Sonnet, so this is a different-model review.
Date: 2026-11-23. The review was read-only: no database or supabase commands, no build, no process control, no `.env*` reads, and no git writes.

**Verdict: REQUEST CHANGES.** Two problems block approval. First, the live-site behaviour (finding 1) must be decided and fixed before the migration is applied. Second, four tests fail in `settings-actions.test.ts` (finding 2). Everything else is sound.

---

## LIVE-SITE ANSWER (read first)

**Does the snapshot route change break the live Voice Lab tab? Yes. It breaks with the migration unapplied, and it breaks differently once the migration is applied.**

- **Today, with the migration unapplied.** The cause is in `apps/web/src/app/api/stories/[storyId]/voice-lab/snapshot/route.ts:15-23`:
  1. The route now calls `voiceCastRepo.listCastEntityIds(storyId)`.
  2. The `voice_cast` table does not exist yet, so `cast-repo.ts:30` throws `Failed to list voice cast: ...`.
  3. The route's catch-all turns that into a **404 `{error:'not found'}`**.
  4. In the browser, `syncVoiceLabStory` (`apps/web/src/lib/voice-lab-render.ts:52-59`) shows **"Unable to read the authorized story roster.: not found"**.
  5. `startVoiceLabRender` (`voice-lab-render.ts:87`) runs that sync before every render, so **chapter voice rendering fails too**, not just the roster.
- **After the migration is applied.** The query succeeds but the cast is empty. `buildSnapshotCharacters` (`apps/web/src/lib/voice-lab/cast.ts:41-54`) then returns `[]`, so the snapshot has an empty roster:
  - **All 36 Hunter x Hunter characters disappear from Voice Lab.** This lasts until task 1.4 (the cast UI) ships and someone re-adds them.
  - The sidecar also takes an empty roster. Its sync endpoint (`experiments/voice-lab/tts-service/main.py:294-308`) accepts an empty list. `db.sync_storyforge_roster` (`db.py:394-399`) then marks **every** `storyforge_character_link` for the story `active=0`.
  - Nothing is deleted (the comment says "inactive, never deleted"), so voices and links come back once those entities are synced again. Until then, the roster in the sidecar is empty and so is the render mapping.
- **So applying the migration on its own does not fix the site.** It swaps the 404 for an empty roster.
- **Smallest interim fix (recommended):** in the snapshot route, fall back to all active characters (the behaviour before this change) when the cast is empty or the cast query throws. It is about 5 lines in `route.ts` plus a `cast.ts` helper.
  - Alternative: a one-off backfill that inserts every active character into `voice_cast` for existing stories.
  - This is an **owner decision**, because design D1 says the snapshot "filters to the cast" and does not mention a fallback. The code change is fix-now once the owner picks.
- **Manager action:** do not apply `20261123000030_voice_cast.sql` until the fallback (or backfill) lands. When it is applied, use `supabase migration up`, never `db reset`.

---

## Ranked findings

| # | Severity | File:line | Finding | Disposition |
|---|---|---|---|---|
| 1 | **High** | `snapshot/route.ts:15-23`, `lib/voice-lab/cast.ts:41-54`, `lib/voice-lab-render.ts:52-59,87` | Live-site break, described above: a 404 with the migration unapplied, an empty roster after it, and the sidecar links deactivated by the empty sync. | **Owner decision** (fallback vs backfill vs accept), then **fix-now** |
| 2 | **High (CI red)** | `app/stories/[storyId]/settings-actions.test.ts:~156-160` (fixtures), assertion at `:173` | Adding `voice_caster` to the presets in `roles.ts:350` (and the matching tier and legacy entries) means preset profiles now emit 13 role keys. The four expected-profile fixtures (fast-free, all-free, local, reset) still list 12, so **4 tests fail**. This Builder track caused it, so it owns the fixture update; coordinate with the settings UI track if it is also editing that file. | **Fix-now** |
| 3 | Low | `lib/voice-lab/cast-voices.ts:103-106` (voices section at ~105) | The character data is fenced as untrusted, but the **voices list goes in as a `trusted` section**, and it comes from the request body (labels and groups up to 200 characters each, up to 300 entries). Only owners and GMs can call it, and the output is Zod-checked against known ids, so the impact is low. It is still a gap in the untrusted-fencing rule: put voices through `untrustedSections` too. | **Fix-now** |
| 4 | Low | `lib/voice-lab/cast-voices.ts:40-63` (`buildAssignmentsSchema`) | The schema rejects unknown or duplicate entity ids and unknown voice ids. It does **not** require every cast character to be assigned, so a model that returns a partial list passes as success. Either require full coverage (and let the existing retry handle a miss) or document that partial results are allowed. | Fix-now or **owner decision** |
| 5 | Info | `supabase/migrations/20261123000030_voice_cast.sql` (add/remove RPCs); `lib/voice-lab/cast.test.ts` | Rule 3 is met in the SQL: add writes an `entity_history` row, and remove writes a compensating row with `is_reversal=true` and `reverses` in the diff. No test exercises it, because the unit tests use a fake repo. After applying, run `supabase/tests/rls_coverage.sql` and `supabase db advisors --linked`. | Manager, post-apply |
| 6 | Info | `lib/ai/roles.ts:167` | Existing `model_config` rows with no `voice_caster` or `tiers.bookkeeper` override fall back to the legacy default, `anthropic/claude-haiku-4.5`, which is **paid**. This matters for the free-models-only question. A story on the fast or local presets gets the free or local model through the preset entry at `roles.ts:350`, but an older custom config does not. | **Owner decision** |
| 7 | Info | `20261123000030_voice_cast.sql` (`can_read_voice_cast`) | The security-definer helper can be executed by `authenticated`, so the advisors may flag it. It only checks the caller's own `story_members` row; this follows existing precedent and is acceptable. | No action |
| 8 | Nit | `lib/voice-lab/cast-voices.ts` (`castVoicesRequestSchema.entityIds`) | The optional `entityIds` filter is capped at 200 strings but not uuid-validated. It is only used to intersect with known ids, so this is harmless. | Optional |

### What passed

- **Migration (item 1):**
  - The change is additive.
  - Primary key `(story_id, entity_id)`; foreign keys cascade to stories and entities; `added_by` is set null on delete; there is an entity index.
  - RLS is enabled in the same migration, with a select-only policy gated through `story_members`.
  - Grants: revoke all, select to authenticated, all to service_role.
  - The add and remove RPCs are security definer with a fixed `search_path`. They check for owner or GM, and add checks the entity is in the story. Execute is granted only to service_role.
  - The filename sorts after `20261123000024`.
- **Rules 6, 7 and 8 (item 4):**
  - `cast-voices.ts` calls `callStructured` with the declared role `voice_caster`, and the model is resolved from `stories.model_config` (role, then tier, then legacy default).
  - The Zod parse gets one retry with the error appended, then a `StructuredOutputError`, which maps to a 502.
  - A usage row is written for every attempt, including billed provider failures.
  - Tests cover all of this through the real gateway with a fake fetch (`cast-voices.test.ts:90-153`).
- **Auth order:**
  - The handler checks in this order: 401, then 404 for non-owner or non-GM, then 400 for a bad body. A rejected request makes no model call.
  - The route's budget guard, usage recorder and key resolution match `entities/actions.ts`.
- **Error mapping:** spend cap and provider credit return 402, rate limit 429, model unavailable 409, invalid output 502, anything else 500.
- **Server actions:** `cast-actions.ts` is `'use server'` and uses `requireUser` plus `requireRole(['owner','gm'])`. Entity ids are validated as uuids, 1-200 of them.
- **Scope (item 7):**
  - Three edits are outside the five tasks, and each is a correct, needed follow-on of the new role:
    - `model-settings.tsx:39`
    - `premise-model-grid.tsx:173`
    - `deployment-preflight.test.ts:33`
  - This job did not touch `package.json` (mtime 2026-11-22).
- **Tests (item 8):**
  - `cast.test.ts` covers an empty cast, 3 of 36, an archived member excluded, a non-character excluded, and add and remove through the repo seam.
  - `cast-voices.test.ts` covers auth, budget, role, model-id variants, the tier fallback, retry, 502, usage rows and an empty cast.
  - The gap is finding 1: the empty-cast snapshot test asserts `[]`, which is the very behaviour that breaks the live site.

---

## Checks run (real output, from `apps/web`)

### `npx vitest run src/lib/voice-lab src/lib/ai "src/app/stories/[storyId]/settings-actions.test.ts"`: exit 1

```
 FAIL  src/app/stories/[storyId]/settings-actions.test.ts (52 tests | 4 failed)
   × replaces every prior config with the HEAD fast-free profile
   × replaces every prior config with the HEAD all-free profile
   × replaces every prior config with the HEAD local profile
   × replaces every prior config with the HEAD reset profile

AssertionError: expected { …(13) } to deeply equal { …(12) }
  + "voice_caster": "ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M",
 ❯ src/app/stories/[storyId]/settings-actions.test.ts:173:27

 Test Files  1 failed | 22 passed (23)
      Tests  4 failed | 512 passed (516)
```

All voice-lab and `lib/ai` test files passed. The only failures are the four fixture mismatches in finding 2. The full output is at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\vitest.txt`.

### `npm run typecheck`: exit 0

```
> web@0.1.0 typecheck
> tsc --noEmit
```

There were no type errors.

### Errors in the other builder's files (story home page, layout, chapters)

None. Neither typecheck nor the vitest run reported anything in those files.

---

## Skipped (by rule)

- I did not apply the migration and ran no database or supabase commands, so the RLS coverage SQL and the advisors are **not run**; the Manager runs them after applying.
- I ran no build.
- I did not verify the sidecar's empty-roster behaviour at runtime; it is read from `db.py:394-399` only.

## Open questions for the owner

1. **Live site:** fall back to all active characters when the cast is empty or errors (recommended), backfill `voice_cast` for existing stories, or accept an empty Voice Lab until task 1.4 ships?
2. **Partial casting:** must `cast-voices` assign every cast character, or are partial results fine?
3. **Default model:** should `voice_caster` fall back to a free or local model rather than paid Haiku for configs with no override?
