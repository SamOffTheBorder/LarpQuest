# Done note: spec for image generation expansion

**By:** Codex, GPT-6 (Worker / spec author)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-spec-image-generation-expansion.md`

## Result

Done: created and validated the image-generation-expansion planning artifacts; implementation and independent review have not started.

## What was done

- Created `openspec/changes/image-generation-expansion/.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md` and five delta specs: `story-visual-assets`, `image-rendering-controls`, `chapter-image-placement`, `chapter-illustration`, `image-prompts`.
- Specified optional reference transport, conservative capability/pricing fallback, uploaded-first deterministic character selection, public-only context, sheet portraits, style data, place references, cover, paragraph anchors, member passage illustration and current/latest/share/export reads.
- Described new tables, existing column/JSON additions, same-story relations, RLS/grants, member roles, storage prefixes and short-expiry share signing. Covered operational retry/idempotency, rollback/edit retention, payer attribution, billed failures and unknown-billing reconciliation.
- Broke implementation into 32 unchecked tasks in six phases, 45–100 minutes each, including local SQL authorization/concurrency checks, app tests/builds, privacy fixtures and docs.
- Added a claim and marked the spec task complete/pending Manager review in `handoffs/STATUS.md`; appended this return to `handoffs/history/done-notes-log.md`. These are coordination-only writes required by shared rules/template. No unrelated claim or job state was changed.

### Clarifications / departures from the Manager direction

1. **Current queue behavior differs from the docs.** Root evidence: `chapter-illustration.ts` queues a row then awaits `generateChapterImage` inline, with no separate renderer claim. Spec adds a real independently claimed render queue; it does not pretend one already exists.
2. **Minimum budget/queue safety moves into A.** The Manager asks for mergeable A–F but places budget UI in E. Allowing B/D to activate before minimum admission would create new spend paths without controls. A contains minimum reservation/accounting/queue safety; E retains the full settings, rate/slot admission, on-demand feature and default-on activation. New automated triggers remain disabled until E. Existing text spend semantics are explicitly unchanged, including their documented concurrency limitation.
3. **Public-only digest input needs sibling coordination.** The existing prompt builder serializes full entity.data and supplies raw chapter prose. A digest that also sees GM secrets cannot safely produce public art simply by instruction. Spec requires a safe image input path/fallback and records Manager reconciliation as an implementation dependency, without redefining the sibling's role split/merge.
4. **References require an eligibility decision.** Member-readable uploads can still depict hidden information. Legacy uploads remain stored/readable under existing upload rules but default ineligible for renderer input until explicitly confirmed fictional/public. Generated art derives from public input. Upload itself still makes no model call under this capability.
5. **Capability/price evidence stays unverified.** No free catalog, web verification or model/image request was performed in this dispatch. Unknown models cannot dispatch until a conservative pricing bound exists; research-table token arithmetic is labeled illustrative, not a confirmed per-image quote. Keep the existing resolved renderer until the sibling's owner-reviewed model choice.
6. **PC counting is schema data.** Use visual-role metadata plus active controlled entities, not a literal entity type-name branch. Older unannotated schemas fall back to public prose and explicit owner cap override; no shared pinned universe is silently rewritten.

These are design decisions for Manager review, not code fixes. No application bug was changed in this run.

## Checks

| Check (from the handoff) | Result | Output or evidence |
| --- | --- | --- |
| OpenSpec validation | pass | `npx openspec validate image-generation-expansion` exited 0: `Change 'image-generation-expansion' is valid` |
| Planning completeness | pass | `npx openspec status --change image-generation-expansion --json` exited 0; `isComplete: true`; proposal, design, specs, tasks all `done`; next step: `All planning artifacts are complete; review tasks before implementation.` |
| RLS/bucket descriptions | pass | design.md decision 4 contains table/column/JSON and storage policy matrices, including story_members checks, narrower writes, same-story validation, private references and token-authorized sharing |
| Publication and pre-spend refusal scenarios | pass | image-rendering-controls: `Publication never waits on images`, `Budget exhausted before spending`, `Concurrent final allowance`, `User cap is lower than story allowance` |
| Generic style behavior | pass | style presets/capabilities are data; no proposed engine conditional on genre, universe or media type; neutral new-story and legacy manga mapping specified |
| Task paths | pass | Inline read-only Python audit: `Task path references: 112; explicitly new references: 51; unmarked missing: 0` |
| Requirement/scenario syntax | pass | Same audit: `Requirements: 22; scenarios: 60; structural errors: 0` (normative verbs and exactly four-hash scenarios checked) |
| Task size/completion state | pass | Same audit: `Implementation tasks: 32; maximum estimate: 100 minutes; all unchecked` |
| App/typecheck/build/SQL tests | skipped | Spec-only dispatch; no implementation or database commands authorized |
| Independent review | skipped | Author performed structural validation only; Manager/different reviewer must assess design and acceptance |

Exact validation output:

```text
Change 'image-generation-expansion' is valid
```

## Failed or skipped

- No failing acceptance check. One exploratory search included a nonexistent guessed file, `apps/web/src/lib/engine/rollback.ts`, and printed `rg: apps/web/src/lib/engine/rollback.ts: The system cannot find the file specified. (os error 2)`. Follow-up located rollback and edit in `apps/web/src/lib/engine/chapters.ts`; tasks name the existing file. A guessed cron file read was suppressed with `-ErrorAction SilentlyContinue`; subsequent inventory found the existing worker routes/auth/drain pattern. Neither guessed path appears as an existing task path.
- App tests, builds, SQL execution, browser walkthrough, provider requests, paid generation, current model price/capability checks and independent design review were not run. No application code, migrations, other OpenSpec changes, campaign files or .env files were edited. No deletion, commit, deployment or live write occurred.
- Current repository already has substantial unrelated modified/untracked work; it was left in place. No clean-working-tree claim is made.

## Questions for the owner

- Confirm proposed $5/story/month image sub-budget, cap default active PCs + 2 (maximum/override 20), and new-story illustration on while existing settings remain unchanged.
- Confirm neutral default style for new stories, legacy manga retention, automatic cover on premise approval, and starting-cast portraits opt-in/off.
- Confirm any member may request portrait/place/passage art, with 10/user/hour and 30/story/hour ceilings; owner/GM retains settings, cover and retry control.
- Choose the renderer through the sibling bake-off before changing model defaults. Newer candidate pricing/reference capacity remains unverified. Proposal includes output-only historical estimates ($0.273 per seven-image chapter for current model, $0.238 for reported flash-lite 1K) and explicitly hypothetical token calculations for other candidates, excluding input/setup/failure cost.

No answer was required to finish this spec; these are recommended defaults awaiting review, not owner approvals or spending authorization.

## Review

**Reviewer:** Pending — Manager Claude Opus 5.5 or another agent/model different from this author.
- No review verdict issued by the author. Manager should specifically review digest privilege isolation, early safety staging, PC metadata fallback, budget reservation complexity and hosting execution budget. A 120-second image timeout cannot silently inherit the current 45-second text drain assumptions; implementation task 1.7 calls this out before activation.

## Next

Manager reviews the artifacts and resolves the public-only image boundary with the sibling model-tiers/digest change, then dispatches Phase A only when that dependency and review are satisfied. Keep all implementation tasks unchecked until actually completed; no automatic apply, paid bake-off, promotion or live migration follows this note.
