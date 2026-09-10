## Context

The story page has each chapter's prose, but no compact view of the durable entity state that the chapter sits on. `chapters.entity_ids` currently records every active entity supplied to the narrator, so it cannot by itself identify the entities that were actually relevant; completed extraction instead records precise chapter-linked state changes in `entity_history`.

Generation is streamed over SSE, but the browser only receives prose chunks, and `chapters` does not record how long a successful generation took. The existing `campaign-chapter-format` change is intended to add canon-bible enrichment, but the current importer still accepts only transcript and character-sheet content; `run-import.ts` reads no rule files and `importCampaign` passes no canon bible or validation rules to `createUniverse`. NarutoLarp has four rule files, including the currently omitted `rules/chakra-tracking.md`.

Finally, the schema-backed entities page maps every entity type to an independently visible creation form. It is correct but visually noisy as schemas grow.

Constraints: entity state remains the source of truth; no genre, universe, or media conditional; publish-before-extract remains intact; model calls retain their existing roles and Zod parsing; and all new persisted state must be covered by existing story-member RLS.

## Goals / Non-Goals

**Goals:**

- Make the latest durable character/entity state accessible at the top of each generated chapter without putting a second status system in prose.
- Give a person watching a generation an honest elapsed timer and a clearly advisory ETA, and retain a successful generation's total duration.
- Make the imported NarutoLarp universe demonstrably contain every campaign rule file in its canon input and validator rule pack.
- Keep entity creation schema-driven while placing type-specific forms behind a single compact control.

**Non-Goals:**

- No direct editing of entity state from Quick Status and no historical state reconstruction per chapter.
- No attempt to make an ETA a billing, timeout, or scheduling guarantee.
- No model call, heuristic language extraction, or universe-specific engine branch for campaign import.
- No auto-reimport of a populated story, change to import ownership, or change to entity-create authorization.

## Decisions

### D1. Quick Status is a collapsed client disclosure over the current structured state

`listChapters` will return `entity_ids` and the story page will derive a chapter's quick-status rows from the existing entity list. Every active entity controlled by a story member is included first (the NarutoLarp five PCs), followed by any active entity whose state was changed for that chapter, found through a batched `entity_history` read keyed by chapter id. Duplicates are removed and the result is ordered deterministically.

The reusable client component is rendered immediately above the prose in every chapter card but starts closed on each component mount/server refresh. Its button is the only way to reveal the structured rows; generation or a refreshed/retried card therefore never silently leaves it expanded. It will show the entity name, lifecycle status, and a compact, schema-derived set of non-empty data values. The renderer dispatches only on the bounded schema field vocabulary and never field names or a universe id. An unpinned story falls back to its opaque entity data rather than losing status information.

*Alternative considered:* asking the narrator to write a Quick Status section in every chapter. Rejected: prose is disposable and the model can omit or contradict it; Quick Status must read durable state.

*Alternative considered:* using `chapters.entity_ids` as the relevance list. Rejected: it currently holds every active prompt-context entity, not actual chapter relevance.

### D2. Timers are client-side for live feedback; completed duration is a best-effort diagnostic field

The generation SSE protocol gains a `started` event before the narrator call and a `done` event containing the completed duration. `TurnPanel` starts an interval from that event, renders elapsed time, and computes a labelled estimate from the story's recent completed generation durations. If no history exists, it starts with a documented conservative baseline and revises the estimate after enough streamed prose is observed. It never treats an estimate as a timeout.

Add nullable `chapters.generation_duration_ms bigint`. The turn orchestrator measures a successful attempt from the beginning of narrator generation through successful publication, then writes the duration to the just-published row using the server-side client. This post-publication diagnostic write is best effort: a failure is logged but cannot undo, delay, or mark the chapter failed. Existing `chapters` RLS already limits reads/writes through `story_members`; the new column inherits those policies, and no browser mutation endpoint is added.

*Alternative considered:* saving a timer tick or progress percentage to the database. Rejected: it would create noisy write traffic and a false notion of deterministic model progress. SSE plus a final duration is enough.

