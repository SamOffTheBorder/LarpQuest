import 'server-only';

import { z } from 'zod';

import { callStructured, StructuredOutputError } from '@/lib/ai/gateway';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { withUntrustedPreamble, untrustedSections } from '@/lib/ai/untrusted';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { assertMember, requireRole } from '@/lib/engine/membership';
import { worldLedgerOperationSchema } from '@/lib/engine/world-advisor-schema';
import type { WorldAdvisorRequest } from '@/lib/engine/world-advisor';
import { getStory } from '@/lib/engine/stories';
import { listEntities } from '@/lib/engine/entities';
import { listChapters } from '@/lib/engine/chapters';
import { getUniverseVersion } from '@/lib/engine/universes';
import { stripGmNotes } from '@/lib/markdown/gm-notes';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

/**
 * GM-authored world state (Phase 8 — world-authoring capability).
 *
 * Two direct-authoring paths that never call a model:
 *   - `applyGmCanonEdit` — a GM sets/removes top-level world-ledger keys with a
 *     required note, applied atomically via the `apply_gm_canon_edit` RPC, which
 *     also records the change in the World tab's request history and as a
 *     `gm_canon_edit` canon-exception.
 *   - `getArcPlan` / `setArcPlan` — a structured story-trajectory plan stored on
 *     `stories.turn_config.arc_plan`, member-readable, owner/GM-writable, feeding
 *     the narrator's context via `readArcPlan` / `liveArcs`.
 *
 * Plus `draftArcPlan` / `reviseArcPlan` — model-assisted arc planning that
 * returns a candidate plan for the GM to review; nothing is persisted until the
 * GM saves it through `setArcPlan`.
 */

// --- Direct canon edit ---

