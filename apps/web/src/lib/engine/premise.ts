import 'server-only';

import { resolveUserApiKey } from '@/lib/ai/api-key';
import { callStructured, StructuredOutputError } from '@/lib/ai/gateway';
import { buildPremisePrompt, buildRegeneratePrompt, premiseSystemPrompt } from '@/lib/ai/premise-prompt';
import { fastDefaultModelConfig, resolveCreationPreset, mergeModelPreset } from '@/lib/ai/roles';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { createEntity } from '@/lib/engine/entities';
import {
  getPremiseDraft,
  markPremiseDraftApproved,
  savePremiseDocument,
  type PremiseDraft,
} from '@/lib/engine/premise-drafts';
import {
  effectiveContent,
  generatedPremiseSchema,
  fromGenerated,
  isPinned,
  keptCast,
  premiseDocumentSchema,
  PREMISE_SECTION_KEYS,
  type PremiseCastMember,
  type PremiseDocument,
  type PremiseInput,
  type PremiseSectionKey,
} from '@/lib/engine/premise-schema';
import type { EntitySchema } from '@/lib/engine/schema';
import { createStory } from '@/lib/engine/stories';
import { getLatestUniverseVersion } from '@/lib/engine/universes';
import { addPrivateArmedBeat, draftArcPlan, stashArcPlanDraft } from '@/lib/engine/world-authoring';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

/**
 * Premise generation, review, and approval.
 *
 * The premise step runs before any story exists, which shapes three things:
 * the model config is the project default rather than a story's overrides,
 * usage and spend are attributed to the user rather than a story, and the API
 * key resolves from the user's own stored key or the platform fallback (there
 * is no story whose GM could supply one).
 *
 * Generation runs inline rather than through Inngest: it is one call taking
 * seconds, and a failure is recoverable by pressing the button again — the
 * GM's typed intent is already persisted on the draft, so nothing is retyped.
 */

export class PremiseGenerationError extends Error {
  constructor(override readonly cause: unknown) {
    super('The premise could not be generated. Try again.');
    this.name = 'PremiseGenerationError';
  }
}

export class NothingToRegenerateError extends Error {
  constructor() {
    super('Every section is kept — cut or edit a section before regenerating.');
    this.name = 'NothingToRegenerateError';
  }
}

/**
 * Canon context for a universe-pinned premise, as compact text.
 *
 * The rules-only bible is preferred over the full summary: a premise needs to
 * know what the world permits, not its entire history, and the shorter
 * context leaves more budget for the premise itself.
 */
async function canonContextFor(universeId: string | null): Promise<string | null> {
  if (universeId === null) {
    return null;
  }

  try {
    const version = await getLatestUniverseVersion(universeId);
    const canon = version.canonBibleRulesOnly ?? version.canonBibleSummary;

    return canon === null ? null : JSON.stringify(canon);
  } catch {
    // A premise is still worth generating without canon — better a slightly
    // less grounded premise than a hard failure at story creation.
    return null;
  }
}

/**
 * A coarse, informational check of generated cast members against a pinned
 * universe's own entity schema — computed at read time, never persisted, and
 * never blocking. This is deliberately narrower than `createEntity`'s own
 * validation (which runs against the real `data` shape at approval time and
 * remains the actual gate): a premise cast member has no schema-shaped `data`
 * yet, only `role`/`description`/`capabilities`, so only two things are worth
 * flagging this early — whether the universe defines this entity type at all,
 * and whether a member proposing capabilities has anywhere in the schema for
 * capabilities to live. Dispatches only on `schema.ts`'s bounded field-type
 * vocabulary (`capability_list`/`resource`), never on the universe itself.
 *
 * Keyed by cast member name; a name with no warnings is simply absent from
 * the map, so callers can treat "no entry" and "clean" as the same thing.
 */
