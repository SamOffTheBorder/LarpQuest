# Done note: GM-only content flag plan

**By:** Claude Opus 5.5 (planner subagent)  **Date:** 2026-11-24  **Handoff:** Manager prompt (Decisions Needed item 7, owner answer 2026-11-24)

## Result
Done. The OpenSpec change `gm-only-content-flag` is written, contains no code, and passes `openspec validate` (strict too).

## Recommendation in five lines
1. Default check, option (a): a deterministic three-tier matcher with no model call and no `usage_log` row. The tiers are a 24+ character verbatim span, a private stemmed phrase absent from public text, and capitalized private anchor names.
2. It runs after publication in the post-publish slot (after `runBeatCheck`) and again after a GM edit or revision. It never blocks, never feeds the retry, and does not run before publication in v1, for three reasons: priming, cost, and the fact that retrying until clean is blocking by another name.
3. Findings go to two new tables that only managers can read, written through service-role RPCs. Nothing is written to `chapters`, `validation_report` or `entity_history`, the tables are not in realtime, and an import-boundary test keeps search, export, share links, the creator view and Voice Lab from reading them.
4. GM view: a "GM review" badge rendered server-side for managers only, a panel showing the passage from its offsets, and three actions. Dismiss (this chapter or the whole story, with Restore) is new. Edit and hide reuse the existing actions.
5. Switch: `passes.gm_content_check` takes `off | terms | terms_validator`, and an absent key means `terms`. The check costs nothing when a story has no GM-only material. Option (b), the validator fold-in, is optional and needs a paid test the owner approves. Option (c), a dedicated call, is rejected.

Honest limits: the matcher misses paraphrase, implication and synonyms entirely. The design targets are recall of at least 95% for verbatim text, at least 80% for reordered or inflected text, about 30% with synonyms and about 0% for paraphrase, with at most 1 open flag per 20 chapters. Slice 5 measures both, locally and without paid calls.

## What was done
- `openspec/changes/gm-only-content-flag/.openspec.yaml`
- `openspec/changes/gm-only-content-flag/proposal.md`
- `openspec/changes/gm-only-content-flag/design.md`, sections 0-10: sources, the three options compared, timing, storage and player routes, GM view, switch, tests and measurement, siblings, owner questions, risks.
- `openspec/changes/gm-only-content-flag/tasks.md`, 7 slices.
- `openspec/changes/gm-only-content-flag/specs/gm-content-check/spec.md`, `specs/gm-content-flag-store/spec.md` and `specs/gm-content-review/spec.md`: 17 requirements, every one with scenarios.
- `openspec/changes/gm-only-content-flag/drafts/gm_content_flags.sql`: the draft migration with two tables, RLS, grants and two RPCs.
- `openspec/changes/gm-only-content-flag/drafts/tests/gm_content_flags_manager_only.sql`: a draft SQL test in house style.

## Slices
| # | Slice | Size | Gate |
|---|---|---|---|
| 1 | Matcher library and made-up fixtures (`lib/engine/private-content-check/`) | M | none |
| 2 | Migration, SQL test, store helpers | M | owner or local `db reset` |
| 3 | Engine wiring: post-publish slot, re-check after edit and revise, `passes` key, settings switch, docs | M | after 1-2 |
| 4 | GM view: marker, panel, dismiss and restore actions, edit and hide links, import-boundary and player-route tests | M | after 3 |
| 5 | Local measurement script (`apps/web/scripts/measure-gm-content-check.ts`) and calibration | S | after 1, 2 |
| 6 | Optional validator fold-in (`terms_validator`); task 6.4 is a paid test | M | owner question 3, and paid approval |
| 7 | Optional unification with player-privacy leak flags | S | owner question 2 |

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `openspec validate gm-only-content-flag` | pass | `Change 'gm-only-content-flag' is valid` (exit 0) |
| `openspec validate gm-only-content-flag --strict` | pass | `Change 'gm-only-content-flag' is valid` (exit 0) |
| `openspec status --change gm-only-content-flag` | pass | `Progress: 4/4 artifacts complete` |
| Draft SQL runs | skipped | No database commands were allowed. The draft and its test have not been executed. |

## Failed or skipped
- The draft SQL and the draft test have never been run against a database. Slice 2 runs them locally.
- I did not append a line to `handoffs/history/done-notes-log.md`. The brief allowed writes only to the openspec folder and this note. The Manager should add it.
- No campaign text was read into or quoted in any artifact. All fixtures described are invented.

## Questions for the owner
1. **Should unfired arc beats be a source?** Recommendation: build the source and leave it off by default, with a checkbox in settings.
2. **Should player-privacy leak flags (sibling task 4.8) move into the same new store?** Recommendation: yes. That gives one panel, one dismiss flow and one table that players must never read. It is a small change to the sibling.
3. **Which default mode?** Recommendation: `terms`. Allow `terms_validator` only after the paid test in task 6.4.
4. **Should a GM be able to dismiss a finding for the whole story?** Recommendation: yes, with Restore. Without it, every intentional reveal keeps re-flagging.
5. **Should flags ever appear in a GM's own export?** Recommendation: never.
6. **Should existing chapters be checked?** Recommendation: through a "Check older chapters" button the GM presses, in batches of 25, plus the local script. Not automatically when a page renders.

## Review
**Reviewer:** pending. The work needs a model other than Opus. Suggested focus:
- the RPC logic in `drafts/gm_content_flags.sql`: the supersede order, the suppression predicate, and restore's prose-hash condition;
- the route table in design.md section 4.4, checked against the actual player routes;
- the T3 false-positive reasoning in design.md section 2.1.

## Next
Get a review of the change from Codex B or another non-Opus model. Then ask the owner questions 1-6. Slices 1 and 2 can be handed to the Builder before the answers arrive, because neither depends on them.
