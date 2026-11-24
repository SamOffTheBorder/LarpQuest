import { z } from 'zod';

import { SpendCapExceededError } from '@/lib/ai/budget';
import {
  callStructured,
  ModelUnavailableError,
  ProviderCreditError,
  ProviderRateLimitError,
  StructuredOutputError,
  type GatewayDeps,
} from '@/lib/ai/gateway';
import type { ModelConfig } from '@/lib/ai/roles';
import { untrustedSections, withUntrustedPreamble } from '@/lib/ai/untrusted';
import type { SnapshotCharacter } from '@/lib/voice-lab/cast';

/**
 * Voice casting: ask the story's `voice_caster` model to match each cast
 * character to one voice from the list the caller supplies. The model is
 * resolved by the gateway from the story's `model_config`; nothing here
 * assumes the call costs money, so a `:free` OpenRouter id, the Claude bridge
 * and `ollama/` all work the same way.
 */

export const VOICE_CASTER_ROLE = 'voice_caster' as const;

export const MAX_CAST_VOICES = 200;
export const MAX_VOICE_FIELD_LENGTH = 100;
// Control characters have no place in a voice id, label or group name.
const noControlChars = (value: string) => !/[\u0000-\u001f\u007f]/.test(value);

export const voiceOptionSchema = z.object({
  id: z.string().min(1).max(MAX_VOICE_FIELD_LENGTH).refine(noControlChars, 'Control characters are not allowed.'),
  label: z.string().max(MAX_VOICE_FIELD_LENGTH).refine(noControlChars, 'Control characters are not allowed.').default(''),
  group: z.string().max(MAX_VOICE_FIELD_LENGTH).refine(noControlChars, 'Control characters are not allowed.').default(''),
});
export type VoiceOption = z.infer<typeof voiceOptionSchema>;

export const castVoicesRequestSchema = z.object({
  voices: z.array(voiceOptionSchema).min(1).max(MAX_CAST_VOICES),
  /** Optional subset of the cast to cast; defaults to the whole cast. */
  entityIds: z.array(z.uuid()).max(200).optional(),
});
export type CastVoicesRequest = z.infer<typeof castVoicesRequestSchema>;

export function buildAssignmentsSchema(entityIds: readonly string[], voiceIds: readonly string[]) {
  const entities = new Set(entityIds);
  const voices = new Set(voiceIds);
  return z
    .object({
      assignments: z.array(
        z.object({ entityId: z.string(), voiceId: z.string(), reason: z.string().max(500).optional() }),
      ),
    })
    .superRefine((value, ctx) => {
      const seen = new Set<string>();
      value.assignments.forEach((item, index) => {
        if (!entities.has(item.entityId)) {
          ctx.addIssue({ code: 'custom', path: ['assignments', index, 'entityId'], message: `Unknown entityId "${item.entityId}"; use only the supplied characters.` });
        } else if (seen.has(item.entityId)) {
          ctx.addIssue({ code: 'custom', path: ['assignments', index, 'entityId'], message: `Duplicate assignment for "${item.entityId}".` });
        }
        seen.add(item.entityId);
        if (!voices.has(item.voiceId)) {
          ctx.addIssue({ code: 'custom', path: ['assignments', index, 'voiceId'], message: `Unknown voiceId "${item.voiceId}"; use only the supplied voices.` });
        }
      });
      for (const id of entityIds) {
        if (!seen.has(id)) {
          ctx.addIssue({ code: 'custom', path: ['assignments'], message: `Missing assignment for "${id}"; assign a voice to every supplied character.` });
        }
      }
    });
}

export interface CastVoicesAssignment {
  entityId: string;
  voiceId: string;
  reason?: string | undefined;
}

export interface CastVoicesResult {
  assignments: CastVoicesAssignment[];
  model: string;
}

export async function castVoices(
  deps: GatewayDeps,
  input: {
    storyId: string;
    modelConfig: ModelConfig | null | undefined;
    characters: readonly SnapshotCharacter[];
    voices: readonly VoiceOption[];
  },
): Promise<CastVoicesResult> {
  if (input.characters.length === 0) return { assignments: [], model: '' };

  const schema = buildAssignmentsSchema(
    input.characters.map((c) => c.entityId),
    input.voices.map((v) => v.id),
  );
  const result = await callStructured(deps, {
    role: VOICE_CASTER_ROLE,
    modelConfig: input.modelConfig,
    storyId: input.storyId,
    schema,
    systemPrompt: withUntrustedPreamble(
      [
        'Assign exactly one voice to each character, judging from the character descriptions.',
        'Use only the supplied entityId and voiceId values. Prefer distinct voices; reuse one only when the list is too short.',
        'Return {"assignments":[{"entityId":"...","voiceId":"...","reason":"short"}]}.',
      ].join('\n'),
    ),
    userPrompt: untrustedSections([
      { heading: 'Characters', untrusted: JSON.stringify(input.characters.map((c) => ({ entityId: c.entityId, name: c.name, description: c.description ?? '' }))) },
      { heading: 'Voices', untrusted: JSON.stringify(input.voices) },
    ]),
  });
  return { assignments: result.data.assignments, model: result.resolvedModel };
}

export interface CastErrorBody {
  error: string;
  message: string;
}

/** Typed error mapping for the route. Unknown errors are not leaked. */
export function castErrorResponse(error: unknown): { status: number; body: CastErrorBody } {
  if (error instanceof StructuredOutputError) {
    return { status: 502, body: { error: 'invalid_model_output', message: 'The voice caster did not return a valid casting after a retry.' } };
  }
  if (error instanceof SpendCapExceededError) return { status: 402, body: { error: 'spend_cap_exceeded', message: error.message } };
  if (error instanceof ProviderCreditError) return { status: 402, body: { error: 'provider_credit', message: error.message } };
  if (error instanceof ProviderRateLimitError) return { status: 429, body: { error: 'provider_rate_limited', message: error.message } };
  if (error instanceof ModelUnavailableError) return { status: 409, body: { error: 'model_unavailable', message: error.message } };
  return { status: 500, body: { error: 'cast_failed', message: 'Voice casting failed.' } };
}