export async function checkCastAgainstSchema(
  universeId: string | null,
  cast: readonly PremiseCastMember[],
): Promise<Record<string, string[]>> {
  if (universeId === null) {
    return {};
  }

  let entitySchema: EntitySchema;
  try {
    entitySchema = (await getLatestUniverseVersion(universeId)).entitySchema;
  } catch {
    // Same discipline as `canonContextFor`: a universe-resolution failure here
    // should not surface as a false warning, or worse, block the review page.
    return {};
  }

  const warnings: Record<string, string[]> = {};

  for (const member of cast) {
    const memberWarnings: string[] = [];
    const definition = entitySchema.entity_types[member.type];

    if (definition === undefined) {
      memberWarnings.push(
        `"${member.type}" is not an entity type defined in this universe — it may not create cleanly.`,
      );
    } else if (member.capabilities.length > 0) {
      const hasCapabilityField = definition.fields.some(
        (field) => field.type === 'capability_list' || field.type === 'resource',
      );
      if (!hasCapabilityField) {
        memberWarnings.push(
          `This universe's "${member.type}" schema has no field to hold capabilities — they may not be tracked once created.`,
        );
      }
    }

    if (memberWarnings.length > 0) {
      warnings[member.name] = memberWarnings;
    }
  }

  return warnings;
}

/**
 * The model config a premise call resolves against. No story exists yet, so
 * there is no per-story `model_config` to consult — instead the GM configures
 * one on the creation screen: a base preset (`useLocalModelPreset`) plus a
 * per-role override map (`modelConfig`), merged here with the overrides
 * winning. The same merged config seeds the created story on approval, so the
 * story runs on exactly what wrote its premise. The `premise` role still
 * resolves its model string through this config and the role table
 * (constraint #6); no model string is named at the call site.
 */
export function premiseModelConfig(input: PremiseInput) {
  const base = resolveCreationPreset(input.subscriptionChoice ? 'claude' : input.useLocalModelPreset ? 'local' : 'hosted', input.subscriptionChoice) ?? fastDefaultModelConfig();
  return mergeModelPreset(base, input.modelConfig);
}

async function callPremiseModel(
  userId: string,
  input: PremiseInput,
  userPrompt: string,
): Promise<PremiseDocument> {
  try {
    const { data } = await callStructured(
      {
        apiKey: (await resolveUserApiKey(userId)).key,
        usage: createUsageRecorder(null, userId),
        budget: createBudgetGuard(null, userId),
      },
      {
        role: 'premise',
        modelConfig: premiseModelConfig(input),
        systemPrompt: premiseSystemPrompt(input.contentRating),
        userPrompt,
        schema: generatedPremiseSchema,
        storyId: null,
      },
    );

    return fromGenerated(data);
  } catch (error) {
    if (error instanceof StructuredOutputError) {
      throw new PremiseGenerationError(error);
    }
    throw error;
  }
}

/**
 * First generation. On any failure the draft is left exactly as it was, so
 * the GM's intent survives and the action is retryable.
 */
export async function generatePremise(draftId: string, userId: string): Promise<PremiseDraft> {
  const draft = await getPremiseDraft(draftId, userId);
  const canon = await canonContextFor(draft.input.universeId);

  const document = await callPremiseModel(
    userId,
    draft.input,
    buildPremisePrompt(draft.input, canon),
  );

  return savePremiseDocument(draftId, userId, document);
}

/**
 * Regenerate the sections the owner has not settled.
 *
 * Pinned sections are supplied to the model as constraints *and* restored
 * from stored content afterward (design.md decision 3). Both halves matter:
 * the prompt keeps regenerated sections coherent with the kept ones, and the
 * merge guarantees a kept section survives byte-identical even if the model
 * rewrites it anyway. Prompting alone would risk silent drift in a section
 * the owner already approved.
 */
