import { z } from 'zod';

import { subscriptionChoiceSchema, CONFIGURABLE_TEXT_ROLES, MODEL_TIER_ROLES, modelConfigSchema, type ModelConfig, type ModelRole, type ModelTier } from '@/lib/ai/roles';
import { CONTENT_RATINGS } from '@/lib/engine/content-ratings';
import { CHAPTER_FORMATS } from '@/lib/engine/chapter-formats';

/**
 * The premise document and the intent that produces it.
 *
 * Pure schemas, no server dependency, so both the server actions and the
 * review components can import them.
 *
 * Deliberately mirrors `lib/research/draft.ts`: the same four review statuses
 * and the same `{ status, content, editedContent? }` section wrapper. The
 * premise review UI is the universe review UI at a smaller scale, and sharing
 * the shape is what keeps the two from drifting apart.
 *
 * Note what is *not* here: no genre, media type, or universe vocabulary of
 * any kind. Intent is captured as open text and numbers only, so nothing
 * downstream can branch on a genre token (CLAUDE.md constraint #1) — the
 * guidance comes from what each field asks, not from a menu of answers.
 */

export const PREMISE_SECTION_KEYS = [
  'tldr',
  'setting',
  'openingSituation',
  'cast',
  'hooks',
  'toneGuidance',
] as const;

export type PremiseSectionKey = (typeof PREMISE_SECTION_KEYS)[number];

const sectionStatusSchema = z.enum(['pending', 'accepted', 'edited', 'rejected']);
export type SectionStatus = z.infer<typeof sectionStatusSchema>;

function section<T extends z.ZodTypeAny>(content: T) {
  return z.object({
    status: sectionStatusSchema.default('pending'),
    content,
    /** Present only when status is 'edited' — the user's replacement value. */
    editedContent: content.optional(),
  });
}

export const MIN_CAST_SIZE = 1;
export const MAX_CAST_SIZE = 8;

/**
 * What the GM tells us before anything is generated.
 *
 * `pitch` is the primary field; the rest are optional refinements behind a
 * disclosure. At least one of `pitch` / `settingSketch` must be present —
 * generating from nothing at all produces generic filler, and the refinement
 * fields alone are too thin to write a premise from.
 */
export const premiseInputSchema = z
  .object({
    pitch: z.string().trim().max(2000, 'Pitch is too long.').default(''),
    settingSketch: z.string().trim().max(1000, 'Setting sketch is too long.').default(''),
    toneNotes: z.string().trim().max(1000, 'Tone notes are too long.').default(''),
    mustInclude: z.string().trim().max(1000, 'Must-include is too long.').default(''),
    mustAvoid: z.string().trim().max(1000, 'Must-avoid is too long.').default(''),
    castSize: z.coerce
      .number()
      .int('Cast size must be a whole number.')
      .min(MIN_CAST_SIZE, `Cast size must be at least ${MIN_CAST_SIZE}.`)
      .max(MAX_CAST_SIZE, `Cast size must be at most ${MAX_CAST_SIZE}.`)
      .default(3),
    contentRating: z.enum(CONTENT_RATINGS),
    universeId: z.string().uuid().nullable().default(null),
    chapterFormat: z.enum(CHAPTER_FORMATS).default('standard'),
    /**
     * The base model preset the GM chose at intent time. `false` = the fast
     * hosted hybrid, `true` = the all-local Ollama preset. This is the *base*
     * every role starts from; `modelConfig` below overrides individual roles
     * on top of it. Kept as its own field (not folded into `modelConfig`) so
     * a GM can pick "all local" once rather than per role, and so existing
     * drafts written before `modelConfig` existed still parse. Mirrors
     * `createStoryInputSchema`.
     */
    useLocalModelPreset: z.boolean().default(false),
    subscriptionChoice: subscriptionChoiceSchema.optional(),
    /**
     * Per-role model overrides the GM set on the creation screen, in the same
     * shape a story's `model_config` uses. Merged over the base preset:
     * an absent role means "use the base preset's model for that role". Every
     * model call still declares its role and resolves through the role table
     * (constraint #6) — this map only supplies the model strings that config
     * resolves against. Empty by default (pure base preset).
     */
    modelConfig: modelConfigSchema.default({}),
  })
  .refine((input) => !(input.useLocalModelPreset && input.subscriptionChoice), { message: 'Choose either the local or Claude subscription preset.' })
  .refine((input) => input.pitch.length > 0 || input.settingSketch.length > 0, {
    message: 'Describe the story you want, or sketch its setting.',
    path: ['pitch'],
  });

export type PremiseInput = z.infer<typeof premiseInputSchema>;

/**
 * Roles the story-creation model grid lets the GM pick a model for: every role
 * a story's Model Settings exposes, plus `premise` — which story settings omits
 * (a story never re-runs premise generation) but which is the one role that
 * fires on the creation screen. `premise` leads because its pick takes effect
 * immediately. Shared by `PremiseModelGrid` (render) and the server actions
 * (`readCreationModelConfig`) so the two never drift.
 */
