# Done note: creator role, plugins, viewer links and Twitch polls

**By:** Codex B, Reviewer/spec-author lane (runtime model identifier not exposed)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-spec-creator-role-twitch-polls.md`

## Result
Done: created and validated the implementation-ready planning artifacts for `creator-mode-and-viewer-polls`; implementation and independent Manager review remain pending.

## What was done
- Scaffolded `.openspec.yaml`, wrote `proposal.md`, `design.md`, `tasks.md`, and five delta specifications under `openspec/changes/creator-mode-and-viewer-polls/`: creator-plugins, creator-viewer-links, creator-viewer-polls, creator-stream-overlay, creator-twitch-integration.
- Specified A account capability/registry/settings, B viewer links/site polls/panel/OBS, C optional OAuth/native/chat/EventSub. All 48 implementation tasks are estimated 30–105 minutes, name files, and include SQL/RLS, real concurrency, unit, build, docs and walkthrough verification work.
- Described all 12 new tables, creating-migration RLS, account/member/service authorization, token/session constraints, safe public projections, and existing submission idempotency/locking changes. No new code, migration, env file, database operation, commit, deployment, deletion or paid call was performed.
- Recorded a claim/completion in `handoffs/STATUS.md` and appended the required entry to `handoffs/history/done-notes-log.md`. These are workflow bookkeeping required by the shared rules; unrelated concurrent work was left untouched.
- Recorded model-complexity recommendations and resumable checkpoint in proposal/design. Model availability/plan entitlements were not invented or externally verified; no subagent or model switch was used.

### Adjustments and evidence for the Manager
- **Native Twitch attribution:** native aggregate events cannot establish which individuals joined a creator link. Strict linked-viewer mode therefore uses on-site votes or attributed chat; native is disabled by default and available only as explicitly acknowledged channel-audience advisory polling. Provider details remain candidate contracts until task 5.1 verifies current documentation. This is the main owner-decision issue, not a claim that native solves strict audience attribution.
- **Pre-publication moderation:** current `apps/web/src/lib/moderation/moderate.ts` moderates at turn lock and degrades structured-output exhaustion to flag. That cannot prevent unsafe poll text already reaching a stream. The added pre-publication operation reuses the implemented moderator role, model_config, moderationResultSchema, gateway, budget, fencing and usage accounting, but requires a nondegraded pass before public/provider display. No new AI role or option-drafting call.
- **Submission races and failed turns:** `apps/web/src/lib/engine/turns.ts:431` currently accepts open and failed turns and has no poll idempotency. The planned additive poll-origin RPC serializes with lockTurn's existing guarded row UPDATE, commits acceptance and insertion together and accepts new poll submissions only while open. Ordinary non-poll failed-turn behavior remains unchanged.
- **GM-note serialization:** `apps/web/src/lib/engine/share-links.ts:212` returns raw chapter prose; the existing share page hides notes through ChapterProse rendering. New viewer DTOs must clean notes before serialization, not assume the existing service projection is already sanitized. No existing sharing code was changed.
- **Optional features deliberately omitted:** model-drafted options, auto-submit and overlay dice are excluded. Winners require explicit confirmation/edit; ties/empty results require manual choice.
- **Identity rotation:** rotating/revoking an audience link atomically cancels nonterminal audience polls to prevent a new token generation from creating another eligible identity in an ongoing election. Closed counts remain intact.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npx openspec validate creator-mode-and-viewer-polls` | pass | Exit 0: `Change 'creator-mode-and-viewer-polls' is valid` |
| CLI planning completion | pass | `npx --no-install openspec status --change creator-mode-and-viewer-polls --json`: `isComplete: true`; proposal/design/specs/tasks all `done`; next step: `All planning artifacts are complete; review tasks before implementation.` |
| New-table RLS inventory | pass (spec completeness) | `New tables in RLS inventory: 12`; design D2 describes each table's account/story gating, restricted service authority and client policies. Actual SQL enforcement awaits implementation/tests. |
| No genre/universe/media or external plugin-slug branching introduced | pass (spec inspection) | Registry-only resolution is normative in creator-plugins; tasks 1.4/6.6 cover structural check and adapter registration. No application code was written. |
| Every named added model operation has role/schema/usage | pass (spec inspection) | Only moderatePollText is added: existing moderator role, story model_config, moderationResultSchema, billed-attempt usage_log, one parse retry, fenced inputs, typed error. Ordinary downstream calls unchanged. |
| Task paths exist or marked new | pass | `Task paths: 117 checked; 0 unmarked missing` (also independently counted during task-format audit). |
| Requirement/scenario format | pass | `Requirements: 22; scenarios: 42; format errors: 0` (every requirement has SHALL/MUST and a four-hash scenario). |
| Task duration bound | pass | `Estimated tasks: 48; tasks at or above two hours: 0` |
| Changed-scope inspection | pass | This run wrote only the new change directory, this note and required STATUS/history bookkeeping. Existing and concurrently appearing app/docs changes were not authored or altered by this run. |

Exact final validation output:

```text
Change 'creator-mode-and-viewer-polls' is valid
```

