# Done note: character-generator spec cleanup, round 2

**By:** Antigravity worker lane (Gemini 3.8 Flash)  **Date:** 2026-11-26  **Handoff:** `handoffs/2026-11-26-builder-character-generator-panel-text-round2.md`

## Result
Done: resolved all five findings from `handoffs/2026-11-26-done-character-generator-panel-text-review.md` in `openspec/changes/character-generator/` (`proposal.md`, `tasks.md`, `specs/character-generation/spec.md`), fully aligning the change with the rule that when the entity type defines `description` or `notes`, the schema form alone renders and submits that key (and the generate action reads the current schema form values), with no second textarea in the generate panel; otherwise the panel shows its reserved inputs and carries them into `data`.

## Changes by file and line

1. **`openspec/changes/character-generator/specs/character-generation/spec.md:42`** (Finding 1):
   - Dropped "independent of any schema field".
   - Reworded requirement to:
     > "The character creation surface SHALL provide freeform notes and description inputs for intent the schema cannot express; when the entity type's field list defines `description` or `notes`, the schema form alone renders and submits that key and the panel shows no second textarea. Notes and the GM's description SHALL be included as input to every generation and regeneration request, fenced as untrusted content. Notes SHALL be stored with the created character."

2. **`openspec/changes/character-generator/tasks.md:33` (Task 6.1)** (Finding 2):
   - Specified that the description textarea and freeform notes textarea appear only when the type lacks those keys:
     > "- [ ] 6.1 `apps/web/src/app/stories/[storyId]/entities/entity-fields/generate-character-panel.tsx` (`'use client'`): description textarea and freeform notes textarea (each only when the entity type's field list lacks that key; see 6.2 and 6.4), and a Generate/Regenerate button driven by `useActionState` over `generateCharacterAction`. Renders the dropped-field notice and a retryable error. Lifts the returned draft to its parent via a callback."

3. **`openspec/changes/character-generator/tasks.md:37` (Task 6.5)** (Finding 3):
   - Replaced "(the unpinned path)" with "(in either form)":
     > "- [ ] 6.5 `apps/web/src/app/stories/[storyId]/entities/entity-fields/parse-form-data.ts`: carry the reserved `description` and `notes` keys through into `data` only when the entity type's field list lacks them (in either form); when the type defines the key as a schema field, the schema field alone carries it and the key is not read a second time."

4. **`openspec/changes/character-generator/tasks.md:34` (Task 6.2)** (Finding 4):
   - Split tangled clause into two distinct sentences:
     > "- [ ] 6.2 `apps/web/src/app/stories/[storyId]/entities/entity-fields/new-schema-entity-form.tsx`: host the panel above the fields. Hold draft values in state, pass each as the field's value, and track which keys the GM has edited since the last generate — those keys are sent back as `pinned` on the next generate. Keep the existing submit path (`createSchemaEntityAction`) untouched. When the entity type defines `description` or `notes` as schema fields, the schema form alone renders and submits them and the panel shows no second textarea. When it lacks them, the panel's reserved inputs are shown and their keys are carried into submitted `data`."

5. **`openspec/changes/character-generator/tasks.md:28` (Task 5.2) & `proposal.md:19`** (Finding 5):
   - In `tasks.md` Task 5.2, explicitly stated where the generate action reads description/notes when defined by schema:
     > "- [ ] 5.2 `apps/web/src/app/stories/[storyId]/entities/generate-actions.ts` (`'use server'`): `generateCharacterAction(storyId, entityType, prevState, formData)` — `requireUser()`, `assertWithinRateLimit('character_generate', user.id)`, `getStory(storyId, user.id)` for membership, read description/notes/pinned (for schema-defined keys, the action reads the current values of the schema form's `description`/`notes` fields, sent with the generate request; otherwise it reads the panel's reserved inputs; pinned as a JSON field in form data), call `generateCharacter`, return `{ status: 'ready', draft, droppedFields }` or `{ status: 'error', message, retryable }`. No `revalidatePath` — nothing is persisted."
   - In `proposal.md:19`, stated how the action receives schema-defined keys vs reserved inputs:
     > "When the entity type's schema defines `description` or `notes`, the schema form alone renders and submits them; the generate panel adds its own reserved `description`/`notes` inputs only when the type lacks that key. For schema-defined keys, the generate action reads the current values of the schema form's `description`/`notes` fields, sent with the generate request; otherwise it reads the panel's reserved inputs."

## Checks

| Check | Result | Evidence |
|---|---|---|
| `openspec validate character-generator` | pass | `Change 'character-generator' is valid` |
| Re-grep for "description" and "notes" with individual consistency reasons | pass | All 35 occurrences reviewed individually and consistent with rule (see itemized list below) |
| Report LF/CR counts | pass | Exact byte counts: all 3 files CR=0, strictly LF |
| Scenario headings check | pass | Exactly 17 scenario headings in `spec.md`, all use `#### Scenario:` |

### Real validation output
```
openspec validate character-generator
Change 'character-generator' is valid
```

