---
sidebar_position: 21
title: Story Creation
---

# Story Creation

Before this existed, creating a story meant a title, a content rating, and then a blank turn 1. The blank page is the hardest moment in the product, and it was the moment we gave the least help.

Story creation is now two steps: describe what you want, then review what the system drafts.

```
intent  ──▶  generate  ──▶  review  ──▶  approve  ──▶  story
             (premise role)   │                        + world ledger
                              └── re-roll ◀──┘         + cast entities
```

## The shape is borrowed on purpose

This is the [universe review](/architecture/universe-review) loop at a smaller scale: a draft owned by one user, a sectioned document, per-section accept/edit/reject, re-run what you rejected, publish when satisfied. The premise document reuses the same `{ status, content, editedContent? }` section wrapper the research draft uses, so the two review surfaces do not drift apart.

The differences are all about size. A premise is **one** model call taking seconds, not eight staged calls over minutes — so it runs inline in a server action rather than through Inngest. Durable orchestration would buy nothing here: a failure is recoverable by pressing the button again, and the typed intent is already persisted, so nothing is retyped.

## Intent is open text, never a genre picker

The creation form has a primary freeform pitch plus optional guided fields — setting, tone, must-include, must-avoid, cast size — behind a disclosure.

Every one of those fields is **open text or a number**. There is deliberately no genre dropdown, no media-type selector, no tone enum.

:::danger Why there is no genre picker
A genre dropdown would put a genre vocabulary into a schema, and from there into prompts, database rows, and eventually a branch somewhere. That is exactly what [the core thesis](/architecture/core-thesis) forbids, and `genre-agnosticism.test.ts` scans engine code for precisely this.

The guidance comes from **what each field asks** and its placeholder, not from a menu of answers. A setting field placeholdered with "a vertical city in perpetual rain" guides as well as a dropdown, costs nothing in engine coupling, and does not cap the GM at the genres we happened to think of. Structure lives in the labels; freedom lives in the values.
:::

The one control that *is* a picker is **Universe**. Its options are universe records the GM may pin — the ones they own plus any published one, restricted to universes that have a published version — plus a "Freeform — no universe" default. That is a data list keyed by universe id, not a taxonomy: no engine code branches on which universe was chosen, only on whether one is pinned and what schema and canon its version carries.

## Models are configured here too

Both the premise path and "Skip and start blank" carry a **Model settings** section — the same surface a story's Model Settings gives (see [Model Roles](/reference/model-roles)), but before the story exists. It has two layers:

- **A base preset.** The **Use local models (Ollama)** checkbox: off is the fast hosted hybrid (OpenRouter for narration and the premise, local models for checks and bookkeeping), on is every text role local. This is the base every role starts from.
- **A per-role override grid.** One picker per configurable text role — plus `premise`, which story settings omits because a story never re-runs premise generation but which is the one role that fires on this screen. Each picker offers the free OpenRouter catalog, the models installed on the local Ollama server, and a **Custom…** field for any model id (`anthropic/claude-sonnet-4.5`). It reuses the story-settings `RoleModelPicker` component verbatim.

The effective model for a role is the per-role override where the GM set one, otherwise the base preset's model for that role — `{ ...basePreset, ...overrides }`. Both the base choice and the override map are stored on the premise draft's intent and threaded through: premise generation (and a regenerate on the review page) resolves the `premise` role's model from that merge, and on approval — or on blank-story creation — the story's `model_config` is seeded from the same merge, so the story runs turn 1 on exactly the models that wrote its premise. Every call still declares its role and resolves through the role table; the grid supplies model ids, it does not name a model at the call site.

## Keeping what works

The premise arrives as six sections — pitch, setting, opening situation, cast, hooks, tone — each independently reviewable. The GM keeps what works, cuts what doesn't, optionally edits any section in their own words, and writes freeform notes to steer the next attempt.

Re-rolling then replaces **only** what was cut. Kept sections are preserved by two separate mechanisms:

1. **In the prompt** — settled sections are supplied as fixed constraints, so regenerated sections stay coherent with them. A new opening situation that ignored the kept cast would be useless.
2. **In the merge** — stored content wins unconditionally over whatever the model returns for a pinned section.

Both are needed. Prompting alone risks silent drift in a section the GM already approved; merging alone produces a premise whose parts contradict each other.

### The cast is cut member by member

Every other section is reviewed whole. The cast is a list of independent characters, and "I like two of these three" is the most likely single piece of feedback in the flow — so cutting the whole section to remove one character would throw away two good ones.

Cut members are retained rather than deleted, so a cut is reversible and so regeneration can see what was rejected instead of silently reproposing it.

### The premise reasons about structure

Before writing setting and opening situation, the model decides — from the GM's own pitch — whether the story follows one group of characters or several independently-acting threads, and if several, what they are each moving toward. This is not a control the GM sets: there is no thread-count field, no party picker. It is folded into the generated `setting` and `openingSituation` prose the same way tone and pacing already are. The instruction is genre-neutral by construction — it asks a structural question ("how many threads, and do they converge?") that applies to any story, never a vocabulary specific to one kind of story.

