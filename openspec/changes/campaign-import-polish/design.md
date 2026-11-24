## Context

Phase 8 importer polish: direct chapter inserts omit publication bookkeeping, narrow entity syntax drops named entries, whole-file rules are illegible, and Consistency filters out unevaluated chapters. Existing entity-history RPCs and story membership checks remain authoritative.

## Goals / Non-Goals

Goals: cover the six handoff problems deterministically and expose real-source coverage in the dry run. Non-goals are those in the proposal; no new persistence schema or paid calls.

## Decisions

1. Advance `current_turn` before each chapter insert so even a failed later replay cannot expose a colliding next number. Mark extraction `complete` only after that chapter's replay succeeds; leave memory defaults untouched. Database errors throw with context; no automatic retries or external calls.
2. Parse Markdown tokens to avoid interpreting fenced examples as entities or rule boundaries. Recognize named roster columns, bold bullet labels and explicit named headings while rejecting warning and section-note headings. Expand paired people and use collective-name/role vocabulary for faction overrides. Share source typing between the dry run and write path.
3. Preserve each rule section's Markdown heading in `check`, deriving its visible title from that heading rather than changing the persisted rule schema. Add root `canon-exceptions.md` as a separate optional input and split only numbered exception headings; never write suppression overrides. Include preamble context where applicable and retain user/block severity.
4. Group entities by type with Characters, Factions, Locations first, then other types alphabetically. Prioritize controlled characters; alphabetical ordering is the fallback for imported sheets without control assignments.
5. Use the existing import source ledger and transcript chapter numbers to label imported unevaluated chapters. Show all other unevaluated chapters distinctly from clean evaluated chapters. The current chapter parser does not extract Reality Check, so omit original adjudications.

## Risks / Trade-offs

- Heuristic entity discovery can include prose labels: constrain bullets to definition syntax, reject sentence-like labels, and test real-source inclusions/exclusions.
- Imports are not transactional: errors remain explicit, duplicate import guard remains unchanged, and completion flags are set only after successful replay.
- Markdown is untrusted: reuse the existing safe renderer with GFM table/list styling.
- No memory is generated: `memory_status` remains at its existing default, without queues or paid embedding.

## Migration Plan

No migration. Manager reviews and recreates the local story after Codex B review; this run changes files only. Revert only this task's edits to undo, preserving pre-existing changes.

## Open Questions

None.

## Model complexity and checkpoint

Carry forward proposal allocation: dispatched Codex Builder implements and tests; Codex B reviews; Claude Opus 5.5 manages decisions. No delegation or model call. Design complete; implement after specs/tasks validate. Escalate on migration, paid work, or unresolved scope decision.

Review fixes: share block-level private-content filtering across entity sheets, rules, canon and the source archive; report only safe removal metadata. Resolve explicit aliases and unique character prefixes across all reference files and list merges in the dry run.

## Owner decisions 2026-11-22
Ordinary imported sections warn; numbered canon exceptions block. Aggregate exclusion uses list-shaped names, same-type roster headings, and counted labels with inline enumerations. Faction headings with Member tables remain. Visibility is handled separately in gm-only-rule-visibility.

## Group 5 review corrections (2026-11-22)
Counted names, comma lists, slash names and plural labels alone are ambiguous, so retain them and list possible aggregates with source paths. Removal requires a same-type roster under a heading, or a literal enumeration whose same-type entries also exist as independent blocks. Named factions listing people remain. No campaign-name exceptions apply. The dry run preserves visibility, prints member/GM and severity counts, and includes each skipped block's source path and reason.
