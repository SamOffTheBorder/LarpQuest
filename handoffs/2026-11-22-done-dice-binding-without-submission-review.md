# Done note: dice binding without submission review

**By:** Codex, Reviewer (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-binding-without-submission.md`

## Result
Done: independent read-only review completed; the narrowly scoped migration is approved, with two nonblocking follow-ups below.

**Verdict: APPROVE**

## What was done
- Read the project/shared rules, Builder brief and done note, B2a blocker note, D5/D6, resolution spec, applied migration 020, proposed migration 021, and the relevant SQL tests/helpers.
- Independently compared the complete function definitions and ACL statements using a local Python text comparison; traced unattached binding requests through the RPC and table constraints.
- Wrote only this review note. This note records the review claim as completed; STATUS and the history log were not edited because the handoff expressly permits only the review note.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Exact function comparison | pass | `Exact expected function match: True`; only CREATE OR REPLACE and the three removed refusal lines differ. Full independent diff below. |
| Signature, execution properties and ACL | pass | Signature/parameter names, composite return type `dice_rolls`, `language plpgsql`, `security definer`, and `set search_path = public, pg_temp` match exactly. `ACL statements identical: True`. |
| No migration transaction wrapper or unrelated change | pass | `021 transaction control statements: []`; outside the function there are only explanatory comments and the identical revoke/grant. |
| Binding without submission | pass by reading | Key/tier/target/outcome pairing, role restrictions, open-turn requirement, bounds, actor limit, replay, insertion and event remain intact. Null submission passes lookup/index; no table constraint requires one. Objective nullability is qualified in N1. |
| D5/D6 attachment semantics | pass for scoped correction | Unattached binding objectives now work; distinct attached requests still DR409; same-key valid replay returns the original receipt. Later lock/revision/automatic-plan behavior is outside this migration. |
| Changed SQL cases | pass by reading, with N2 nit | Tests at 325–334 cover stored binding/null submission/objective, two rows on the same turn, and player DR403. Existing 319–320 preserve attached collisions. Raw insert at 453 isolates `dice_rolls_check_shape`. |
| Corrected lifecycle sentence | pass by reading | Spec line 49 matches 020's story CASCADE and nullable parent/actor SET NULL foreign keys, subject to the story-deletion exception explicitly stated there. |
| SQL execution, mutation runs and RLS execution | skipped | Handoff explicitly says to judge by reading and not run SQL. Manager/Builder evidence was read, not independently reproduced. |

### Independent function diff

```diff
--- 020 function
+++ 021 function
@@ -1,4 +1,4 @@
-create function record_dice_roll(
+create or replace function record_dice_roll(
   p_story_id uuid, p_actor_id uuid, p_turn_id uuid,
   p_request_key text, p_input_hash text,
   p_dice_count integer, p_dice_sides integer, p_constant integer,
@@ -93,9 +93,6 @@
      or p_resolution_model is not null or jsonb_array_length(p_modifiers) > 0 or p_modifier_total <> 0) then
     raise exception 'A roll without a check carries nothing but dice' using errcode = 'DR422';
   end if;
-  if p_binding and p_submission_id is null then
-    raise exception 'A binding check needs a submission' using errcode = 'DR422';
-  end if;
   if p_entity_id is not null then
     select * into ent from entities where id = p_entity_id and story_id = p_story_id;
     if not found then raise exception 'Entity is not in this story' using errcode = 'DR422'; end if;
```

### Answers to the review questions

1. CREATE OR REPLACE replaces the existing same-signature function without changing its owner or existing ACL. The repeated revokes remove execution for PUBLIC/anon/authenticated; the matching service_role grant restores/retains its execution. They neither create an overload nor expand client execution. Correct and harmless against the applied 020 baseline.
2. A new request locks its matching story/turn, requires current owner/GM membership for binding/configured checks, and requires an open turn. Binding with no key still fails the no-check rule. A key requires non-null tier, target and outcome; table checks constrain their shapes/ranges. SQL validates supplied arithmetic and bounded metadata; it does not compute grades or validate registry membership. Those remain trusted server responsibilities. Objective, if present, must trim to 1–200 characters (N1). The actor's GM/free count must be below 20. Existing same-key requests check actor/turn/hash and current membership before replay, before the status/limit checks; no fresh roll/event is generated. A demoted player cannot replay a configured/binding receipt. For null submission, `submission_id = p_submission_id` never matches; the unique index explicitly excludes null submissions (020:120–121). The unique-violation handler only maps actual unique violations to DR409. Neither insertion nor a table check assumes binding implies attachment. A player is rejected at 021:88–90.
3. This repairs the reported D5/D6 optional-submission contradiction. For a non-null submission the existing lookup still refuses another distinct binding request; the partial unique index backs it up. Distinct unattached requests may coexist, including the two different objectives in the new tests. The remaining explicit-objective gap is N1, predating this change. The RPC also permits nonbinding GM checks, as the existing test at 321–322 demonstrates; this migration does not implement the whole configured-check service contract.
4. Restoring the refusal would raise DR422 at the first new successful call (325); the second success call would independently also be rejected. The player case expects DR403 and would raise `EXPECTED DR403 BUT IT SUCCEEDED: player unattached binding` if allowed. It correctly continues to pass with the old refusal restored because role validation runs first; these cases test different properties. The first success case explicitly checks the stored row as well as the return. The second checks the count of both stored null-submission binding rows; N2 describes its weaker objective comparison. For the raw insert, `r_gmfree` has valid free-dice fields; overriding requested_via to gm and adding only check_key leaves null grade/tier/target, satisfying free/nocheck rules and violating only check_shape. `ri` verifies the actual constraint name.
5. 020:64/125/147 cascade dice rows with their story. Turn/entity/submission references use column-specific SET NULL at 97/99/101; event turn references at 156 do likewise. Account references at 90/129/152 use SET NULL. The corrected sentence accurately describes those FKs. If account deletion also deletes an owned story through existing application behavior, that story's receipts disappear under the stated story exception; account retention is not unconditional.
6. No unrelated or unsafe statement was found in 021. Approval concerns applying this exact correction locally; this review performed no database write or promotion.

## Failed or skipped
No executed comparison failed. No database commands, SQL tests, runtime mutations, builds, npm checks, network/model calls, deletes, commits or source edits were performed. Manager-reported passing SQL/RLS results and rollback state remain external evidence. Graphify was not run: no `graphify-out/graph.json` exists, and creating graph artifacts would violate the handoff's note-only write scope. No environment secret files were read.

## Questions for the owner
- No owner gate is pending for this scoped review. Manager should resolve the nonblocking follow-ups below in the service handoff or a separate scoped change before claiming the full D6 contract is implemented.

## Review
**Reviewer:** Codex (GPT-6), independent of migration author Claude Sonnet.

- **N1 — Medium, owner-decision; nonblocking for the exact migration.** `supabase/migrations/20261123000021_dice_binding_without_submission.sql:73` and `supabase/migrations/20261123000020_dice_resolution.sql:71`: SQL allows `p_objective = NULL` even for a binding configured check; `btrim(NULL)` is NULL and the table permits it. Root cause: objective validation is conditional on presence, and the no-check rule only forbids objective metadata on free rolls; neither requires it on configured checks. Thus “still needs an objective” is not enforced by this RPC. Replacing the objective argument in test 325 with NULL would traverse the function and table successfully by inspection. This is inherited behavior, not an extra change in 021. Recommended disposition: explicitly require and test a nonblank objective in B2a's server validation, alongside server-computed outcome/tier/target and binding=true for configured checks. If the Manager requires SQL to enforce presence too, assign a separate follow-up migration; do not silently expand this approved exact-diff patch. This review did not inspect or approve any concurrent service implementation.
- **N2 — Low, owner-decision; optional test hardening.** `supabase/tests/dice_resolution.sql:331`: `roll.objective <> 'Disarm the trap'` evaluates to NULL for a null objective, so with correct binding and null submission the IF does not fire. The two-row count also does not inspect the second objective. Root cause: nullable text compared with ordinary inequality inside a PL/pgSQL IF. Prefer `IS DISTINCT FROM`, as already used for the first objective, and optionally assert the second stored objective. Current tests still catch restoring the refusal and cannot silently lose both rows; this nit does not block 021.

## Next
Manager may apply migration 021 locally under the existing handoff authorization, then redispatch B2a with N1's explicit objective-validation responsibility. Route N2 as optional test hardening. No fix-now finding or scope expansion is required for this migration.
