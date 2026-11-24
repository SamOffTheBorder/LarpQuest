---
sidebar_position: 6
title: Validation & Gatekeeping
---

# Validation & Gatekeeping

Two distinct mechanisms, often confused:

- **Validation** audits a *generated chapter* for rule violations. It runs every turn.
- **The Gatekeeper** rules on a *player proposal* for something new. It runs when someone asks for a capability, alliance, or plot development they do not yet have.

## Validation rules

```json
{
  "id": "capability_gating",
  "source": "engine|research|user",
  "applies_when": {"progression_model_in": ["ability_unlock", "skill_tree"]},
  "check": "Any capability used must exist on the entity with status
            'available' or 'mastered'. Flag any usage of a capability
            with status 'proposed', 'developing', 'lost', or absent.",
  "severity": "block"
}
```

### Severity levels

| Severity | Behavior |
|---|---|
| `block` | Regenerate the chapter with the violation in the prompt. Max 2 retries, then escalate to the GM. |
| `warn` | Publish, but flag visibly. The GM can dismiss or revise. |
| `log` | Record silently for the consistency report. |

The retry cap matters. A model that fails validation twice usually fails it persistently; looping burns money and stalls the story. Escalating to a human is the correct third move.

## The standard rule pack

Engine-provided, applied to every universe unless explicitly disabled:

- Dead or incapacitated entities cannot act
- Entities cannot be in two locations simultaneously
- Destroyed items and locations remain destroyed
- Capability gating, when a progression model is active
- Established canon facts are not contradicted
- Player-submitted intent was actually addressed

That last rule is easy to overlook and matters enormously in multiplayer — a chapter that ignores one player's submission is a bug even when it breaks no world rule.

## Research-derived rules

Stage 7 of the research pipeline generates universe-specific rules:

- **Shonen:** "Power increases require a narrative cause — training, stakes, or emotional trigger. Flag unexplained escalation."
- **Mystery:** "No character may act on information they have not been shown to receive."
- **Hard sci-fi:** "No faster-than-light communication. Flag any instantaneous coordination across distance."
- **Comedy:** "Tone should not become sustained grimdark. Flag if three consecutive chapters contain no levity."

:::warning Tone rules are not decoration
The most common failure in long AI stories is not a rules violation — it is **genre drift**. A comedy becoming grimdark is a bug, and tone rules are how it gets caught.
:::

## The Gatekeeper