const gmCanonEditOperationsSchema = z
  .array(worldLedgerOperationSchema)
  .min(1, 'A canon edit must carry at least one operation.')
  .max(10, 'A canon edit can carry at most ten operations.')
  .superRefine((operations, context) => {
    const keys = new Set<string>();
    for (const operation of operations) {
      if (keys.has(operation.key)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate ledger key: ${operation.key}`,
        });
      }
      keys.add(operation.key);
    }
  });

const gmCanonEditNoteSchema = z
  .string()
  .trim()
  .min(1, 'A canon edit needs a note saying why.')
  .max(500, 'Keep the canon edit note under 500 characters.');

export type GmCanonEditOperation = z.infer<typeof worldLedgerOperationSchema>;

function recordOrEmpty(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * Apply a direct GM canon edit: set/remove top-level world-ledger keys with a
 * note, no model call. Owner/GM only. Returns the resulting request shaped like
 * an approved World Advisor edit so the World history renders it identically.
 */
export async function applyGmCanonEdit(
  storyId: string,
  userId: string,
  operations: unknown,
  note: unknown,
): Promise<WorldAdvisorRequest> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const parsedOperations = gmCanonEditOperationsSchema.parse(operations);
  const parsedNote = gmCanonEditNoteSchema.parse(note);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('apply_gm_canon_edit', {
    p_story_id: storyId,
    p_user_id: userId,
    p_operations: toJson(parsedOperations),
    p_note: parsedNote,
  });

  if (error !== null || data === null || data.length === 0) {
    throw new Error(`Failed to apply canon edit: ${error?.message ?? 'no row returned'}`);
  }

  const result = data[0]!;
  return {
    id: result.request_id,
    storyId,
    requesterId: userId,
    question: parsedNote,
    answer: 'Direct GM canon edit.',
    grounding: 'grounded',
    proposedPatch: parsedOperations,
    status: 'applied',
    failureMessage: null,
    appliedBy: userId,
    beforeLedger: recordOrEmpty(result.before_ledger),
    afterLedger: recordOrEmpty(result.after_ledger),
    createdAt: new Date().toISOString(),
    appliedAt: new Date().toISOString(),
  };
}

// --- Arc plan ---

const arcEntrySchema = z.object({
  name: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(2_000),
  characters: z.array(z.string().trim().min(1)).max(30).default([]),
  kind: z.enum(['downtime', 'plot']),
  chaptersAway: z.number().int().min(0).max(999),
  /** The GM's "this arc is happening now" flag. Every arc with `active === true`
   * feeds the narrator each turn, concurrently — story arcs and character arcs
   * alike. Absent/false ⇒ planned but not yet running. */
  active: z.boolean().optional(),
  /** A free-text label grouping related arcs (a character's name, a region, a
   * campaign phase). Purely organisational — it does NOT gate what is live. */
  track: z.string().trim().min(1).max(60).optional(),
  /** A planning hint: names an earlier arc this one is meant to follow. Advisory
   * only — it does not gate `liveArcs` (marking an arc `active` is the signal). */
  startsAfter: z.string().trim().min(1).max(120).optional(),
});

export const arcPlanSchema = z
  .array(arcEntrySchema)
  .max(20)
  .superRefine((plan, context) => {
    plan.forEach((arc, index) => {
      if (arc.startsAfter === undefined) {
        return;
      }
      if (arc.startsAfter === arc.name) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Arc "${arc.name}" cannot start after itself.`,
          path: [index, 'startsAfter'],
        });
        return;
      }
      // Must reference an arc that appears earlier in the list — this rejects a
      // missing name, a forward reference, and (transitively) a cycle.
      const referencedEarlier = plan
        .slice(0, index)
        .some((candidate) => candidate.name === arc.startsAfter);
      if (!referencedEarlier) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Arc "${arc.name}" starts after "${arc.startsAfter}", which must be an arc listed before it.`,
          path: [index, 'startsAfter'],
        });
      }
    });
  });

export type ArcPlan = z.infer<typeof arcPlanSchema>;
export type ArcEntry = ArcPlan[number];

function turnConfigOf(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * The story's arc plan. Member-gated. Never throws — a malformed stored plan
 * reads as an empty plan, so a bad write can't break the World tab.
 */
export async function getArcPlan(storyId: string, userId: string): Promise<ArcPlan> {
  await assertMember(storyId, userId);
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();

  if (error !== null || data === null) {
    return [];
  }
  return readArcPlan(data.turn_config);
}

/**
 * Replace the story's arc plan. Owner/GM only. Merges one key into opaque
 * `turn_config` (the `setChapterFormat` pattern); no model call, no chapter
 * change.
 */
export async function setArcPlan(storyId: string, userId: string, plan: unknown): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const parsed = arcPlanSchema.parse(plan);

  const supabase = createServiceRoleClient();
  const { data: story, error: storyError } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();

  if (storyError !== null) {
    throw new Error(`Failed to read story turn_config: ${storyError.message}`);
  }

  const turnConfig = turnConfigOf(story.turn_config);
  const { error: updateError } = await supabase
    .from('stories')
    .update({ turn_config: toJson({ ...turnConfig, arc_plan: parsed }) })
    .eq('id', storyId);

  if (updateError !== null) {
    throw new Error(`Failed to save the arc plan: ${updateError.message}`);
  }
  return parsed;
}

/** Opaque-jsonb accessor for `buildTurnContext`, alongside `readPacing` etc. */
export function readArcPlan(turnConfig: unknown): ArcPlan {
  const config = turnConfigOf(turnConfig);
  const parsed = arcPlanSchema.safeParse(config.arc_plan);
  return parsed.success ? parsed.data : [];
}

export const DEFAULT_TRACK = 'main';

/**
 * Every arc the GM has marked `active` — all of them, in list order. Story arcs
 * and character arcs run concurrently, so there is no per-track winnowing: an
 * arc is live iff `active === true`. `track` is a label; `startsAfter` is an
 * advisory ordering hint. Pure function of the plan.
 *
 * If the GM has marked nothing active, the narrator simply gets no story
 * direction — an explicit, not accidental, state.
 */
export function liveArcs(plan: ArcPlan): ArcEntry[] {
  return plan.filter((arc) => arc.active === true);
}

/**
 * The first active arc, or null. Retained for callers that only need one.
 */
export function currentArc(plan: ArcPlan): ArcEntry | null {
  return liveArcs(plan)[0] ?? null;
}

// --- AI drafting & revision ---

/** The model's arc-plan output could not be validated after a retry. */
export class ArcPlanGenerationError extends Error {
  constructor(message = 'The arc planner could not produce a usable plan.') {
    super(message);
    this.name = 'ArcPlanGenerationError';
  }
}

const ARC_PLANNER_PROMPT = withUntrustedPreamble(
  [
    'You are StoryForge\'s arc planner: a senior GM sketching where a running',
    'campaign is heading. Return ONLY a JSON array matching the arc-plan schema —',
    'no prose, no chapter text, no commentary.',
    '',
    'Each arc entry has:',
    '- name: a short title.',
    '- summary: one paragraph on what this arc is and where it takes the story.',
    '- characters: the arc\'s main characters — the ones it centers on, not everyone who appears (free text; may include not-yet-introduced names).',
    '- kind: "plot" for a driving storyline, "downtime" for a low-stakes interlude.',
    '- chaptersAway: your integer estimate of how many chapters until this arc starts (0 = now/next).',
    '- active (optional boolean): true if this arc is already running right now.',
    '  Multiple arcs can be active at once — whole-story plot arcs and individual',
    '  character arcs run in parallel. Mark the ones clearly underway; leave the',
    '  rest for later.',
    '- track (optional): a free-text label grouping related arcs (a character name,',
    '  a region, a campaign phase). Organisational only — it does not decide what',
    '  is running.',
    '- startsAfter (optional): the name of an earlier arc in this list this one is',
    '  meant to follow. A planning hint; never point it at a later arc or at itself.',
    '',
    'Do not invent established canon, change the world ledger, or alter any',
    'published chapter. Keep the plan to at most a handful of arcs.',
  ].join('\n'),
);

async function buildArcPlannerContext(storyId: string, userId: string): Promise<string> {
  const [story, entities, chapters, plan] = await Promise.all([
    getStory(storyId, userId),
    listEntities(storyId, userId),
    listChapters(storyId, userId),
    getArcPlan(storyId, userId),
  ]);

  const universeVersion =
    story.universeId !== null && story.universeVersion !== null
      ? await getUniverseVersion(story.universeId, story.universeVersion)
      : null;
  const canon = universeVersion?.canonBibleSummary ?? universeVersion?.canonBibleRulesOnly ?? null;

  const recentChapters = chapters.slice(-5).map((chapter) => ({
    chapter: chapter.turnNumber,
    prose: stripGmNotes(chapter.prose).slice(-8_000),
  }));

  return untrustedSections([
    { heading: 'Story', untrusted: story.title },
    { heading: 'Pinned canon', untrusted: canon === null ? '(none)' : JSON.stringify(canon, null, 2) },
    {
      heading: 'Active characters',
      untrusted: JSON.stringify(
        entities.filter((entity) => entity.status === 'active').map((entity) => entity.name),
        null,
        2,
      ),
    },
    { heading: 'Recent chapters', untrusted: JSON.stringify(recentChapters, null, 2) },
    { heading: 'Existing arc plan', untrusted: JSON.stringify(plan, null, 2) },
  ]);
}

/**
 * One structured arc-plan generation. Uses the `arc_planner` role — a
 * configurable text role with a hosted default (a full arc-plan JSON is a
 * single large one-shot call, too heavy for the local strict-schema model). A
 * GM can repoint it per story in Model Settings.
 */
async function runArcPlannerCall(
  storyId: string,
  userId: string,
  userPrompt: string,
): Promise<ArcPlan> {
  const story = await getStory(storyId, userId);
  try {
    const result = await callStructured(
      {
        apiKey: (await resolveStoryApiKey(storyId)).key,
        usage: createUsageRecorder(storyId, userId),
        budget: createBudgetGuard(storyId, userId),
      },
      {
        role: 'arc_planner',
        modelConfig: story.modelConfig,
        systemPrompt: ARC_PLANNER_PROMPT,
        userPrompt,
        schema: arcPlanSchema,
        storyId,
      },
    );
    return arcPlanSchema.parse(result.data);
  } catch (error) {
    if (error instanceof StructuredOutputError) {
      throw new ArcPlanGenerationError();
    }
    throw error;
  }
}

/**
 * Draft a candidate arc plan with the model from an optional seed. Owner/GM
 * only. Returns the parsed plan for the GM to review — it is NOT persisted.
 */
export async function draftArcPlan(
  storyId: string,
  userId: string,
  seed?: string,
): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const trimmedSeed = (seed ?? '').trim().slice(0, 1_000);

  const context = await buildArcPlannerContext(storyId, userId);
  const ask = untrustedSections([
    {
      heading: 'Task',
      untrusted:
        trimmedSeed.length > 0
          ? `Draft or extend the arc plan per this direction from the GM:\n${trimmedSeed}`
          : 'No seed given — propose a fresh plan of 2–4 arcs that fits where the story stands.',
    },
  ]);

  return runArcPlannerCall(storyId, userId, `${context}\n\n${ask}`);
}

/**
 * Revise the existing arc plan with the model per a free-text instruction.
 * Owner/GM only. Returns the parsed revised plan for review — NOT persisted.
 */
export async function reviseArcPlan(
  storyId: string,
  userId: string,
  instruction: string,
): Promise<ArcPlan> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const trimmed = instruction.trim();
  if (trimmed.length === 0 || trimmed.length > 1_000) {
    throw new Error('Give a revision instruction between 1 and 1,000 characters.');
  }

  const context = await buildArcPlannerContext(storyId, userId);
  const ask = untrustedSections([
    {
      heading: 'Task',
      untrusted: `Apply this change to the existing arc plan and return the ENTIRE revised plan:\n${trimmed}`,
    },
  ]);

  return runArcPlannerCall(storyId, userId, `${context}\n\n${ask}`);
}