export async function regeneratePremise(draftId: string, userId: string): Promise<PremiseDraft> {
  const draft = await getPremiseDraft(draftId, userId);

  if (draft.premise === null) {
    return generatePremise(draftId, userId);
  }

  const current = draft.premise;
  const regenerating = PREMISE_SECTION_KEYS.filter((key) => !isPinned(current[key].status));

  if (regenerating.length === 0) {
    throw new NothingToRegenerateError();
  }

  const canon = await canonContextFor(draft.input.universeId);

  const fresh = await callPremiseModel(
    userId,
    draft.input,
    buildRegeneratePrompt(draft.input, current, regenerating, draft.notes, canon),
  );

  const merged = premiseDocumentSchema.parse({
    // A regenerated premise may well warrant a new title, but a settled one
    // should not move under the owner. Keep the existing title unless every
    // section was being regenerated anyway.
    title: regenerating.length === PREMISE_SECTION_KEYS.length ? fresh.title : current.title,
    ...Object.fromEntries(
      PREMISE_SECTION_KEYS.map((key) => [key, isPinned(current[key].status) ? current[key] : fresh[key]]),
    ),
  });

  return savePremiseDocument(draftId, userId, merged);
}

/** Mark a section kept as generated. */
export async function acceptSection(
  draftId: string,
  userId: string,
  key: PremiseSectionKey,
): Promise<PremiseDraft> {
  return updateSection(draftId, userId, key, (section) => ({ ...section, status: 'accepted' }));
}

/**
 * Cut a section. Its generated content is retained rather than deleted, so
 * the cut can be reversed and so the approval step can tell "rejected" from
 * "never generated".
 */
export async function rejectSection(
  draftId: string,
  userId: string,
  key: PremiseSectionKey,
): Promise<PremiseDraft> {
  return updateSection(draftId, userId, key, (section) => ({ ...section, status: 'rejected' }));
}

/**
 * Replace a section's content with the owner's own. Stored separately from
 * the generated content, and attributed as `edited` rather than presented as
 * model output — same discipline as `lib/research/review.ts`.
 */
export async function editSection(
  draftId: string,
  userId: string,
  key: PremiseSectionKey,
  editedContent: unknown,
): Promise<PremiseDraft> {
  return updateSection(draftId, userId, key, (section) => ({
    ...section,
    status: 'edited',
    editedContent,
  }));
}

/**
 * Cut or restore one cast member (design.md decision 9).
 *
 * The member is retained either way — a cut is reversible, and regeneration
 * needs to see what was rejected rather than silently reproposing it.
 */
export async function setCastMemberKept(
  draftId: string,
  userId: string,
  index: number,
  kept: boolean,
): Promise<PremiseDraft> {
  const draft = await requirePremise(draftId, userId);
  const cast = effectiveContent(draft.premise, 'cast');

  if (index < 0 || index >= cast.length) {
    throw new Error(`No cast member at index ${index}.`);
  }

  const nextCast = cast.map((member, position) =>
    position === index ? { ...member, kept } : member,
  );

  // Writing through editedContent keeps the model's original cast recoverable,
  // exactly as a text edit does.
  const next = premiseDocumentSchema.parse({
    ...draft.premise,
    cast: {
      ...draft.premise.cast,
      status: draft.premise.cast.status === 'rejected' ? 'rejected' : 'edited',
      editedContent: nextCast,
    },
  });

  return savePremiseDocument(draftId, userId, next);
}

/** Replace one starting character with an owner-authored sheet. */
export async function updateCastMember(
  draftId: string,
  userId: string,
  index: number,
  member: PremiseCastMember,
): Promise<PremiseDraft> {
  const draft = await requirePremise(draftId, userId);
  const cast = effectiveContent(draft.premise, 'cast');
  if (index < 0 || index >= cast.length) throw new Error(`No cast member at index ${index}.`);
  return saveCast(draft, userId, cast.map((current, position) => position === index ? { ...member, kept: current.kept } : current));
}

/** Add a custom PC/NPC before the story is created. */
export async function addCastMember(
  draftId: string,
  userId: string,
  member: PremiseCastMember,
): Promise<PremiseDraft> {
  const draft = await requirePremise(draftId, userId);
  const cast = effectiveContent(draft.premise, 'cast');
  return saveCast(draft, userId, [...cast, member]);
}

