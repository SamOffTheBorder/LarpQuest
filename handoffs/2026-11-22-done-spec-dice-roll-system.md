# Done note: spec dice roll system

**By:** Codex B, Reviewer lane / GPT-6-based Codex session  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-spec-dice-roll-system.md`

## Result

Done: authored and validated the complete dice-roll-system OpenSpec proposal; ready for Manager review, with implementation not started.

## What was done

- [x] Completed the dispatched spec-authoring task. Created `openspec/changes/dice-roll-system/.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md`, and five delta specs under `specs/`: dice-resolution, gatekeeper, turn-loop, validator-loop, fight-chapter-split.
- Specified dispatch-only none/single_die/dice_pool models, strict config and schema-key modifiers, exact bounded notation, outcome precedence and examples, cryptographic server sources and seeded/exhaustive test contracts.
- Specified immutable dice_rolls, a durable complete/empty turn plan, safe public roll events, protected overrides, atomic recording, service-only RPC writes, story_members RLS, cross-story constraints, append-only triggers and receipt-retaining FKs.
- Defined manual/free controls, hidden audiences, accessible reveal, exact-roll outcome overrides, binding narrator/validator facts, failure recovery and exchange-by-exchange input. Kept character editor rollPool/GM Roll controls separate.
- Split implementation into A pure functions (mergeable alone), B recording/manual UI, C automatic binding, D docs; every task has explicit paths and an estimate below two hours. Implementation checkboxes remain intentionally unchecked.
- Recorded advisory model complexity, durable switch checkpoint and owner defaults. No subagents or paid calls were used.
- Files changed by this run: only the new change directory, this done note and the required append-only `handoffs/history/done-notes-log.md` entry. Existing unrelated working-tree changes were left alone. Reviewer claim is released; the scoped claim is documented in proposal rather than modifying the Manager-owned STATUS board outside this brief.

### Clarifications to Manager direction

1. Added an immutable whole-turn plan, beyond unique individual roll rows. Root cause: failed-turn retry currently repeats Gatekeeper evaluation; unique dice rows alone cannot preserve which checks were selected or distinguish an empty completed roll set from unfinished work. The plan snapshots verdicts/config/fields and commits all automatic rolls/events atomically.
2. Added a fight-chapter-split delta. Root cause: current continueFight copies submissions and automatically generates a second turn. Enabled resolution instead consults an interface capability and waits for fresh exchange input; none preserves current behavior. This is needed to honor the requested pause/choice pacing.
3. Split safe events from result payloads. Row-level policies cannot expose only a hidden-roll marker while permitting general SELECT on the same secret row; public events provide presence/actor/reason without secret fields.
4. Preserved the existing local Gatekeeper parse-exhaustion fallback. An invalid check exhausts the existing bounded retry, records a marked fallback and leaves its objective unresolved rather than awarding success. No extra pass/role is introduced.
5. Receipt FKs reject parent purge instead of cascading audit destruction. Manager should review this compatibility tradeoff before implementation; no lifecycle application code was changed here.
6. Actual rerolls are deferred in favor of an append-only outcome override. Universal GM rules permit revision requests; this first delivery honors them through visible correction without silently replacing dice or weakening retry invariants.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| OpenSpec scaffold offline | pass | `npx --offline openspec new change dice-roll-system`: `Created change 'dice-roll-system' at openspec\\changes\\dice-roll-system/` |
| Required validation | pass | `npx openspec validate dice-roll-system`, exit 0: `Change 'dice-roll-system' is valid` |
| Artifact completion | pass | `npx --offline openspec status --change dice-roll-system --json`, exit 0: isComplete true; proposal/design/specs/tasks each status done; nextSteps: `All planning artifacts are complete; review tasks before implementation.` |
| Append-only dice_rolls and story_members RLS | pass (specified) | Design D3 and dice-resolution persistence requirement specify all four tables' SELECT audiences, denied client writes, service RPC authorization, triggers, RESTRICT FKs and atomic audit. No SQL executed. |
| No genre/universe/media or hardcoded stat branching | pass (artifact inspection) | Registry interface owns model behavior; numeric/resource bindings name configured entity type/field key; capability invocation handles continuations. No application implementation exists to inspect yet. |
| None compatibility scenario | pass | dice-resolution / Configured resolution dispatch / Existing story retains behavior explicitly preserves generation, Gatekeeper and continuations; free/manual notation is opt-in and unbound. |
| Task paths exist or marked new | pass | Local pathlib check, exit 0: `Task paths: 35 existing, 21 marked new, 0 missing/unmarked` |
| Requirement/scenario structure | pass | Local structural check, exit 0: `Spec structure: 14 requirements, 42 scenarios; all requirements covered; all scenario headings use four hashes` |
| Web tests, typecheck, builds, SQL/RLS execution, browser walkthrough | skipped | Spec-only dispatch; no application/migration writes, database commands, or runtime behavior changes authorized. Those checks are explicit implementation tasks. |
| Independent review | pending | Not performed by this author. Manager must review these artifacts before implementation. |

Validation output:

```text
> npx openspec validate dice-roll-system
Change 'dice-roll-system' is valid
exit 0
```

## Failed or skipped

One initial read-only PowerShell command used Bash-style brace expansion and failed before reading files:

```text
Missing argument in parameter list.
CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException
FullyQualifiedErrorId : MissingArgument
exit 1
```

It was corrected to explicit comma-separated PowerShell paths; the replacement read succeeded with exit 0. No acceptance check failed. Runtime tests/DB/browser checks and independent review were skipped or remain pending as listed above. Graphify indexing was not run: no graph exists, and generating one would write outside the handoff's spec-only scope. Read the handoff's actual source files instead. No commits, deletes, hosted operations, campaign edits or environment-file reads/writes occurred.

## Questions for the owner

All are choices with recommended defaults, not blockers to Manager review or implementation planning:

- Keep existing stories on none and opt in through a new universe version or standalone config? Recommended yes.
- Use d20 / tiers 8,12,16,20 / natural criticals / partial miss margin 2, and d6 pool / 5+ hits / tiers 1,2,3,4? Recommended yes; all configurable.
- Hidden results default gm_only, with all_members as an explicit future-roll setting? Recommended yes.
- Allow player/owner/GM free notation rolls on open turns, spectators read only, free rolls never binding? Recommended yes.
- Ship visible outcome overrides now and defer actual replacement-roll workflow? Recommended yes.
- Require player input for each new uncertain exchange and suppress automatic continuation for enabled resolution? Recommended yes.

Manager review questions: accept parent-purge rejection to preserve audit; accept whole-plan persistence and exact-roll-only override semantics; verify task estimates and local environment authorization before dispatching implementation.

## Review

**Reviewer:** Pending different-author review by Manager Claude Opus 5.5 or another authorized reviewer.

- No approval claimed. OpenSpec validation and structural/path checks are author verification, not independent review.

## Next

Manager reviews proposal/design/specs/tasks, records the decision and dispatches Phase A in a safe branch on the recommended defaults if accepted. Preserve the hard stop before implementation. Current checkpoint: all planning artifacts done and validation passed; first implementation task is 1.1. Resume with `npx --offline openspec status --change dice-roll-system --json`, reading the handoff and completed artifacts first; do not regenerate them after a model switch.
