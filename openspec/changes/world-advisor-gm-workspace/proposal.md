## Why

StoryForge already gives the Narrator, Gatekeeper, Validator, and Extractor
different universe-aware jobs, but a GM has no dedicated place to consult the
world between chapters. Questions about canon, continuity, open threads, or
future direction currently require starting a turn or manually assembling the
same context. A GM also needs a controlled way to record an intentional world
fact without pretending that a chapter happened.

This belongs to Phase 6 (Validation & Gatekeeping): it extends the existing GM
control surface and canon-exception discipline without changing the turn loop.

## What Changes

- Add a story-level World Advisor workspace reachable by members, with a
  question form that asks the story's configured `researcher` model for a
  universe-grounded answer.
- Assemble the advisor's prompt from the pinned canon compression, validation
  rules, entity state, world ledger, and recent chapter summaries/prose, with
  all user-authored material fenced as untrusted context.
- Let owners and GMs request a structured world-state edit from the advisor;
  edits require an explicit confirmation and are limited to an append-only
  world-ledger fact/open-thread patch, never silently rewriting a chapter or
  changing a pinned universe version.
- Record the applied editor, timestamp, question/reasoning, and before/after
  ledger values in an audit trail so the GM can understand and reverse an
  accidental edit.
- Add a World tab/link to the story dashboard and document the boundary
  between consultation, ledger edits, chapter revision, and canon-version
  changes.
- Add a shared role preamble for non-narrative local-model calls so the local
  model is explicitly told whether it is researching/advising, validating,
  extracting bookkeeping state, or summarizing the universe.

## Capabilities

### New Capabilities

- `world-advisor`: member-readable universe consultation and owner/GM-approved
  world-ledger edits outside chapter generation.

### Modified Capabilities

- `ai-gateway`: every configured local text role receives a role-specific
  identity preamble while preserving the caller's prompt and model routing.

## Impact

- New story-scoped persistence for advisor requests and ledger edit audit rows,
  with RLS through `story_members` and owner/GM write checks.
- New engine module for context assembly, structured advisor output, and safe
  ledger patch application; no genre- or universe-specific branch.
- New server actions and `/stories/[storyId]/world` UI.
- Uses the existing `researcher` role, spend guard, usage logging, model
  configuration, pinned-universe version, and Supabase JSONB/RLS patterns.

## Non-goals

- No automatic chapter generation, turn opening, or extraction from an advisor
  conversation.
- No in-place edits to immutable canon/universe versions; those remain a
  versioned publish workflow.
- No AI-authorized arbitrary SQL, schema changes, entity deletion, or silent
  chapter rewrites. Chapter prose continues through the existing GM editor.
- No persistent free-form chat transcript beyond the request/response audit
  needed for an approved ledger edit.