*Alternative considered:* extending `publish_chapter`'s signature. Rejected: the function has several additive migrations and is on the critical publication path. A best-effort update after the successful transaction preserves publication-before-extraction and lowers migration risk.

### D3. Campaign import receives a complete, deterministic rules corpus

`CampaignFolderContents` gains `ruleFiles: Record<string, string>`, keyed by normalized relative path. The CLI recursively reads every `.md` file below `<campaign>/rules`, sorts the paths, and fails before creating a story when that required corpus cannot be read. This makes a missing or unreadable rule file visible instead of silently producing a partial import.

`universe-builder.ts` receives the complete map and constructs a canon-bible object whose `ruleFiles` preserves each path and original contents. Its validation-rule builder emits one stable, `source: 'user'`, block-severity rule per imported rule file; each rule's check names its source path and contains the source text, so the validator receives every rule rather than a lossy NLP interpretation. The import passes both outputs to `createUniverse`, with a `rules_only` context policy so the existing compressed rule representation is available in turn context. The already-existing `summarizer` calls in `createUniverse` are retained; they name the `summarizer` role, parse with their existing Zod schemas, and write usage rows. The importer itself remains AI-free.

*Alternative considered:* adding a Naruto-only parser with a manually selected list of rules. Rejected: it would repeat the omission that caused this work and make new campaign rule files invisible.

*Alternative considered:* generating atomic rules with an LLM. Rejected: importing must be deterministic and reviewable; model compression already occurs in the existing universe-version path.

### D4. One entity-create trigger chooses a type before rendering the existing form

The entities page will replace its mapped forms with an `EntityCreateDisclosure`. It presents one `New entity` button/dropdown listing the entity types from the pinned schema. Selecting a type renders that type's existing `NewSchemaEntityForm`; selecting another type swaps the form and resets its action state. An unpinned story continues to show its single freeform `NewEntityForm`, placed behind the same compact trigger.

The schema itself remains the sole source of type labels and fields; the server action stays bound to the selected schema type and retains all existing validation and authorization.

*Alternative considered:* a modal that contains all forms. Rejected: it adds focus-management complexity without improving the dynamic-schema contract; a disclosure keeps the normal server-action form lifecycle.

## Risks / Trade-offs

- [The current entity state may have moved beyond an older chapter] → Quick Status explicitly reflects current durable state; it does not claim to be a historical snapshot. Chapter-linked diffs identify additional relevant entities once extraction completes.
- [ETA varies by model, prompt size, and validation retries] → it is labelled “Estimated,” drawn from the same story's recent runs where possible, and never controls a timeout or retry.
- [A completed-duration write fails after publication] → log the diagnostic failure and retain the published chapter; the next run still has a live timer.
- [One whole-file validation rule can be long] → the corpus is only the campaign's explicitly supplied rules directory and is passed as data to the existing validator; imported path and content remain inspectable rather than omitted.
- [A campaign has no rules directory] → fail the import before any persistent writes and report the missing source path.

## Migration Plan

1. Add `supabase/migrations/20260906000001_chapter_generation_duration.sql` with nullable `chapters.generation_duration_ms`; no new table or policy is necessary because `chapters` already has RLS gated through `story_members`.
2. Regenerate or carefully update `database.types.ts`; extend chapter reads, engine types, turn publication diagnostics, SSE events, and story UI.
3. Add the quick-status query/rendering and tests; status reads use the viewer's existing story-member authorization.
4. Extend campaign input, CLI rules discovery, deterministic canon/rule builders, and tests; verify all four NarutoLarp rule paths are present in the importer input and version data.
5. Replace the entity-form mapping with the disclosure, preserving server actions, and update documentation.
6. Run Supabase RLS coverage/advisors after the migration, web tests/typecheck/build, docs build, and `openspec validate`.
7. **Rollback:** remove the UI and engine reads; the nullable duration column can remain harmlessly or be removed in a follow-up migration. No rule or entity state is mutated by these surfaces; a failed import creates nothing.

## Open Questions

- Whether the Quick Status disclosure should remember a manual open state within a single browser session is deliberately deferred; the requested default is closed for each generated/refreshed chapter.
