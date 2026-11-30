# Review: character-generator panel-text cleanup

**Reviewer:** Claude Haiku 5.5 (Reviewer, different author from the Gemini Builder)  **Date:** 2026-11-26
**Reviewed:** `handoffs/2026-11-26-done-character-generator-panel-text.md` and the three files it lists.
**Rule checked against:** `openspec/changes/profile-character-library/design.md` D1 (line 26): schema form alone renders and submits `description`/`notes` when the type defines them; the generate panel adds reserved inputs only when the type lacks the key; one rule, never both.

## Verdict: REQUEST CHANGES

Three contradictions with the rule and one gap. All are fix-now wording or source fixes in the `character-generator` change. No owner decision is needed.

## Findings

1. **fix-now, `openspec/changes/character-generator/specs/character-generation/spec.md:42`.** The requirement says the surface "SHALL provide freeform notes and description inputs, independent of any schema field". That contradicts the same sentence's own conditional (schema defines the key, so no second textarea). Reword to: "...inputs for intent the schema cannot express; when the entity type's field list defines `description` or `notes`, the schema form alone renders and submits that key and the panel shows no second textarea."

2. **fix-now, `openspec/changes/character-generator/tasks.md:33` (task 6.1).** The panel is described as always having a description textarea and a notes textarea. Per the rule (and proposal.md:58, tasks 6.2 and 6.4), it has them only when the type lacks the key. Add: "(each only when the entity type's field list lacks that key; see 6.2 and 6.4)."

3. **fix-now, `openspec/changes/character-generator/tasks.md:37` (task 6.5).** The parenthetical "(the unpinned path)" contradicts task 6.2 (line 34). In the schema form (`new-schema-entity-form.tsx`), a type that lacks `description` or `notes` also needs the panel to carry the reserved keys into `data`, so the carry-through is not limited to the unpinned path. Delete "(the unpinned path)" or change it to "(in either form)".

4. **fix-now wording, `openspec/changes/character-generator/tasks.md:34` (task 6.2).** The clause "including reserved keys in submitted data only when the type lacks that key" is tangled. It attaches to "the panel shows no second textarea" and reads as if it were a second condition on the schema form. Split into two sentences: (a) when the type defines `description`/`notes` as schema fields, the schema form alone renders and submits them and the panel shows no second textarea; (b) when it lacks them, the panel's reserved inputs are shown and their keys are carried into submitted `data`.

5. **fix-now gap, `openspec/changes/character-generator/tasks.md:28` (task 5.2) with `proposal.md:19`.** The action reads `description`/`notes` from the panel's form data. When the type defines those keys, the panel has no such inputs (finding 2 and the rule), so the action has no source for the GM's intent on that path. The spec does not say where it comes from. Fix-now: state that for schema-defined keys the action takes the current values of the schema form's `description`/`notes` fields, sent with the generate request. This is the mechanism the rule implies; it is not a design choice.

## Item-by-item

1. **Mentions of `description`/`notes`** (grep, case-insensitive, all three files, plus the `[Omitted]` lines read directly). Consistent with the rule: proposal.md:19, 21, 27, 45, 56, 58, 59, 70; tasks.md:9, 14, 15, 19, 20, 21, 23, 28, 46; spec.md:7, 20, 35, 45, 46, 49, 53, 54. Inconsistent: spec.md:42 (finding 1), tasks.md:33 (finding 2), tasks.md:37 (finding 3), tasks.md:34 (finding 4, wording). Gap: tasks.md:28 and proposal.md:19 (finding 5). Done note's "35 mentions consistent" is not accurate: it passed spec.md:42 and tasks.md:33/34/37 as consistent.
2. **Tasks 6.2, 6.4, 6.5.** 6.4 and 6.5 agree with each other. 6.2 agrees in substance with both but is worded differently, and 6.5's "(the unpinned path)" makes 6.5 narrower than 6.2 (finding 3). Both need the edits above.
3. **Scenario headings.** All 17 scenario headings in `spec.md` are `#### Scenario:` (4 hashes). No other scenario heading levels found.
4. **Line endings.**

```
proposal.md: bytes=11650 CR=0 LF=72
tasks.md: bytes=8627 CR=0 LF=48
specs/character-generation/spec.md: bytes=7004 CR=0 LF=84
```

All three are LF with 0 CR. Counts match the done note.

## Check output

`openspec validate character-generator` (run from project root, exit 0):

```
Change 'character-generator' is valid
```

Note: the done note's validation output is the same. Validation passing does not show the wording issues above; those are text-level and were checked by reading.

## Not done

No repo edits. No git, build, DB, network or model calls. HunterXHunterLarp/, NarutoLarp/, vaults and .env files were not opened.