### Line endings byte audit
```
openspec/changes/character-generator/proposal.md: bytes=11851 CR=0 LF=72
openspec/changes/character-generator/tasks.md: bytes=8919 CR=0 LF=48
openspec/changes/character-generator/specs/character-generation/spec.md: bytes=6940 CR=0 LF=84
```
All three files have 0 carriage returns (`CR=0`) and preserve LF line endings.

### Re-grep mentions of "description" and "notes" with consistency rationale
1. `proposal.md:13`: Mentions GM writing a freeform description of the character — consistent (describes user intent input to generation).
2. `proposal.md:19`: Specifies `description` and `notes` handled via schema form when defined in schema (with generate action reading their current values) and panel reserved inputs only when key is absent — consistent (states the single-form rule and request routing).
3. `proposal.md:21`: Explains freeform notes reach the AI at generation time fenced as untrusted text — consistent (fenced prompt input for intent).
4. `proposal.md:27`: Unpinned story generation returns `name`, `description`, and suggested `type`, with freeform notes in opaque `data` — consistent (unpinned fallback path).
5. `proposal.md:45`: Non-goals note stating one draft at a time refined by regenerating with notes and pinned fields — consistent (intent refinement mechanism).
6. `proposal.md:56`: Explains `buildCharacterPrompt` folds in GM description and freeform notes fenced as untrusted — consistent (prompt builder contract).
7. `proposal.md:58`: Describes `generate-character-panel.tsx` reserved `description` and `notes` inputs shown only when entity type lacks those schema fields — consistent (panel UI contract).
8. `proposal.md:59`: Tests mention unpinned story returning name/description/type and prompt fencing GM notes — consistent (test verification scope).
9. `proposal.md:70`: Failure behavior note stating form retains typed intent, notes, and pinned values on failure — consistent (error handling preserving user input).
10. `tasks.md:6`: Section header "2. Field description helper" — consistent (refers to `describeField` primitive description helper).
11. `tasks.md:9`: Task 2.2 test check for `describeField` producing a description for each primitive — consistent (primitive helper test).
12. `tasks.md:14`: Task 3.2 `buildCharacterPrompt` accepting `description` and `notes` args — consistent (prompt builder argument contract).
13. `tasks.md:15`: Task 3.3 test verifying GM notes and description are fenced, and empty field list asks for name/description/type — consistent (test verification).
14. `tasks.md:19`: Task 4.1 importing reserved keys `description` and `notes` from `base-fields.ts` — consistent (shared constant agreement).
15. `tasks.md:20`: Task 4.2 response schema including `description: string` — consistent (generation response shape).
16. `tasks.md:21`: Task 4.3 return signature returning `{ name, description, data, droppedFields }` — consistent (generation response shape).
17. `tasks.md:23`: Task 4.5 test verifying unpinned story returns name/description/type — consistent (unpinned test).
18. `tasks.md:28`: Task 5.2 action reading description/notes/pinned, reading schema form fields for schema-defined keys and panel reserved inputs otherwise — consistent (server action form parsing per rule).
19. `tasks.md:33`: Task 6.1 `generate-character-panel.tsx` description and freeform notes textareas only when entity type lacks that key — consistent (panel UI contract per rule).
20. `tasks.md:34`: Task 6.2 schema form alone renders/submits schema-defined keys with no second textarea, and panel reserved inputs shown and carried into data only when type lacks them — consistent (split two-sentence rule definition).
21. `tasks.md:36`: Task 6.4 single rule for reserved keys vs schema fields across unpinned/pinned — consistent (single-rule UI contract).
22. `tasks.md:37`: Task 6.5 form data parser carrying reserved keys only when entity type lacks them (in either form) — consistent (form data parser contract).
23. `tasks.md:46`: Task 8.1 documentation of freeform notes path into model — consistent (architecture documentation).
24. `spec.md:7`: Scenario step where GM enters a freeform description — consistent (scenario step).
25. `spec.md:20`: Scenario step where unpinned story returns name, description, type with freeform notes in data — consistent (unpinned scenario).
26. `spec.md:35`: Scenario step where form retains GM's typed intent, notes, and pinned values on malformed output — consistent (error recovery scenario).
27. `spec.md:42`: Requirement stating inputs provide freeform intent, but schema form alone renders/submits schema-defined keys with no second textarea — consistent (core requirement text).
28. `spec.md:44`: Scenario heading `#### Scenario: Notes steer the typed fields` — consistent (scenario title with 4 hashtags).
29. `spec.md:45`: Scenario step for GM writing freeform notes — consistent (scenario step).
30. `spec.md:46`: Scenario step where notes steer regenerated typed fields — consistent (scenario step).
31. `spec.md:48`: Scenario heading `#### Scenario: Notes are fenced as untrusted` — consistent (scenario title with 4 hashtags).
32. `spec.md:49`: Scenario step where GM description or notes text is placed into prompt — consistent (scenario step).
33. `spec.md:52`: Scenario heading `#### Scenario: Notes persist on the character` — consistent (scenario title with 4 hashtags).
34. `spec.md:53`: Scenario step where character with freeform notes is saved — consistent (scenario step).
35. `spec.md:54`: Scenario step stating notes stored under reserved key in `data`, stored once when schema defines the key — consistent (persistence scenario).

## Failed or skipped
None.

## Questions for the owner
None.
