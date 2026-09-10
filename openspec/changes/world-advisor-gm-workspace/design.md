## Context

The story page already exposes chapters, entities, rules, consistency reports,
and GM chapter editing, while `assembleContext` and universe-version helpers
already know how to render trusted story state. There is no non-turn model
conversation path and no safe way to write a world fact between chapters.

The change must preserve the core thesis: the ledger is durable state, prose is
not. It also must not mutate an immutable pinned universe version. The advisor
therefore answers from the same pinned context as a turn, but an approved edit
is a small, auditable patch to the story's `world_ledger` only.

## Goals / Non-Goals

**Goals:**

- Give every story member a World page for canon/continuity questions.
- Use the story's configured `researcher` role, spend guard, usage log, and
  story API key.
- Return a Zod-validated answer plus an optional proposed ledger patch.
- Require owner/GM confirmation before applying a patch, and record an audit
  row with before/after values.
- Make local text models receive a stable role identity preamble on every
  gateway path.

**Non-Goals:**

- Editing an immutable universe version or validation-rule pack in place.
- Arbitrary entity, chapter, schema, SQL, or model-config edits from model
  output.
- A streaming chat transcript, realtime chat, or automatic chapter generation.

## Decisions

### D1. One structured request row, not an open-ended chat log

Add `world_advisor_requests` with the question, answer, optional proposed
patch, status, and optional before/after ledger snapshots. This is enough to
render recent advisor work and to make an approval auditable without retaining
an unbounded transcript. The row is story-scoped and receives member RLS;
owner/GM-only application is enforced in the engine as well as the server
action.

### D2. Ledger patches are top-level, typed operations

The advisor schema returns at most ten `{op, key, value}` operations. Keys are
non-empty, bounded strings; `set` replaces one top-level JSON value and
`remove` deletes one top-level key. The engine rejects duplicate operations,
applies a copy-on-write merge, and never accepts a database column, SQL, or
entity identifier as an instruction. This is deliberately narrower than a
general JSON Patch so a GM can understand exactly what will change.

### D3. Context uses existing pinned state and fences user material

The advisor prompt includes story title, pinned universe's compressed canon,
validation rules, active entities, world ledger, and the five most recent
chapters (bounded prose). All database/model/user-authored text is rendered via
`untrustedSections`; the system prompt says it is an advisor, not the narrator,
and must say when the source is silent or contradictory. No genre or universe
conditional is introduced.

### D4. Ask and apply are separate operations

`askWorldAdvisor` creates a pending/answered row after a successful structured
call. A member can read the answer; only owner/GM can call
`applyWorldAdvisorEdit(requestId)`. Applying requires status `answered` and a
non-empty patch, snapshots the ledger, updates `stories.world_ledger`, then
marks the request applied. A second apply is rejected. Failures leave the
request answer intact and the ledger unchanged.

### D5. Local-role identity is injected at the gateway boundary

`contextualizeSystemPrompt(role, model, prompt)` prepends a short role-specific
identity only for `ollama/...` models. The caller's universe context remains in
the caller's prompt; the gateway does not guess genre or inject stale state.
This covers narrator (storyteller), extractor (bookkeeper), researcher/world
advisor (universe scholar), validator (continuity auditor), summarizer
(archivist), gatekeeper (referee), and the remaining roles without changing
the routing contract.

### D6. Failure behavior

- Member lookup or malformed question: no model call and a user-facing error.
- Transport/auth/budget failure: no request row is written; the error is
  returned and usage logging follows the existing gateway contract.
- Invalid structured output after the gateway retry: the request is stored as
  `failed` with a generic failure message and no editable patch; it never
  mutates state.
- Missing universe version or empty canon: answer from the available ledger,
  entities, and chapters, explicitly noting missing evidence.
- Concurrent or repeated apply: only an `answered` request may apply; the
  operation is rejected rather than silently overwriting a newer ledger.

## Risks / Trade-offs

- **A model can still hallucinate:** the answer carries a grounding label and
  the prompt requires uncertainty; only a GM-approved, narrow patch can persist.
- **Two writes can be interrupted:** the engine writes the ledger and audit row
  in a single Postgres RPC (`apply_world_advisor_edit`) so a successful apply is
  atomic. The RPC checks the acting user's owner/GM membership and request
  status.
- **Ledger top-level keys are coarse:** nested edits are intentionally deferred;
  future schema-aware tools can add a separate capability without widening this
  safety boundary.
- **Local-model quality remains model-dependent:** role identity improves task
  framing but does not remove a small model's capacity ceiling.

## Migration Plan

1. Add `world_advisor_requests`, indexes, RLS, and the atomic apply RPC.
2. Add role preambles in `roles.ts`/`gateway.ts`.
3. Add the world-advisor engine, server actions, page, panel, and story link.
4. Add unit tests for patch validation/application, prompt fencing, role
   preambles, authorization, and failure states.
5. Deploy migration before the UI; rollback is additive (disable the link and
   retain audit rows). No existing story or chapter is rewritten.

## Open Questions

- A later change may add explicit versioned universe editing. This change keeps
  canon edits out of the live story ledger so pinned-version guarantees remain
  intact.