## Failed or skipped
- No acceptance check failed. App unit tests, typecheck, builds, browser walkthrough, migrations, database/RLS execution and live Twitch tests were skipped because this dispatch is spec-only; no implementation exists to test.
- Current Twitch documentation was not fetched, per the handoff's offline planning direction. Every candidate endpoint/scope/event/token type is explicitly listed and blocked on task 5.1 verification before C implementation. No provider compatibility is claimed.
- Independent review is pending with the Manager. This note is a spec-author return, not self-approval of implementation.
- Three exploratory reads used nonexistent guessed paths and produced PowerShell ObjectNotFound/PathNotFound output: `Cannot find path '...\apps\web\src\lib\engine\sharing.ts' because it does not exist.`, the same message for `engine\schemas.ts`, and the same for `engine\types.ts`. Follow-up rg located `engine/share-links.ts`; submission schemas/types are in `engine/turns.ts`. No missing file is referenced as existing in tasks.
- Some combined source reads exceeded the output limit and reported `Warning: truncated output`; targeted follow-up reads retrieved the relevant integration contracts. Git inspection reported existing LF-to-CRLF conversion warnings; no conversion or git write was requested.
- Graphify graph generation was skipped: no existing graph and it would write beyond the scoped change. Direct source inspection was used. No external research or paid call was performed.

## Questions for the owner
All recommendations are documented in proposal.md; these are not cleared gates or claimed approvals. A/B can be handed off on recommended defaults after Manager review.

- Accept self-service creator opt-in? Default yes, retaining ordinary story role and requiring owner/GM story-plugin/broadcast consent.
- Accept anonymous signed browser identity as default, with honest cookie/device limitations? Alternatives are account sign-in and verified Twitch identity in C.
- Accept per-creator/story nonexclusive audience attribution? Joining another creator does not move votes; no public roster.
- Accept explicit creator confirmation, manual tie/empty selection, and one authoritative vote source per poll? Auto-submit and combined-source totals are deferred.
- Accept poll-only viewer pages by default, with chapters only through owner/GM-approved share links, and 30-day identity anonymization retaining totals/history?
- **Native Twitch:** accept a clearly labelled channel-audience advisory exception, separately acknowledged by creator and owner/GM, or require linked viewers exclusively and ship only site/chat transports? Recommended default is strict site/chat, native disabled until acknowledged. A/B do not depend on this answer.
- For C, owner must register the Twitch app and provide environment credentials/test channel; no real credentials belong in this note.

## Review
**Reviewer:** Pending Manager (Claude Opus 5.5), a different agent from the spec author.
- No independent findings recorded yet. Manager should review the native audience exception, service-only RLS authority, atomic submit/lock contract and pre-publication moderation before dispatch. Owner-decision recommendations are centralized in proposal.md; no gate was cleared here.

## Next
Manager reviews the five specs/design and defaults, then writes a separate Builder handoff for phase A on a safe branch/copy. B follows A review; C starts with provider documentation verification and remains optional. Do not treat complete OpenSpec artifacts or this done verdict as implementation/promotion approval. On model switch, read CLI status, handoff, CLAUDE.md and existing artifacts and continue rather than regenerating completed work.

## Revision 2 — Manager-directed scope cut (2026-11-22)

**Result: done; revised artifacts validate.** This section and the revised change supersede the original table counts, implementation plan, pre-moderation/retention/sharing decisions and outstanding questions above. Read `handoffs/2026-11-22-done-review-spec-creator-mode.md` in full and applied the Manager's binding revision decisions. Independent re-review remains pending; no implementation approval is claimed.

### Size and changed files

- First release is A/B together: **3 new tables**, **3 columns on existing tables**, **20 tasks**. Tables: creator_viewer_links (both token hashes), creator_polls, creator_poll_votes. Columns: profiles.creator_enabled, story_members.creator_settings, submissions.source_creator_poll_id. The review's shorthand “2 columns” omitted the profile capability; the Manager explicitly requires all three, which this revision follows.
- Optional phase C: **1 additional table**, creator_twitch_accounts, and **7 tasks**. Total plan: **4 new tables, 27 tasks**, down from 12 tables/48 tasks. No event or subscription tables are needed; minimal native-event/subscription metadata goes on poll/account rows.
- Rewrote proposal/design/tasks and the five existing capability deltas; added `specs/turn-loop/spec.md` with complete modified submission/lock requirements. `.openspec.yaml` remains unchanged. Only change artifacts and this done note were written; no STATUS/history bookkeeping this round, as requested. No app code, env files, migrations or external systems were changed.

### Changes by review finding

