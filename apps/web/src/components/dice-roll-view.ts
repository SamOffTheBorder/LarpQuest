import type { DiceReceipt } from '@/lib/engine/dice';

type Audit = { actor: string; time: string; reason: string | null; grade?: string };
export type RollView = { id: string; kind: 'hidden'; events: Audit[] } | { id: string; kind: 'receipt'; createdAt: string; events: Audit[]; overrides: Audit[]; notation: string; faces: number[]; details: string[]; outcome: string | null; head: string | null; hidden: boolean };
const label = (value: string) => value.replaceAll('_', ' ');
export function rollView(roll: DiceReceipt, names: Record<string, string> = {}): RollView {
  const actor = (id: string | null) => (id && names[id]) || 'Member';
  const events = roll.events.map(e => ({ actor: actor(e.actorId), time: e.createdAt, reason: e.publicReason }));
  if (roll.kind === 'hidden') return { id: roll.id, kind: 'hidden', events };
  const details: string[] = [];
  if (Array.isArray(roll.modifiers)) for (const modifier of roll.modifiers) {
    if (modifier && typeof modifier === 'object' && !Array.isArray(modifier)) {
      const source = [modifier.entityType, modifier.fieldKey, modifier.component].filter(v => typeof v === 'string').join('.');
      details.push(`Modifier ${source}: ${String(modifier.contribution)}`);
    }
  }
  details.push(`Total: ${roll.total}`);
  if (roll.successCount !== null) details.push(`Hits: ${roll.successCount}`);
  if (roll.target !== null) details.push(`Target: ${roll.target}`);
  if (roll.difficulty !== null) details.push(`Difficulty: ${label(roll.difficulty)}`);
  if (roll.outcome !== null) details.push(`Original grade: ${label(roll.outcome)}`);
  if (roll.overrideHead !== null && roll.effectiveOutcome !== null) details.push(`Effective grade: ${label(roll.effectiveOutcome)}`);
  const overrides = roll.overrides.map(item => ({ actor: actor(item.createdBy), time: item.createdAt, reason: item.publicReason, grade: label(item.outcome) }));
  return { id: roll.id, kind: 'receipt', createdAt: roll.createdAt, events, overrides, notation: roll.notation, faces: [...roll.faces], details, outcome: roll.outcome, head: roll.overrideHead, hidden: roll.hidden };
}
export function rollText(roll: RollView, formatTime: (time: string) => string = time => time): string {
  const audit = (a: Audit) => [a.actor, formatTime(a.time), a.grade, a.reason].filter(Boolean).join(': ');
  return roll.kind === 'hidden'
    ? ['Hidden roll', ...roll.events.filter(e => e.reason !== null).map(e => `Override: ${e.reason}`), ...roll.events.map(audit)].join('. ')
    : [roll.notation, `Faces: ${roll.faces.join(', ')}`, ...roll.details, ...roll.overrides.map(o => `Override to ${o.grade}: ${o.reason}`), `Created: ${formatTime(roll.createdAt)}`, ...roll.overrides.map(audit), ...roll.events.map(audit)].join('. ');
}