async function saveCast(
  draft: PremiseDraft & { premise: PremiseDocument },
  userId: string,
  cast: PremiseCastMember[],
): Promise<PremiseDraft> {
  const next = premiseDocumentSchema.parse({
    ...draft.premise,
    cast: {
      ...draft.premise.cast,
      status: draft.premise.cast.status === 'rejected' ? 'rejected' : 'edited',
      editedContent: cast,
    },
  });
  return savePremiseDocument(draft.id, userId, next);
}

/**
 * Edit one hook's description and gate in place. Hooks are a structured list,
 * like the cast — reviewed and edited per-item rather than through the
 * generic single-textarea section editor (see `HookList` in the review UI).
 */
export async function updateHook(
  draftId: string,
  userId: string,
  index: number,
  patch: { description: string; gate: string },
): Promise<PremiseDraft> {
  const draft = await requirePremise(draftId, userId);
  const hooks = effectiveContent(draft.premise, 'hooks');

  if (index < 0 || index >= hooks.length) {
    throw new Error(`No hook at index ${index}.`);
  }

  const nextHooks = hooks.map((hook, position) => (position === index ? { ...patch } : hook));

  const next = premiseDocumentSchema.parse({
    ...draft.premise,
    hooks: {
      ...draft.premise.hooks,
      status: draft.premise.hooks.status === 'rejected' ? 'rejected' : 'edited',
      editedContent: nextHooks,
    },
  });

  return savePremiseDocument(draftId, userId, next);
}

async function requirePremise(
  draftId: string,
  userId: string,
): Promise<PremiseDraft & { premise: PremiseDocument }> {
  const draft = await getPremiseDraft(draftId, userId);

  if (draft.premise === null) {
    throw new Error('This draft has no premise yet.');
  }

  return draft as PremiseDraft & { premise: PremiseDocument };
}

async function updateSection(
  draftId: string,
  userId: string,
  key: PremiseSectionKey,
  mutate: (section: PremiseDocument[PremiseSectionKey]) => unknown,
): Promise<PremiseDraft> {
  const draft = await requirePremise(draftId, userId);

  const next = premiseDocumentSchema.parse({
    ...draft.premise,
    [key]: mutate(draft.premise[key]),
  });

  return savePremiseDocument(draftId, userId, next);
}

/** One cast member that could not be seeded, reported rather than thrown. */
export interface FailedCastMember {
  name: string;
  reason: string;
}

export interface ApprovedPremise {
  storyId: string;
  /** Empty when every kept cast member was created. */
  failedCast: FailedCastMember[];
}

/**
 * Resolve the premise to what the owner actually approved: edits win over
 * generated content, and rejected sections are omitted entirely.
 */
function resolveLedger(document: PremiseDocument): Record<string, unknown> {
  const ledger: Record<string, unknown> = { title: document.title };

  for (const key of PREMISE_SECTION_KEYS) {
    if (document[key].status === 'rejected') {
      continue;
    }
    ledger[key] = key === 'cast' ? keptCast(document) : effectiveContent(document, key);
  }

  return ledger;
}

/**
 * Create the story this premise describes, seed its world ledger, and create
 * the kept cast as entities.
 *
 * Entities go through `createEntity` rather than a bulk insert so each writes
 * its `entity_history` row (constraint #3) and is validated against any
 * pinned universe schema. That is also why partial failure is possible: the
 * story exists before the entities do. When a cast member fails we keep the
 * story and report the failure rather than rolling back — discarding a valid
 * story and a completed review over one fixable entity would be worse, and
 * the GM can add the missing character by hand.
 */