Runs on **every character action** — a submission that carries an entity. The
action's own text is the proposal; there is no separate "request" field. It
also runs on an explicit no-entity proposal (a GM asking for a world-level
plot development). It does **not** run on a plain GM story action (world
narration with no entity — that is the GM's authored world, not an attempt).
A turn with five eligible character actions has five logical rulings against
their respective sheets. In per-action mode, five uncached, unsuppressed actions
without bypasses make five initial calls; physical retries can add calls. Saved
rulings can avoid calls, and batch mode can combine them; see [saved rulings](#saved-gatekeeper-rulings) and [batch mode](#optional-batch-gatekeeper).

**Input:** universe rules + progression model + entity's current state + the proposal

**Output:**

```json
{
  "verdict": "allow|allow_with_limits|reject",
  "reasoning": "In-universe explanation",
  "imposed_limits": ["..."],
  "suggested_alternative": "...",
  "narrative_cost": "What this should cost them"
}
```

This is the feature that keeps long campaigns coherent, and the one that makes the AI feel like a real GM rather than a yes-machine. Prompt quality here is worth real investment — it is also why the Gatekeeper role gets a reasoning-capable model rather than the cheap one.

:::tip Favor limits over rejection
A cost that makes the story better beats a flat no. `allow_with_limits` should be the most common verdict. But the Gatekeeper must not let players quietly power-creep past the universe's established ceiling — being told no is better than a story that stops making sense.
:::

### Take as fact — the owner/GM bypass

A character-action form shows owner/GM a **"Take as fact — bypass rules"**
checkbox. When set, that one action skips the Gatekeeper entirely: no model
call, no `proposals` row. The Narrator's ruling input gets a line saying the
action is an established fact to narrate as having happened, rather than a
verdict. The flag is honored only for an owner/GM's entity-attached
submission — a player's checkbox is dropped to `false` in the write path.

Every honored bypass writes an append-only `canon_exceptions` row
(`rule_id = 'take_as_fact'`, the action text as the note, the submitter as
`created_by`, linked by `submission_id`), so a bypassed action is visible to
every story member the same way a post-hoc override is. A turn retry re-runs
the ruling pass; a unique index on `submission_id` makes the second audit
insert a no-op.

### When the Gatekeeper's output won't parse

The verdict goes through a Zod schema, with one retry (the parse error
appended to the prompt). If the retry still fails to parse, the turn does
**not** fail: the verdict degrades to a synthetic `allow_with_limits` whose
reasoning is prefixed `FALLBACK —` and tells the Narrator the ruling was
unavailable and to use its own judgment, keeping the character within its
established capabilities and the universe's ceiling. It is threaded into the
Narrator prompt and written as a `proposals` row like any other, so the
degradation is visible on the Consistency and [Rules](/architecture/schema-system#the-rules-tab)
tabs. A parse failure is the model's fault, not the player's — a hard
rejection would be the wrong default.

This only ever fires in practice on a weak local model; a capable hosted or
`gatekeeper`-preset model (the local preset points `gatekeeper` at
Dolphin3-8B for exactly this reason — see
[Local Deployment](/architecture/local-deployment)) effectively never
exhausts the retry on this schema. A *non-parse* failure — transport, auth,
budget — still raises a typed error and fails the turn.

## GM override writes to canon

Every flag needs one-click approval that **writes an exception into canon**, so it never re-flags.

Intentional rule-breaking is a legitimate creative choice. The system must support it without friction — and must *remember* it. An override that does not persist means fighting the same battle every chapter, which trains users to ignore the validator entirely.

```sql
create table canon_exceptions (
  id uuid primary key default gen_random_uuid(),
  story_id uuid references stories(id) on delete cascade,
  rule_id text not null,
  entity_id uuid references entities(id) on delete cascade,
  capability_id text,
  exception_note text not null,
  created_by uuid references auth.users,
  created_at timestamptz default now()
);
```

`entity_id`/`capability_id` are nullable — both null means the exception applies to the rule for the entire story; either set narrows it to that specific entity or capability. Suppression happens *after* the validator/Gatekeeper model call returns, not by asking the model to avoid flagging something: `evaluateRules`/`evaluateProposal` filter the model's raw output against `canon_exceptions` before anything is surfaced as a flag. This keeps the exception list out of the prompt (no growing "do not flag these" section competing for context budget as a story accumulates overrides) and keeps suppression exact rather than dependent on the model reliably honoring an instruction.

Every ratified exception is also listed, read-only, on the story's [Rules tab](/architecture/schema-system#the-rules-tab) (rule id, scope, note, who, when) — so a member can see the story's departures from its rule set in one place. The override *action* stays here on the Consistency view; the Rules tab only displays the result.

### `gm_canon_edit` — a direct GM canon edit

A GM writing a world-ledger fact directly from the [World tab](/architecture/schema-system#the-world-tab) also writes a `canon_exceptions` row, with `rule_id = 'gm_canon_edit'`, the GM's edit note as `exception_note`, and null entity/capability scope. It responds to no flag or verdict — it is purely the audit record that the GM changed canon directly, written in the same transaction that updates `stories.world_ledger` (the `apply_gm_canon_edit` RPC). It shows on the Rules tab alongside the override rows; the World tab's request history shows the same event as an applied edit with its before/after ledger.

## Where this fits in the turn loop

Validation inserts a new turn status, `validating`, between `generating` and `published`:

```
open -> locked -> generating -> validating -> published
                       ^             |
                       |             v
                       +-------- (block, retry <= 2)
                                      |
                                      v
                                   failed (retry exhausted, or GM escalation)
```

The Gatekeeper runs earlier than validation — between context assembly and generation, not after — because a proposal's verdict needs to be in the Narrator's hands before it writes, not checked against prose that already assumed the proposal succeeded. A `reject` or `allow_with_limits` verdict is threaded into that turn's prompt the same way Phase 5 threads in `conflict_policy`, so the resulting chapter can depict the refusal or the limits in-fiction — which is what the build plan's exit criterion actually asks for: "a player proposing an unearned power gets a reasoned in-universe rejection," not a rejection that only shows up in a side panel.

## Suppression is shared, not duplicated

Both the rule engine and the Gatekeeper need to check "has this already been excepted?" before flagging or rejecting again. Rather than two implementations that could drift apart, one function matches a candidate flag or proposal against a story's `canon_exceptions` rows by rule id plus optional entity and capability scope. A story-wide exception (no entity or capability set) also doubles as how a universe disables one Standard Rule Pack rule entirely, without a separate "disabled rules" mechanism.

## Phase placement

Both mechanisms shipped in [Phase 6](/phases/phase-6-validation-gatekeeping). Phase 1 ran the loop with steps 5 and 6 absent — deliberately, so the loop's shape was proven before the audit layer was added on top of it.

Imported numbered canon exceptions block generation. Ordinary imported rule-file sections warn; the dry run counts each severity. Aggregate reference labels are skipped by structure and listed with a reason; faction rosters of character members remain.

## GM-only rules and flag details

A rule may declare `visibility: 'gm'`; absence means member-visible. Visibility changes storage and display, while severity still controls enforcement. Numbered imported canon exceptions are GM-only. The Rules tab shows owners and GMs these rules with a **GM only** badge; players receive neither their text nor their count.

Public rules and compressed canon remain in `universe_versions`. GM-only rules, original canon documents and separately compressed private canon live in `universe_version_private`. The universe owner retains direct access. Story inheritance additionally requires `stories.inherits_private_universe = true` and a current story owner who owns that universe. `create_story` stamps inheritance when the creator owns the source universe. Campaign imports may also receive the stamp through the protected first-pin creation step described below. Clients cannot change the stamp. Every other change to `universe_id` resets it to false in the same statement; upgrading only the version preserves it. Migration 000004 backfills the stamp only for existing matching-owner stories because GM-only content has not shipped; it does not backfill private content.

Import creates or accepts an empty story before creating its universe. The service-only `pin_first_universe_for_story` RPC treats its first pin as creation: one guarded statement sets the pin and stamp only if the story has never previously been pinned, is currently unpinned, has no chapters, is owned by the supplied owner, and that owner owns the universe and requested version. The trigger allows this function owner's first-pin stamp only when the prior first-pin timestamp is null; ordinary pin updates still cannot grant inheritance. Ineligible calls raise `first_universe_pin_refused` (SQLSTATE `23514`) without changing the story. Import stops on a pin error without falling back to a plain update. A later import failure after first pin requires a new empty target for retry; the same story cannot be pinned a second time. Existing universe rows are preserved on failure.

`stories.universe_first_pinned_at` records durable pin provenance. It defaults to null; migration 000006 backfills `now()` for existing rows with a universe. The trigger sets it on insertion with a universe or the first null-to-non-null pin update. Clients cannot supply it, and no SQL role can clear or change it once set. Clearing a pin preserves this timestamp, so the first-pin RPC still refuses a previously pinned story even when its current pin is null. The backfill covers current pins; it cannot reconstruct pins cleared before the migration.

A player-created story on a readable universe uses public rules and canon only. Transferring that story **to** the universe owner leaves its stamp false, even though the former owner becomes GM. Transferring a stamped source-owner-created story **away** suspends inheritance; transferring it **back** restores inheritance. `transfer_story_ownership` is unchanged. Historical `chapter_private_flags` remain readable by the current story owner and GMs after either transfer direction under the unchanged policy.

Creation and premise finalization reject sources the existing universe read policy denies. For entitled stories, one service-only security-definer SQL statement loads private content while checking the current pin, creation stamp and owner equality, regardless of who triggers generation. Schema editing similarly loads private content and verifies its source owner in one statement. Rules uses one authenticated statement checking that specific story's inheritance, pin and current owner/GM viewer membership. No separate JavaScript ownership preflight is used. Denied reads behave as missing private rows; database errors propagate. The validator, Gatekeeper and narrator receive the entitled context.

The member validator batch always receives public canon. When private rules or canon apply, a second batch checks private rules and canon-dependent standard checks with combined canon. Every flag from that second batch is GM-only, including flags under standard rule IDs. A private row with neither rules nor canon behaves as no private row. Both batches retain the existing validator role and output schema.

A private-rule flag is split during publication: the chapter report stores its rule ID, severity and the fixed sentence "A GM-only rule flagged this chapter." Full descriptions and scoped entity/capability IDs go to `chapter_private_flags`, readable only by that story's owner and GMs. Both writes commit together. Consistency restores details for owners/GMs on the server. Imported private exception IDs use their number rather than their spoiler-bearing heading.

When the Gatekeeper receives private context, public proposal history keeps its verdict with a fixed explanation and omits generated limits, alternatives and costs. The narrator retains the full internal ruling. These boundaries protect stored source, rule and flag payloads; they do not promise that model-generated fiction will never disclose implications of private context.

The public import archive omits `canon-exceptions.md`, GM documents and documents referencing any known private source document, since those references may repeat unmarked secrets. The original campaign folder remains intact; the exception source is retained privately. Existing published data is not backfilled.

## Saved Gatekeeper rulings

Generation saves each action's full validated ruling in `gatekeeper_rulings`, keyed by turn, submission and a SHA-256 hash of stable inputs. The hash covers the shared per-action system prompt, the action's own proposal, progression model, universe rules and canon, compact entity serialization (or its missing-entity placeholder), private-context flag and suppression flag. Prompt rendering and hashing share the same pre-fence parts; random fence IDs stay fresh for every physical call and are excluded from identity. Model settings are excluded, so changing a model does not re-rule an unchanged action. Changed ruling inputs create the next immutable revision; older revisions remain.

A service-only transaction saves the internal ruling and its `proposals` audit together. Retrying an unchanged action reuses the full ruling for narration without another Gatekeeper call or duplicate audit. The same transaction repairs a missing audit from its saved snapshot. Parse-exhaustion FALLBACK and canon-exception suppression are saved too; transport, authentication, timeout and budget failures save nothing and leave generation retryable. Authorized `take_as_fact` actions retain their existing canon-exception audit without a ruling row. When the batch switch is off or absent, first-time generation retains the existing per-action prompts, role, schema and call count.

Internal rulings may quote private rules. Their read policy matches `chapter_private_flags` (current story owner and GMs), and client writes are denied. Member pages, exports and Realtime do not select this table. With private context, `proposals` stores only the verdict and "A GM-only rule was considered in this ruling."; generated limits, alternative and cost are null. Narration receives the full internal ruling.

The existing turn generation claim remains the only claim. Generation waits for every admitted action, including take-as-fact audits, to settle before returning or throwing the original first failure in submission order. Successful siblings finish saving before the turn becomes retryable, so an ordinary action failure cannot overlap its unfinished siblings with an immediate retry. Overlapping Gatekeeper spend requires a second generator, such as one admitted after stale recovery; each physical call keeps its own usage accounting. The atomic writer chooses one saved ruling for an identical input hash, and both generators adopt it. There is no separate adjudication lease in this part. Batch and per-action fallback use the same saved-ruling identity and atomic writer; no dice fields are introduced.

Removing a turn or submission cascades its internal rulings. Public proposal audits survive, with the removed turn/submission links set to null while `story_id` remains intact. Entity removal detaches entity references; account removal retains submission intent and its rulings. Archive and rollback preserve rulings; chapter purge and orphan-turn cleanup remove them with the owning turn. Legacy proposals keep null identity links.


## Optional batch Gatekeeper

An owner or GM can enable **Gatekeeper batch mode** under advanced model settings. The optional strict model-config key is `passes: { gatekeeper: 'batch' }`; absence or `per_action` keeps the existing behavior. Profiles and tier clearing preserve this choice. Generation reads the mode from its already-loaded config, so a later settings change applies to another generation.

After authorized take-as-fact bypasses, suppression and saved-ruling reuse, zero unruled actions require no call and one uses the existing per-action call. Two or more use batches of at most eight actions, with shared progression and universe context stated once. A nine-action turn makes two batch calls. The response schema requires each supplied submission id exactly once, rejects unknown fields, and bounds explanation, alternative, cost and each limit to 600 characters, with at most eight limits per action. Every entry is validated as an existing per-action verdict before saving. Batch rulings retain mode `batch` and can be reused with batching off, and per-action rulings can be reused with batching on.

Each action is ruled on independently against the rules, canon and its own entity, as if it were the only action submitted. The batch-only instruction prohibits letting another action's proposal change its verdict, limits or reasoning, or referring to other actions in its reasoning. How actions combine is the narrator's job. A saved ruling's hash covers that action's own inputs, not sibling proposals or the batch-only instruction. Editing or removing a sibling, or ruling it separately, retains the unchanged action's saved ruling. A model may still be influenced by neighbouring text despite the independence instruction; this limitation is one reason batch mode remains opt-in.

The gateway retries invalid structured batch output once. Only `StructuredOutputError` after that retry triggers the existing per-action calls for that batch, saved as `per_action_fallback`. Their own parse exhaustion still produces the visible FALLBACK ruling. Transport, authentication, timeout and budget errors propagate without per-action fallback. All admitted operations settle before generation fails; completed rulings remain reusable. On a later turn retry, only unfinished actions are selected again: fallback is not pinned on the turn, so a failed batch can incur up to two extra batch attempts per selected batch on each retry. Each physical attempt has its own gateway usage row with role `gatekeeper`; a batch never invents per-action usage rows.

Full internal rulings reach the narrator in submission order. The same atomic writer retains the existing public projection: with private context, its explanation is exactly "A GM-only rule was considered in this ruling." and limits, alternative and cost are null. Moderation, proposal history, take-as-fact eligibility and suppression are unchanged. Enabling batching by default remains an owner decision after a bake-off.


## Moderation and recovery

Before narration, the turn records a moderation verdict and reason against a hash of each submission's `content`, `proposals` and `take_as_fact`. The moderator receives the content rating and submission content text; attribution is not part of the hash. A recorded pass or flag must match the current submissions before generation proceeds. A flag permits narration and is available for GM review; a block reopens the turn for changes. After invalid structured output is retried once, a second parse failure records a flag for review. Other moderator errors leave the turn retryable rather than allowing unmoderated narration.

An owner or GM can recover a stuck locked turn when its moderation claim is no longer live; claims expire after five minutes. They can recover a stuck generating or validating turn after the configured AI request timeout plus 30 seconds, marking it failed for retry. Editing or adding a submission on a failed turn without a live moderation claim clears the recorded result, so the next attempt moderates the changed set.

The saved-ruling identity and batch fallback are described above. To revert batch mode, an owner or GM selects per-action mode in advanced model settings, or removes the `passes.gatekeeper` setting. Existing saved rulings remain reusable. See [Model bake-off](/architecture/model-bakeoff) for evaluation before any default change.

## Scheduled workers

Extraction and memory workers drain their respective post-publication queues; the deadline worker sweeps due turns. The endpoints are `/api/worker/extract`, `/api/worker/memory` and `/api/worker/deadlines`; each accepts GET and POST. GitHub Actions uses POST every 15 minutes and supports manual dispatch; Vercel cron uses GET. The schedules are configured in `.github/workflows/workers.yml` and `apps/web/vercel.json`. It uses `WORKER_BASE_URL` and the `WORKER_SECRET` bearer token; Vercel's daily cron calls are a backup and use `CRON_SECRET`. The daily schedules are 06:00, 07:00 and 08:00 UTC for extraction, memory and deadlines respectively. GitHub scheduling is best-effort. Queue work does not delay publication or require play to wait for the schedule; deadline sweeps act on due turns.
