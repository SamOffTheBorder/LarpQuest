import 'server-only';

import { z } from 'zod';

import { callStructured, type BudgetGuard, type UsageRecorder } from '@/lib/ai/gateway';
import { FIELD_VOCABULARY } from '@/lib/engine/field-vocabulary';
import { fieldSchema, type EntitySchema } from '@/lib/engine/schema';
import { untrustedSections } from '@/lib/ai/untrusted';
import { isModelAllowedForRole, ExperimentalModelRoleError, type ModelConfig } from '@/lib/ai/roles';

/**
 * The `world_builder` model call: plain language in, schema operations out.
 *
 * The GM types what they want ("characters should have a backstory") and
 * this returns a proposed list of field operations for them to review before
 * anything is published. It never writes — `publishSchemaEdit` does, and only
 * after the GM accepts.
 *
 * The model picks from the engine's eleven field primitives and nothing else.
 * The prompt describes them in the same plain language the UI uses
 * (FIELD_VOCABULARY), so the words the GM reads in the diff are the words the
 * model reasoned about. Output is parsed through a Zod schema built from the
 * engine's own `fieldSchema`, so a hallucinated field kind fails parsing
 * rather than reaching the database.
 */

/** The model's proposal. `reasoning` is shown to the GM alongside the diff so
 * the proposal can be judged, not just accepted. */
export const schemaProposalSchema = z.object({
  reasoning: z.string().trim().min(1).max(2000),
  operations: z
    .array(
      z.discriminatedUnion('op', [
        z.object({
          op: z.literal('add_field'),
          entityType: z.string().min(1),
          field: fieldSchema,
        }),
        z.object({
          op: z.literal('update_field'),
          entityType: z.string().min(1),
          key: z.string().min(1),
          field: fieldSchema,
        }),
        z.object({
          op: z.literal('remove_field'),
          entityType: z.string().min(1),
          key: z.string().min(1),
        }),
      ]),
    )
    .max(20),
});

export type SchemaProposal = z.infer<typeof schemaProposalSchema>;

/** The field-kind menu, rendered from the same vocabulary the UI shows. */
export function fieldKindMenu(): string {
  return Object.entries(FIELD_VOCABULARY)
    .map(([type, entry]) => `- \`${type}\` — ${entry.noun}: ${entry.description} Example: ${entry.example}`)
    .join('\n');
}

export const SCHEMA_EDITOR_SYSTEM_PROMPT = [
  'You edit the character and entity sheets of a collaborative storytelling world.',
  '',
  'The GM describes what they want in plain language. Return the operations',
  'that would make it so.',
  '',
  'Field kinds you may use — these are the only ones that exist:',
  fieldKindMenu(),
  '',
  'Rules:',
  '- Use the smallest set of operations that satisfies the request.',
  '- Pick the field kind that fits what the GM described. Prose and history',
  '  are `text`. A pool that rises and falls in play is `resource`, and needs',
  '  a `max`. A fixed set of options is `enum`, and needs `values`.',
  '- `key` is a short snake_case identifier; `label` is what the GM reads.',
  '- Only touch entity types that exist in the supplied schema.',
  '- Never remove or rename a field unless the GM asked for it. Adding is safe;',
  '  removing loses what characters already have stored.',
  '- If the request is already satisfied by the current schema, return an empty',
  '  operations list and say so in `reasoning`.',
  '- `reasoning` is one or two sentences to the GM, in plain language, naming',
  '  the field kinds you chose and why. Do not mention JSON or schemas.',
].join('\n');

export interface SchemaEditorDeps {
  apiKey: string;
  usage: UsageRecorder;
  budget: BudgetGuard;
}

export interface SchemaEditorRequest {
  /** What the GM typed. Untrusted — fenced in the prompt. */
  request: string;
  entitySchema: EntitySchema;
  modelConfig: ModelConfig | null;
  storyId: string;
  /** Overrides the story's configured `world_builder` model for this call. */
  model?: string;
}

/**
 * Ask the `world_builder` role for a schema proposal. Returns the parsed
 * proposal and the model actually used, so the UI can show which model
 * produced it.
 */
export async function proposeSchemaEdit(
  deps: SchemaEditorDeps,
  request: SchemaEditorRequest,
): Promise<{ proposal: SchemaProposal; resolvedModel: string }> {
  if (request.model !== undefined && !isModelAllowedForRole(request.model, 'world_builder')) throw new ExperimentalModelRoleError('world_builder');
  const userPrompt = [
    'Current world sheets:',
    JSON.stringify(request.entitySchema, null, 2),
    '',
    untrustedSections([{ heading: 'What the GM asked for', untrusted: request.request }]),
  ].join('\n');

  const result = await callStructured(deps, {
    role: 'world_builder',
    modelConfig:
      request.model === undefined
        ? request.modelConfig
        : { ...(request.modelConfig ?? {}), world_builder: request.model },
    storyId: request.storyId,
    systemPrompt: SCHEMA_EDITOR_SYSTEM_PROMPT,
    userPrompt,
    schema: schemaProposalSchema,
  });

  return { proposal: result.data, resolvedModel: result.resolvedModel };
}
