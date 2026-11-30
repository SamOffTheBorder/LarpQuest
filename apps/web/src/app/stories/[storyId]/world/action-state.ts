import type { WorldAdvisorRequest } from '@/lib/engine/world-advisor';
import type { ArcPlan } from '@/lib/engine/world-authoring';

/**
 * Shared state shapes + initial values for the World tab's server actions.
 *
 * Kept out of `actions.ts` because that file is `'use server'`, and a
 * server-action module may only export async functions — a plain object like
 * `initialWorldAdvisorState` exported from there fails the build
 * ("A 'use server' file can only export async functions, found object").
 * Same fix as the openrouter actions split.
 */
export type WorldAdvisorActionState = {
  status: 'idle' | 'error' | 'success';
  message?: string;
  request?: WorldAdvisorRequest;
};

export const initialWorldAdvisorState: WorldAdvisorActionState = { status: 'idle' };

/** State for the direct GM canon edit form. */
export type CanonEditActionState = {
  status: 'idle' | 'error' | 'success';
  message?: string;
  request?: WorldAdvisorRequest;
};

export const initialCanonEditState: CanonEditActionState = { status: 'idle' };

/** State for the arc plan editor (manual save). */
export type ArcPlanActionState = {
  status: 'idle' | 'error' | 'success';
  message?: string;
  plan?: ArcPlan;
};

export const initialArcPlanState: ArcPlanActionState = { status: 'idle' };

/**
 * State for the AI draft / revise actions. Carries a candidate plan for the GM
 * to review in the editor — it is never persisted by these actions.
 */
export type ArcPlanDraftActionState = {
  status: 'idle' | 'error' | 'success';
  message?: string;
  plan?: ArcPlan;
};

export const initialArcPlanDraftState: ArcPlanDraftActionState = { status: 'idle' };

/** State for the GM premise editor. */
export type PremiseEditActionState = {
  status: 'idle' | 'error' | 'success';
  message?: string;
  /** Submitted values, returned on error so typed text is not lost. */
  values?: {
    tldr: string;
    setting: string;
    openingSituation: string;
    toneGuidance: string;
  };
};

export const initialPremiseEditState: PremiseEditActionState = { status: 'idle' };