### Cast members carry operable state, not just description

Each cast member can carry, alongside its name/type/role/description:

- **Capabilities** — a short bounded list, each paired with a stated limit or cost, in whatever free-text terms suit the story.
- **A refusal** — one thing this character will not do, even under pressure.
- **A tell** — a physical or behavioral signal, visible mid-scene, that reveals their state.
- **A private trigger** — a condition, never shown to players, under which something changes for this character. Optional; not every character earns one.

None of these draw from a fixed vocabulary. A "capability" is whatever the model decides fits the story — the same discipline `type` already follows for cast members, and `toneGuidance` follows for the story as a whole.

### Hooks carry a gate, not just a mood

A hook is a description plus a **gate**: the specific thing that must actually happen on the page before it fires. "A debt comes due" is a mood; "the creditor arrives in person and asks for payment" is a gate. This is what lets the starter arc plan (below) turn a hook into a real scheduled beat with a checkable trigger, rather than losing the condition into arc-plan prose. Hooks are reviewed as a structured list — each one's description and gate editable independently — the same way cast members are, rather than through the single-textarea editor every prose section uses.

## Approval seeds real state

Approving creates the story, writes the resolved premise (edits winning over generated text, cut sections omitted) to `stories.world_ledger.premise`, and creates each kept cast member as an entity.

Entities go through the normal `createEntity` path rather than a bulk insert, so each one writes its `entity_history` row and is validated against any pinned universe schema.

:::note Partial failure keeps the story
The story row exists before the entities do, so a cast member that fails schema validation cannot be undone by rolling back. When that happens the story and the successfully created entities are kept, and the failures are named so the GM can add those characters by hand.

Rolling back would be worse: it discards a valid story and a completed review over one fixable entity.
:::

### A kept cast member's private trigger becomes a scheduled beat

For each kept cast member carrying a private trigger, approval schedules it as an `armed` [scheduled beat](/architecture/schema-system#the-world-tab) on a GM-private arc named for that character, via the same `addPrivateArmedBeat` primitive a character-generator would use. A cut member's trigger is never scheduled — only `keptCast` members reach this step. Scheduling failure is logged and never blocks the rest of approval, the same discipline the starter arc-plan draft (below) follows.

### A pinned universe's schema is checked before you ever see the review page

When a universe is pinned, each generated cast member's proposed entity type is checked against that universe's schema — informationally, computed fresh each time the review page loads, never persisted. This is deliberately coarser than `createEntity`'s own validation at approval time (which checks the real entity `data` and remains the actual gate): it only flags an entity type the universe doesn't define, or a capability with nowhere in the schema to live. A flagged member shows an inline warning; nothing about Keep, Cut, Edit, or Approve changes because of it.

### A starter arc plan is drafted in the background

After the story, ledger, and cast exist, approval fires a background call to the arc planner seeded from the premise's hooks (rendered with their gates, `description (fires when: gate)`), opening situation, and kept cast names. The result is stashed as an **unconfirmed** draft on `turn_config.arc_plan_draft` — a key distinct from the live `arc_plan`, so `liveArcs` and the narrator never see it. The GM finds it pre-loaded in the World tab's arc-plan editor with a "not live until you Save" banner; they edit or discard it there.

This never blocks or fails story creation. The GM is redirected into the new story regardless; a failed draft just means the World tab shows an empty plan and a "Draft with AI" button, same as any other story.

## Generation is always optional

"Skip and start blank" creates a story from a title and rating alone, with no model call. A story created that way is indistinguishable from one created before any of this existed.

## Costs and limits

Premise generation happens before a story exists, which shapes three things:

- The `premise` role resolves through the role table against the GM's configured models (base preset plus any per-role override) — there is no per-story `model_config` to consult yet.
- Usage and spend are attributed to the **user**, not a story, so premise spend appears in account-level spending rather than any per-story cost view.
- The API key resolves from the user's own stored key, else the platform key. The GM → owner → platform order has no meaning when neither role exists.

Generation carries its own rate limit, separate from story creation, because it is a billed model call reachable before any story exists.

## Failure behavior

| Failure | Result |
|---|---|
| Transport failure or timeout | Draft untouched, error is retryable, intent preserved |
| Malformed model output | One retry with the error appended, then a typed error; draft stays in its prior state |
| Re-roll fails | The premise under review is left intact |
| First generation fails | The GM lands on the review page with a **Try again**, not an empty form |
| A cast member fails to seed | Story kept, failure named (see above) |

## Where the premise goes afterward

`world_ledger.premise` is ordinary story state once approved. It is a starting condition, not a contract — prose is disposable and state is permanent, and later state supersedes it. The draft itself is retained with `status='approved'` and its `story_id`, so "how was this story created?" stays answerable.
