## 1. Persistence and authorization

- [x] 1.1 Add a migration for `world_advisor_requests`, member-readable RLS, owner/GM write policy, indexes, and the atomic `apply_world_advisor_edit` RPC.
- [x] 1.2 Extend Supabase database types for the advisor request table and RPC result.
- [x] 1.3 Add engine persistence helpers to list requests, insert a validated answer, and apply one pending patch with owner/GM authorization.

## 2. Advisor context and model contract

- [x] 2.1 Add Zod schemas for advisor answers, grounding labels, and bounded top-level ledger operations.
- [x] 2.2 Implement pinned-story context assembly using canon compression, validation rules, active entities, world ledger, and recent chapters with untrusted fencing.
- [x] 2.3 Implement the `researcher`-role structured advisor call with story API key, spend guard, usage logging, retry/failure handling, and audit-row persistence.
- [x] 2.4 Add local-model role identity preambles in the gateway and tests proving narrator/bookkeeper/researcher framing and remote prompt compatibility.

## 3. World page and GM workflow

- [x] 3.1 Add World page server actions for asking a question and applying a proposed ledger patch.
- [x] 3.2 Add the World Advisor panel showing answers, grounding, patch operations, apply confirmation, and errors.
- [x] 3.3 Add the World link to the story dashboard and restrict the apply control to owner/GM while keeping answers member-readable.
- [x] 3.4 Add unit tests for member visibility, GM-only apply, duplicate apply rejection, invalid patches, and non-destructive model failures.

## 4. Documentation and verification

- [x] 4.1 Document the World workspace, ledger-edit boundary, audit behavior, and local role contextualization.
- [x] 4.2 Run web tests, typecheck, build, and OpenSpec validation; update task status with the results.