| Finding | Revision |
| --- | --- |
| 1 — Gatekeeper bypass | Poll confirmation stores confirmed content in both content and proposals.text, with take_as_fact=false. Added an explicit Gatekeeper-inclusion scenario and proposal-submission test task. Editing the draft before insertion updates both values together. |
| 2 — insertion race/provenance/reopen | One insert_submission_if_open RPC covers ordinary actions, poll actions, deadline placeholders and continuation copies. All serialize with turn status transitions; poll source is unique, acceptance atomic, and application plus DB prevent post-creation edits even by owner/GM. Added accepted/unaccepted block-reopen scenarios and SQL race checks. |
| 3 — overbuild | Capability/member JSON replaces two tables; combined link row replaces separate overlay storage; exactly four poll states with lazy close. Dropped first-slice worker, viewers/event ledger, retention automation, cascade cancellation and concurrency driver. Each requested dropped item has a one-line safe-deferral rationale in proposal Deferred. |
| 4 — public exposure | Explicit shared DTO keys are title, options [{id,text}], tallies [{optionId,count}], status; no chapter title/prose or private loader. Added exact nested-key and private-sentinel tests. Viewer bodies contain option IDs only; no viewer free text reaches a model. |
| 5 — weak anonymous identity | Anonymous is labelled casual-repeat protection only; per-creator/story requireSignIn toggle is included in A/B and snapshotted on open. Sign-in means one account per ballot, not proof of one human. Stable scoped digest excludes token generation, so rotation does not issue another vote to a retained identity. Default remains in Owner decisions. |
| 6 — module divergence | Extend the existing RateLimitedAction/POLICIES/helper with explicit failClosed=false for existing/A/B policies; retain DB-error fail-open, fixed-window limits and 429/Retry-After. Removed pre-publication model moderation. Existing lock moderation, including degraded flag and block/reopen behavior, remains unchanged. Public creator text is explicitly unscreened before stream display. |
| 7 — Twitch scope | C is account linking plus opt-in native whole-channel advisory polls, clearly not limited to linked viewers. Chat voting and viewer Twitch login are deferred; no bot/chat scopes/events remain. |
| 8 — provider contract | Corrected candidate title/choice limits to 60/25 with reject rather than truncation, 2–5 choices, 15–1800s; specified TERMINATED versus ARCHIVED, poll v1 read-or-manage grant (request manage), deprecated Bits handling, no assumed PKCE, hourly token validation, exact signature material and existing encryptSecret/decryptSecret reuse in a service-only table. C task 5.1 verifies every contract against current official docs before any C code. None of these candidates is presented as newly verified. |
| 9 — consistency | Spectators see no button; four registered plugins versus “all plugins” is an Owner decision. Removed model-complexity material from revised artifacts. No rotation cascade/UI cancellation warning remains. Ordinary/poll insertion both preserve current open-or-failed behavior despite the RPC name. Explicitly distinguished SHA-256 new-token storage from existing raw share-link tokens. |

Source inspection also found `deadlines.ts` placeholder inserts and `continue_fight_turn` SQL copies. Covering them is necessary to satisfy “every submission path”, not extra feature scope. Continuation is system initiated: its trusted transaction opens successor internally, copies through the RPC and locks before commit, with no interactive creator/GM required. Copied continuation rows preserve action/proposal text but do not reuse the unique poll acceptance key; the original accepted poll row stays immutable.

### Binding decisions, implications and remaining owner choices

I do not disagree with the binding scope decisions. Two practical limits are explicit: anonymous cookies cannot establish human uniqueness, and sign-in establishes accounts rather than humans. No promised 30-day anonymisation remains. Unscreened creator-published options can appear on stream before lock moderation; this is the accepted deferral, not a claim that downstream moderation screens the overlay.

An immutable poll action that repeatedly receives a moderation block remains unchanged and the turn remains reopened/blocked. The spec adds no hidden edit, withdrawal or override escape; UI/tests must report this outcome. If existing story-policy controls cannot resolve it, remediation needs a separately scoped follow-up rather than violating immutability.

Remaining Owner decisions are the revised proposal defaults: anonymous versus require-sign-in, self-opt-in capability, the registered-plugin interpretation of “all plugins”, whether later public-text screening is wanted, explicit confirmed submission, and opt-in whole-channel Twitch. Owner app/credentials/eligible test channel and the hourly validation schedule are C prerequisites. Chat and strict Twitch viewer attribution are no longer pending first-slice decisions.

### Checks and real output

Final `npx openspec validate creator-mode-and-viewer-polls` **exit 0**:

```text
Change 'creator-mode-and-viewer-polls' is valid
```

Artifact audit **exit 0**:

```text
Task paths: 80; unmarked missing: 0
Tasks: 27; max estimate: 105m
Requirements: 19; scenarios: 40; format errors: 0
```

The first revision validation **failed** with `No delta sections found. Add headers such as "## ADDED Requirements" or move non-delta notes outside specs/.` for each of the five rewritten creator specs. Root cause: Windows PowerShell Set-Content -Encoding utf8 prepended a BOM that prevented OpenSpec recognizing the first delta header. Re-encoded only this change's Markdown as UTF-8 without BOM, then reran validation successfully; a second final run after design clarifications also exited 0. This was an artifact-encoding correction, not an application fix.

Application/unit/build/SQL/RLS/browser/live-Twitch checks were **skipped**, correctly: this remains spec-only and no implementation was written. No current Twitch docs were fetched; phase-C verification is the explicit first task. No paid calls, deletes, database operations, commits, deployment or new approval gate occurred. Next: Manager/independent reviewer reassesses Revision 2, then dispatches the A/B implementation if accepted.
