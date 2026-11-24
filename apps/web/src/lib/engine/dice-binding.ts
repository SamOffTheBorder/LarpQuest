import type { PromptSection } from '@/lib/ai/untrusted';
import type { Outcome } from './resolution-models';

// The contract intentionally contains no roll faces, totals, targets, modifiers, or other mechanical values.
export interface BindingFact {
  rollId: string;
  submissionId: string | null;
  submissionOrder: number | null;
  actionText: string | null;
  objectiveLabel: string;
  limits: readonly string[];
  narrativeCost: string | null;
  originalOutcome: Outcome;
  effectiveOutcome: Outcome;
  overridden: boolean;
  hidden: boolean;
  hiddenAudience: 'gm_only' | 'all_members';
  source: 'automatic' | 'manual';
}

export interface UnavailableCheckFact {
  submissionId: string;
  submissionOrder: number;
  actionText: string;
  limits: readonly string[];
  narrativeCost: string | null;
}

const wording: Record<Outcome, string> = {
  critical_failure: 'Critical failure: the objective fails with a serious complication.',
  failure: 'Failure: the objective is not achieved.',
  partial: 'Partial: the objective is achieved only with a cost or complication.',
  success: 'Success: the objective is achieved within the stated limits.',
  critical_success: 'Critical success: the objective succeeds exceptionally within the stated limits.',
};

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
export function orderBindingFacts(facts: readonly BindingFact[]): BindingFact[] {
  return [...facts].sort((a, b) => {
    if (a.submissionId === null) return b.submissionId === null ? compare(a.rollId, b.rollId) : 1;
    if (b.submissionId === null) return -1;
    return (a.submissionOrder ?? 0) - (b.submissionOrder ?? 0) || compare(a.submissionId, b.submissionId) || compare(a.rollId, b.rollId);
  });
}

export function memberReadableFacts(facts: readonly BindingFact[]): BindingFact[] {
  return facts.filter(fact => !fact.hidden || fact.hiddenAudience === 'all_members');
}

export function renderBindingSections(facts: readonly BindingFact[], unavailable: readonly UnavailableCheckFact[]): PromptSection[] {
  if (facts.length === 0 && unavailable.length === 0) return [];
  const sections: PromptSection[] = [{ heading: 'Binding outcomes', trusted: 'These outcomes are already decided and bind the chapter. Narrate each action to match its outcome and stay within its limits. A partial outcome carries a cost or complication. A critical outcome applies only to the named objective and grants no more than was attempted. Never present mechanics as prose. For any fact marked hidden, never state or hint at dice, numbers, difficulty, targets, modifiers, or that a roll happened. For an unavailable check, do not decide success or failure: bring the scene to the point of the attempt and leave the result open.' }];
  for (const fact of orderBindingFacts(facts)) {
    sections.push({ heading: 'Decided action', trusted: `${wording[fact.effectiveOutcome]}${fact.hidden ? ' This fact is hidden.' : ''}` });
    sections.push({ heading: 'Action and limits', untrusted: `Action: ${fact.actionText ?? '(unattached)'}\nObjective: ${fact.objectiveLabel}\nLimits: ${fact.limits.join('; ') || '(none)'}\nNarrative cost: ${fact.narrativeCost ?? '(none)'}` });
  }
  for (const fact of [...unavailable].sort((a, b) => a.submissionOrder - b.submissionOrder || compare(a.submissionId, b.submissionId))) {
    sections.push({ heading: 'Unavailable check', trusted: 'Leave the result of this attempt open.' });
    sections.push({ heading: 'Unresolved action and limits', untrusted: `Action: ${fact.actionText}\nLimits: ${fact.limits.join('; ') || '(none)'}\nNarrative cost: ${fact.narrativeCost ?? '(none)'}` });
  }
  return sections;
}