export const CREATION_MODEL_ROLES = [
  'premise',
  ...CONFIGURABLE_TEXT_ROLES,
] as const satisfies readonly ModelRole[];

/**
 * Collect the grid's per-role overrides (submitted as `model.<role>` fields)
 * into a `model_config`-shaped object. An empty string — the picker's "Project
 * default" — contributes no entry, so the base preset's model wins for that
 * role. The result is validated through `modelConfigSchema` by whichever input
 * schema receives it.
 */
export function readCreationModelConfig(
  get: (name: string) => FormDataEntryValue | null,
): ModelConfig {
  const config: ModelConfig = {};
  for (const role of CREATION_MODEL_ROLES) {
    const value = get(`model.${role}`);
    if (typeof value === 'string' && value.trim().length > 0) {
      config[role] = value.trim();
    }
  }
  const tiers: NonNullable<ModelConfig['tiers']> = {};
  for (const tier of Object.keys(MODEL_TIER_ROLES) as ModelTier[]) {
    const value = get(`tier.${tier}`);
    if (typeof value === 'string' && value.trim()) tiers[tier] = value.trim();
  }
  if (Object.keys(tiers).length) config.tiers = tiers;
  for (const role of CREATION_MODEL_ROLES) {
    const preset = get(`preset.${role}`);
    const covered = (Object.keys(MODEL_TIER_ROLES) as ModelTier[]).some((tier) =>
      tiers[tier] && (MODEL_TIER_ROLES[tier] as readonly ModelRole[]).includes(role),
    );
    if (!config[role] && !covered && typeof preset === 'string' && preset.trim()) config[role] = preset.trim();
  }
  return config;
}

/**
 * One proposed cast member.
 *
 * `type` is the entity type this seeds on approval — free text chosen by the
 * model to suit the story, never an enum the engine knows about. `data` is
 * opaque to the engine exactly as `entities.data` is.
 *
 * `kept` carries the per-member cut state (design.md decision 9). The cast is
 * the one section that is a list of independent things rather than a single
 * piece of prose, and "I like two of these three" is the most likely single
 * piece of feedback in the whole flow — cutting the section wholesale to
 * remove one character would throw away two good ones. A cut member is
 * retained here rather than deleted, so the cut is reversible and so
 * regeneration can see what was rejected instead of silently reproposing it.
 */
export const MAX_CAPABILITIES = 6;

/**
 * One bounded capability-with-a-cost, free text on both sides. `name` is
 * whatever the model calls the thing this character can do; `limit` is
 * whatever the model says bounds or costs it. Neither is drawn from a fixed
 * vocabulary — a universe's own schema (`schema.ts`) is the only place a real
 * enum for this kind of thing may live, and a premise exists before a
 * universe's schema is guaranteed to exist at all (freeform stories have
 * none).
 */
export const capabilityItemSchema = z.object({
  name: z.string().trim().min(1).max(200),
  limit: z.string().trim().min(1).max(300),
});

export type CapabilityItem = z.infer<typeof capabilityItemSchema>;

/**
 * A cast member's GM-private trigger: the same two-field shape
 * `world-authoring.ts`'s `beats` uses (`summary` + `trigger`), duplicated
 * rather than imported — `premise-schema.ts` has no server dependency, and
 * `world-authoring.ts` is a `server-only` module with database calls. Kept in
 * sync by convention; `approvePremise` maps this directly onto
 * `addPrivateArmedBeat`'s parameter shape.
 */
export const privateTriggerSchema = z.object({
  summary: z.string().trim().min(1).max(500),
  trigger: z.string().trim().min(1).max(500),
});

export type PrivateTrigger = z.infer<typeof privateTriggerSchema>;

export const premiseCastMemberSchema = z.object({
  name: z.string().trim().min(1),
  type: z.string().trim().min(1),
  role: z.string().trim().min(1),
  description: z.string().trim().min(1),
  kept: z.boolean().default(true),
  /** Bounded, free-text capabilities-with-limits. Empty by default — not every
   * character needs one, and a freeform story may have nothing to schema-check
   * these against anyway. */
  capabilities: z.array(capabilityItemSchema).max(MAX_CAPABILITIES).default([]),
  /** Something this character will not do, even under pressure. Optional. */
  refusal: z.string().trim().min(1).max(500).optional(),
  /** A behavioral or state-revealing signal, useful mid-scene. Optional. */
  tell: z.string().trim().min(1).max(300).optional(),
  /** A GM-private condition under which something changes for this character.
   * Never shown to players. Present only when the model proposed one; wired
   * into a scheduled beat at approval for kept members (see `premise.ts`). */
  privateTrigger: privateTriggerSchema.optional(),
});