export async function approvePremise(draftId: string, userId: string): Promise<ApprovedPremise> {
  const draft = await requirePremise(draftId, userId);
  const document = draft.premise;

  const story = await createStory(userId, {
    title: document.title,
    contentRating: draft.input.contentRating,
    universeId: draft.input.universeId,
    chapterFormat: draft.input.chapterFormat,
    // The same base preset + per-role overrides that generated this premise, so
    // the story runs on the same models from turn 1. `createStory` merges the
    // overrides over the preset exactly as `premiseModelConfig` does.
    useLocalModelPreset: draft.input.useLocalModelPreset,
    ...(draft.input.subscriptionChoice ? { subscriptionChoice: draft.input.subscriptionChoice } : {}),
    ...(Object.keys(draft.input.modelConfig).length > 0
      ? { modelConfig: draft.input.modelConfig }
      : {}),
  });

  const supabase = createServiceRoleClient();
  const { error: ledgerError } = await supabase
    .from('stories')
    .update({ world_ledger: toJson({ premise: resolveLedger(document) }) })
    .eq('id', story.id);

  if (ledgerError !== null) {
    throw new Error(`Failed to seed world ledger: ${ledgerError.message}`);
  }

  const failedCast: FailedCastMember[] = [];

  for (const member of keptCast(document)) {
    try {
      await createEntity(story.id, userId, {
        type: member.type,
        name: member.name,
        // Preserve the actual playable sheet, rather than displaying powers
        // in review and then dropping them when the entity is created.
        data: {
          role: member.role,
          description: member.description,
          capabilities: member.capabilities,
          ...(member.refusal !== undefined ? { refusal: member.refusal } : {}),
          ...(member.tell !== undefined ? { tell: member.tell } : {}),
        },
        controlledBy: null,
      });
    } catch (error) {
      failedCast.push({
        name: member.name,
        reason: error instanceof Error ? error.message : 'Unknown error.',
      });
    }

    // Schedule this character's private trigger as a GM-private armed beat,
    // separately from entity creation above — a failure here should not be
    // reported as a cast-seeding failure, and a cast-seeding failure should
    // not skip scheduling. Only kept members reach this loop at all (`keptCast`
    // already filters), so a cut member's trigger is never scheduled.
    if (member.privateTrigger !== undefined) {
      try {
        await addPrivateArmedBeat(story.id, userId, member.name, {
          summary: member.privateTrigger.summary,
          trigger: member.privateTrigger.trigger,
          note: 'Scheduled at character creation.',
        });
      } catch (error) {
        console.error('failed to schedule cast member private trigger', {
          storyId: story.id,
          member: member.name,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  await markPremiseDraftApproved(draftId, userId, story.id);

  // Draft a starter arc plan from the premise's hooks, in the background. This
  // must never fail or delay story creation (constraint #2's spirit): the GM
  // is being redirected into the new story regardless. The candidate is
  // stashed as an *unconfirmed* draft on `turn_config.arc_plan_draft` — it is
  // NOT the live `arc_plan`, so `liveArcs` and the narrator ignore it until
  // the GM opens the World tab and saves it.
  void seedStarterArcPlan(story.id, userId, document).catch((error: unknown) => {
    console.error('starter arc-plan draft failed', {
      storyId: story.id,
      message: error instanceof Error ? error.message : String(error),
    });
  });

  return { storyId: story.id, failedCast };
}

/** Build a seed prompt from the approved premise and stash the drafted plan. */
async function seedStarterArcPlan(
  storyId: string,
  userId: string,
  document: PremiseDocument,
): Promise<void> {
  const hooks = document.hooks.status === 'rejected' ? [] : effectiveContent(document, 'hooks');
  const opening =
    document.openingSituation.status === 'rejected'
      ? ''
      : effectiveContent(document, 'openingSituation');
  const castNames = keptCast(document)
    .map((member) => member.name)
    .join(', ');

  if (hooks.length === 0 && opening.length === 0) {
    return; // Nothing to plan from.
  }

  const renderedHooks = hooks
    .map((hook) => (hook.gate.length > 0 ? `${hook.description} (fires when: ${hook.gate})` : hook.description))
    .join('\n- ');

  const seed = [
    'Draft a short starter arc plan (2–4 arcs) for a brand-new story from its premise.',
    opening.length > 0 ? `Opening situation: ${opening}` : null,
    hooks.length > 0 ? `Unresolved hooks to build arcs around:\n- ${renderedHooks}` : null,
    castNames.length > 0 ? `Starting cast: ${castNames}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n\n')
    .slice(0, 1_000);

  const plan = await draftArcPlan(storyId, userId, seed);
  await stashArcPlanDraft(storyId, plan);
}
