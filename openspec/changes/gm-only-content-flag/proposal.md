## Why

Players read chapters. The narrator and the private validator batch both see GM-only material: private universe canon, GM-only rules and, where a story has them, GM notes. Nothing checks a published chapter for that material afterwards. `docs/docs/architecture/validation-gatekeeping.md` already says the private/public split "does not promise that model-generated fiction will never disclose implications of private context."

On 2026-11-24 the owner answered Decisions Needed item 7: check narration chapters for GM-only content, and flag a chapter for GM review instead of blocking it. The same day the owner asked to "put as many things on algorithms as possible and rely less on the AI" and to cut model calls per chapter.

This change specifies that check. The default is a deterministic matcher that makes no model call. It runs after publication, never blocks, and writes its findings to a store that only the owner and GMs can read.

## Build-plan phase

This belongs to Phase 6 Validation & Gatekeeping, which has shipped. The change extends it with a post-publication advisory check.

- It brings nothing forward from Phase 7 Turn Modes or Phase 8 Polish.
- It adds no orchestration infrastructure. The check runs in the existing post-publish slot in `apps/web/src/lib/engine/turns.ts`, inside its own try/catch, like `runBeatCheck`.
- It reuses the manager-only store pattern from `database-privacy-hardening` (draft `20261124000009_manager_store.sql`).
- It reuses the verbatim span matcher that `player-privacy-and-profiles` specifies (`findPrivateLeaks`, design section 1.3, task 4.8). It does not build a second one.

## What Changes

- **Matcher.** A pure module, `apps/web/src/lib/engine/private-content-check/`, compares published prose with GM-only source text. It has three tiers:
  - a verbatim normalized span of at least 24 characters (the sibling's `findPrivateLeaks`, moved here and shared);
  - a stemmed content n-gram from private text that never appears in the public corpus;
  - a proper-noun-like anchor term that appears in private text and nowhere in the public corpus.

  Tier hits inside one prose window that point to one private segment are added up. The chapter is flagged when that score reaches a threshold. Every threshold and weight is data.
- **Sources.** A registry (a dispatch table) lists where GM-only text comes from. In v1 that is private universe canon and GM-only rules. Unfired arc beats are an optional source that is off by default. Player-privacy notes register later.
- **Timing.** The check runs after the chapter is published, in the existing post-publish slot, and again after a GM edits or revises a chapter. It never blocks, delays or reverses publication. In v1 it does not run on the pre-publication draft.
- **Store.** Two new tables that only managers can read: `chapter_gm_content_checks` (one row per chapter, recording what was checked) and `chapter_gm_content_flags` (one row per finding, with status open, dismissed or superseded). Both use the composite FK to `chapters(id, story_id)` and a select policy of `can_read_private_story(story_id)`. Neither has a write policy or is added to realtime. The check writes nothing to `chapters` and nothing to `validation_report`, not even the GM-only stub, because a stub would itself tell players that the chapter touches a secret.
- **GM view.** A marker on the chapter card that only managers see, and a review panel that shows the matched passage. The panel offers three actions: dismiss (a new, minimal action, scoped to the chapter or the whole story), edit (the existing `editChapterProseAction`) and hide (the existing `hideChapterAction`).
- **Switch.** `model_config.passes.gm_content_check` takes `'off' | 'terms' | 'terms_validator'`. When the key is absent it means `'terms'`. A story with no GM-only material skips the check at no cost: no reads beyond the existing private load, and no rows.
- **Optional (b).** `'terms_validator'` adds one warn-severity question to the private validator batch only when that batch already runs, so it never adds a call. It is off by default and needs a paid test the owner approves.
- **Measurement.** A local-only script reports how often the check flags existing local chapters, with no model calls. It prints counts and character offsets only, never text. Recall is measured on made-up fixtures.

## Capabilities

### New Capabilities

- `gm-content-check`: the deterministic matcher, the source registry, when the check runs, the per-story switch, and the optional validator fold-in.
- `gm-content-flag-store`: the manager-only check and flag tables, their RLS, how flags are superseded, and the guarantee that no player route can read them.
- `gm-content-review`: the chapter-card marker, the passage view, and the dismiss, edit and hide actions.

### Modified Capabilities

None. With `passes.gm_content_check = 'off'` behaviour is exactly as it is today. The validator's member/private split and the publication RPCs are unchanged.

## Non-goals

- Blocking or holding a chapter because of a flag. The owner decided against this on 2026-11-24.
- A dedicated model call for this check (option c). See design.md section 2.
- Detecting paraphrase, implication or inference. The default matcher cannot do this, and the design says so plainly.
- Feeding matches into the narrator's retry addendum before publication.
- Reworking `chapter_private_flags` or `publish_chapter_with_private_flags`.
- Flags for player-facing content other than chapters, such as recaps, polls or Voice Lab scripts. A later change can register those surfaces.

## Genre, universe and media conditionals

This change adds no conditional on genre, universe or media type (CLAUDE.md rule 1).

- Sources are chosen through a registry keyed by source kind (`universe_private_canon`, `gm_rule`, `arc_direction`, ...). These are data categories, not genres.
- Which terms count as distinctive is computed from each story's own private and public text. No term list for any setting exists.
- Stopwords and suffix rules are language data, keyed by a language code, and default to `en`.

## Owner decisions

The recommendations are explained in design.md section 9.

1. Should unfired arc beats be a source? Recommendation: offer it, off by default.
2. Should player-privacy task 4.8 write its leak flags to the new table instead of `chapter_private_flags`? Recommendation: yes, so there is one store.
3. Should the default be `terms` or `terms_validator`? Recommendation: `terms`, with `terms_validator` only after a paid test.
4. Should a GM be able to dismiss a match for the whole story? Recommendation: yes. Otherwise a secret the GM reveals on purpose re-flags every later chapter.
5. Should a GM's own export ever include flags? Recommendation: never.
6. Should existing chapters be checked? Recommendation: yes, through a GM-triggered "Check older chapters" button, not automatically when a page renders.

## Impact

- **Code:**
  - new: `apps/web/src/lib/engine/private-content-check/` (matcher, sources, language data and store helpers), `apps/web/src/app/stories/[storyId]/gm-content-*` (marker, panel, actions) and `apps/web/scripts/measure-gm-content-check.ts`;
  - changed: `apps/web/src/lib/engine/turns.ts` (post-publish slot), `apps/web/src/app/stories/[storyId]/rollback-actions.ts` (re-check after edit or revise), `apps/web/src/lib/ai/roles.ts` (`passes.gm_content_check`), `chapter-card.tsx`, the settings page, and the chapters page.
- **Database:** draft SQL only, at `openspec/changes/gm-only-content-flag/drafts/gm_content_flags.sql`, plus a test at `drafts/tests/gm_content_flags_manager_only.sql`. The implementer copies each into `supabase/migrations/` and `supabase/tests/` with a timestamp after the last privacy-hardening migration.
- **Docs:** the GM-only rules section of `docs/docs/architecture/validation-gatekeeping.md`.
- **Cost:** none by default. `terms` makes no model call and writes no `usage_log` row. `terms_validator` adds output tokens to a call that already happens.
