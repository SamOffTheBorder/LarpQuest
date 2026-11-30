# Done note: character-generator spec cleanup (description/notes panel text)

**By:** Antigravity worker lane (Gemini 3.8 Flash)  **Date:** 2026-11-26  **Handoff:** `handoffs/2026-11-26-builder-character-generator-panel-text.md`

## Result
Done: updated `character-generator` spec, tasks, and proposal to align with the `profile-character-library` round 3 Rule F / D1 single-textarea and schema-routing rule for `description` and `notes`.

## What was done
- `openspec/changes/character-generator/proposal.md:19`: Updated prose to state that when an entity type's schema defines `description` or `notes`, the schema form alone renders and submits them, and the generate panel adds its own reserved inputs only when the type lacks that key.
- `openspec/changes/character-generator/proposal.md:58`: Updated `generate-character-panel.tsx` component description to state reserved `description` and `notes` inputs are shown only when the entity type lacks those schema fields.
- `openspec/changes/character-generator/tasks.md:34` (Task 6.2): Updated task 6.2 to specify that when the entity type defines `description` or `notes` as schema fields, the schema form alone renders and submits them and the panel shows no second textarea for them, including reserved keys in submitted data only when the type lacks that key.
- `openspec/changes/character-generator/specs/character-generation/spec.md:42`: Updated requirement "Freeform intent reaches the model" so that when the entity type's field list defines `description` or `notes`, the schema form alone renders and submits them, and the generate panel shows no second textarea for that key.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `openspec validate character-generator` | pass | `Change 'character-generator' is valid` |
| Grep change for "description" and "notes" with consistency notes | pass | See itemized table below (35 mentions checked and consistent) |
| Report LF/CR counts for changed files | pass | All 3 changed files have 0 CR and match original LF counts (see byte audit below) |

### Real validation output
```
openspec validate character-generator
Change 'character-generator' is valid
```

### Line endings byte audit (Python `bytes.count`)
```
openspec/changes/character-generator/proposal.md: bytes=11650, CR=0, LF=72
openspec/changes/character-generator/tasks.md: bytes=8627, CR=0, LF=48
openspec/changes/character-generator/specs/character-generation/spec.md: bytes=7004, CR=0, LF=84
```
All changed files remain strictly LF with 0 CR characters.

### Mentions of "description" and "notes" in `openspec/changes/character-generator/`
1. `proposal.md:13`: Mentions GM writing a freeform description of the character — consistent (describes user intent input).
2. `proposal.md:19`: Specifies `description` and `notes` are rendered/submitted by schema form when defined in schema, and panel adds reserved inputs only when key is absent — consistent (expresses Rule F / D1 directly).
3. `proposal.md:21`: Explains freeform notes reach the AI at generation time fenced as untrusted text — consistent (prompt input handling).
4. `proposal.md:27`: Unpinned story generation returns `name`, `description`, and suggested `type`, with notes in opaque `data` — consistent (unpinned fallback path).
5. `proposal.md:45`: Non-goals note stating one draft at a time refined by regenerating with notes and pinned fields — consistent (intent refinement).
6. `proposal.md:56`: Explains `buildCharacterPrompt` folds in GM description and freeform notes fenced as untrusted — consistent (prompt builder contract).
7. `proposal.md:58`: Describes `generate-character-panel.tsx` reserved `description` and `notes` inputs shown only when entity type lacks those schema fields — consistent (Rule F / D1 UI contract).
8. `proposal.md:59`: Tests mention unpinned story returning name/description/type and prompt fencing GM notes — consistent (test coverage scope).
9. `proposal.md:70`: Failure behavior note stating form retains typed intent, notes, and pinned values on failure — consistent (error handling).
10. `tasks.md:6`: Section header "2. Field description helper" — consistent (refers to `describeField` primitive description helper).
11. `tasks.md:9`: Task 2.2 test check for `describeField` producing a description for each primitive — consistent (primitive helper test).
12. `tasks.md:14`: Task 3.2 `buildCharacterPrompt` accepting `description` and `notes` args — consistent (prompt builder signature).
13. `tasks.md:15`: Task 3.3 test verifying GM notes and description are fenced — consistent (test verification).
14. `tasks.md:19`: Task 4.1 importing reserved keys `description` and `notes` from `base-fields.ts` — consistent (shares constants with `profile-character-library`).
15. `tasks.md:20`: Task 4.2 response schema including `description: string` — consistent (generation response shape).
16. `tasks.md:21`: Task 4.3 return signature returning `{ name, description, data, droppedFields }` — consistent (generation response shape).
17. `tasks.md:23`: Task 4.5 test verifying unpinned story returns name/description/type — consistent (unpinned test).
18. `tasks.md:28`: Task 5.2 action reading description/notes/pinned from form data — consistent (server action form parsing).
19. `tasks.md:33`: Task 6.1 `generate-character-panel.tsx` component description textarea and freeform notes textarea — consistent (component implementation).
20. `tasks.md:34`: Task 6.2 stating that when entity type defines `description` or `notes` as schema fields, schema form alone renders/submits them and panel shows no second textarea, submitting reserved keys only when type lacks that key — consistent (Rule F / D1 schema form wiring).
21. `tasks.md:36`: Task 6.4 single rule for reserved keys vs schema fields — consistent (Rule F / D1 unpinned form wiring).
22. `tasks.md:37`: Task 6.5 form data parser carrying reserved keys only when entity type lacks them — consistent (Rule F / D1 form parsing).
23. `tasks.md:46`: Task 8.1 documentation of freeform notes path into model — consistent (architecture documentation).
24. `spec.md:7`: Scenario where GM enters a freeform description — consistent (scenario step).
25. `spec.md:20`: Scenario where unpinned story returns name, description, type with freeform notes in data — consistent (unpinned scenario).
26. `spec.md:35`: Scenario where form retains GM's typed intent, notes, and pinned values on malformed output — consistent (error scenario).
27. `spec.md:42`: Requirement stating creation surface provides freeform notes and description inputs, but when entity type defines `description` or `notes`, schema form alone renders and submits them and generate panel shows no second textarea — consistent (Rule F / D1 requirement).
28. `spec.md:44`: Scenario title `#### Scenario: Notes steer the typed fields` — consistent (scenario title with exact 4 hashtags).
29. `spec.md:45`: Scenario step for GM writing freeform notes — consistent (scenario step).
30. `spec.md:46`: Scenario step where notes steer regenerated typed fields — consistent (scenario step).
31. `spec.md:48`: Scenario title `#### Scenario: Notes are fenced as untrusted` — consistent (scenario title with exact 4 hashtags).
32. `spec.md:49`: Scenario step where GM description or notes text is placed into prompt — consistent (scenario step).
33. `spec.md:52`: Scenario title `#### Scenario: Notes persist on the character` — consistent (scenario title with exact 4 hashtags).
34. `spec.md:53`: Scenario step where character with freeform notes is saved — consistent (scenario step).
35. `spec.md:54`: Scenario step stating notes stored under reserved key in `data`, and stored once when schema defines the key — consistent (Rule F / D1 persistence scenario).

## Failed or skipped
None. All scoped changes and checks completed successfully.

## Questions for the owner
None.

## Review
**Reviewer:** Another agent (Codex B / Reviewer lane)
- Pending independent review per AGENTS.md rules.

## Next
Manager can dispatch independent review of this cleanup or proceed with slice scheduling.