export type PremiseCastMember = z.infer<typeof premiseCastMemberSchema>;

/**
 * One hook: a free-text description plus a free-text gate — the condition
 * that must genuinely occur on the page before the hook fires. This is what
 * lets `seedStarterArcPlan` turn a hook into a real `beats` entry (`summary` +
 * `trigger`) instead of arc-plan prose. `gate` defaults to `''` rather than
 * being required so a hook without one degrades to "no known gate" instead of
 * failing to parse — notably for a hook stored before this field existed (see
 * `hookItemSchema` below).
 */
export const hookItemSchema = z.object({
  description: z.string().trim().min(1).max(500),
  gate: z.string().trim().max(500).default(''),
});

export type HookItem = z.infer<typeof hookItemSchema>;

/**
 * A stored hook accepts either the current `{ description, gate }` shape or a
 * bare string — a draft written before this field existed. A bare string
 * upgrades to `{ description: <string>, gate: '' }` rather than failing to
 * parse; this is intentionally the one piece of new leniency here (see
 * design.md D2/Open Questions) — a genuinely malformed hook still fails, same
 * as `premiseDocumentSchema`'s existing all-or-nothing discipline.
 */
const storedHookItemSchema = z.union([
  z.string().trim().min(1).max(500).transform((description) => ({ description, gate: '' })),
  hookItemSchema,
]);

/**
 * The document the model returns, section by section.
 *
 * Every section is required — unlike a research draft, where sections appear
 * as their stages complete, a premise arrives from one call and is either
 * whole or a validation failure.
 */
export const premiseDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  tldr: section(z.string().trim().min(1)),
  setting: section(z.string().trim().min(1)),
  openingSituation: section(z.string().trim().min(1)),
  cast: section(z.array(premiseCastMemberSchema)),
  hooks: section(z.array(storedHookItemSchema)),
  toneGuidance: section(z.string().trim().min(1)),
});

export type PremiseDocument = z.infer<typeof premiseDocumentSchema>;

/**
 * What the model is asked to produce.
 *
 * The review status lives on the stored document, not in the model's output —
 * asking a model to emit `status: 'pending'` six times is a pointless token
 * cost and one more field it can get wrong. `fromGenerated` adds the wrappers.
 */
export const generatedPremiseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  tldr: z.string().trim().min(1),
  setting: z.string().trim().min(1),
  openingSituation: z.string().trim().min(1),
  cast: z.array(
    z.object({
      name: z.string().trim().min(1),
      type: z.string().trim().min(1),
      role: z.string().trim().min(1),
      description: z.string().trim().min(1),
      capabilities: z.array(capabilityItemSchema).max(MAX_CAPABILITIES).default([]),
      refusal: z.string().trim().min(1).max(500).optional(),
      tell: z.string().trim().min(1).max(300).optional(),
      privateTrigger: privateTriggerSchema.optional(),
    }),
  ),
  hooks: z.array(hookItemSchema),
  toneGuidance: z.string().trim().min(1),
});

export type GeneratedPremise = z.infer<typeof generatedPremiseSchema>;

/** Wrap a freshly generated premise as an all-pending document. */
export function fromGenerated(generated: GeneratedPremise): PremiseDocument {
  return premiseDocumentSchema.parse({
    title: generated.title,
    tldr: { status: 'pending', content: generated.tldr },
    setting: { status: 'pending', content: generated.setting },
    openingSituation: { status: 'pending', content: generated.openingSituation },
    cast: {
      status: 'pending',
      content: generated.cast.map((member) => ({ ...member, kept: true })),
    },
    hooks: { status: 'pending', content: generated.hooks },
    toneGuidance: { status: 'pending', content: generated.toneGuidance },
  });
}

/**
 * A section's effective content: the user's edit where they made one, the
 * generated content otherwise.
 *
 * `editedContent` is stored alongside `content` rather than replacing it, so
 * the original generated value stays recoverable — the same discipline
 * `lib/research/review.ts` applies.
 */
export function effectiveContent<K extends PremiseSectionKey>(
  document: PremiseDocument,
  key: K,
): PremiseDocument[K]['content'] {
  const target = document[key];
  return target.status === 'edited' && target.editedContent !== undefined
    ? target.editedContent
    : target.content;
}

/** A section counts as pinned when the owner has settled it. */
export function isPinned(status: SectionStatus): boolean {
  return status === 'accepted' || status === 'edited';
}

/** The cast members that would seed entities on approval. */
export function keptCast(document: PremiseDocument): PremiseCastMember[] {
  if (document.cast.status === 'rejected') {
    return [];
  }
  return effectiveContent(document, 'cast').filter((member) => member.kept);
}

export function readSubscriptionChoice(formData: FormData) {
  if (formData.get('subscriptionPreset') !== 'on') return undefined;
  return { model: formData.get('subscriptionModel') || undefined, effort: formData.get('subscriptionEffort') || undefined };
}
