import { DESTROYED_STATUS_TERMS, TERMINAL_ENTITY_STATUS_TERMS } from '@/lib/engine/rules/code-check-data';
import type { Rule, RuleEntity } from '@/lib/engine/rules/types';

/**
 * Deterministic pre-checks for three Standard Rule Pack rules
 * (deterministic-validator-checks capability).
 *
 * Pure: no model call, no database access. Dispatch is by rule id through
 * `CODE_CHECKS`, run only over rules the caller got from `applicableRules`;
 * there is no branch on genre, universe or media type. A rule with no entry
 * stays model-only.
 *
 * Findings are advisory input to the validator call that owns the rule:
 * each carries its rule's visibility so the caller can route a `gm` finding
 * to the private call only. A finding never sets a verdict alone.
 */

/** What the checkers need to know about one submission. */
export interface CodeCheckSubmission {
  /** The acting entity, null for a no-entity GM submission. */
  entityId: string | null;
  /**
   * The capability the submission uses, when the caller knows it. Nothing in
   * the current submission shape carries one (see the batch-1 done note), so
   * callers supply it from whatever source they have.
   */
  capabilityId?: string | null;
}

/** The progression model facts the capability checker reads. */
export interface CodeCheckProgression {
  statuses: readonly string[];
  usableStatuses?: readonly string[] | undefined;
}

export interface CodeCheckContext {
  entities: readonly RuleEntity[];
  submissions: readonly CodeCheckSubmission[];
  /** Null when the model has no status ladder; the capability checker then finds nothing. */
  progression: CodeCheckProgression | null;
  /** Keys of an entity's `capability_list` fields, resolved from the universe schema by the caller. */
  capabilityFieldKeys: (entity: RuleEntity) => readonly string[];
}

/** A checker's raw output; the runner adds the rule id and visibility. */
export interface RawCodeFinding {
  entityId: string;
  capabilityId?: string;
  description: string;
}

export interface CodeFinding extends RawCodeFinding {
  ruleId: string;
  visibility: 'members' | 'gm';
}

export type CodeChecker = (context: CodeCheckContext) => RawCodeFinding[];

function matchesTerm(status: unknown, terms: readonly string[]): boolean {
  if (typeof status !== 'string') return false;
  const value = status.trim().toLowerCase();
  return value !== '' && terms.some((term) => term.toLowerCase() === value);
}

function entityById(context: CodeCheckContext): Map<string, RuleEntity> {
  return new Map(context.entities.map((entity) => [entity.id, entity]));
}

function touchedEntities(context: CodeCheckContext): RuleEntity[] {
  const byId = entityById(context);
  const seen = new Set<string>();
  const touched: RuleEntity[] = [];
  for (const submission of context.submissions) {
    if (submission.entityId === null || seen.has(submission.entityId)) continue;
    seen.add(submission.entityId);
    const entity = byId.get(submission.entityId);
    if (entity !== undefined) touched.push(entity);
  }
  return touched;
}

const deadEntityActs: CodeChecker = (context) =>
  touchedEntities(context)
    .filter((entity) => matchesTerm(entity.status, TERMINAL_ENTITY_STATUS_TERMS))
    .map((entity) => ({
      entityId: entity.id,
      description: `${entity.name} has status "${entity.status}" and cannot take a deliberate action.`,
    }));

const destroyedStaysDestroyed: CodeChecker = (context) =>
  touchedEntities(context)
    .filter((entity) => matchesTerm(entity.status, DESTROYED_STATUS_TERMS))
    .map((entity) => ({
      entityId: entity.id,
      description: `${entity.name} has status "${entity.status}" and must stay destroyed.`,
    }));

const capabilityGating: CodeChecker = (context) => {
  const progression = context.progression;
  if (progression === null || progression.usableStatuses === undefined) return [];
  const usable = progression.usableStatuses;
  const byId = entityById(context);
  const findings: RawCodeFinding[] = [];
  const seen = new Set<string>();

  for (const submission of context.submissions) {
    const { entityId, capabilityId } = submission;
    if (entityId === null || capabilityId == null) continue;
    const key = `${entityId}|${capabilityId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const entity = byId.get(entityId);
    if (entity === undefined) continue;

    for (const fieldKey of context.capabilityFieldKeys(entity)) {
      const items = entity.data[fieldKey];
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const record = item as { id?: unknown; status?: unknown; name?: unknown } | null;
        if (record === null || typeof record !== 'object' || record.id !== capabilityId) continue;
        const status = record.status;
        // A status the model does not declare cannot create a finding.
        if (typeof status !== 'string' || !progression.statuses.includes(status)) continue;
        if (usable.includes(status)) continue;
        const label = typeof record.name === 'string' ? record.name : capabilityId;
        findings.push({
          entityId,
          capabilityId,
          description: `${entity.name} uses capability "${label}" while its status is "${status}", which is not usable.`,
        });
      }
    }
  }
  return findings;
};

export const CODE_CHECKS: Readonly<Record<string, CodeChecker>> = {
  'standard.dead_entity_acts': deadEntityActs,
  'standard.destroyed_stays_destroyed': destroyedStaysDestroyed,
  'standard.capability_gating': capabilityGating,
};

function lookupChecker(ruleId: string): CodeChecker | undefined {
  return Object.prototype.hasOwnProperty.call(CODE_CHECKS, ruleId) ? CODE_CHECKS[ruleId] : undefined;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Run the checkers for `rules` (the `applicableRules` result). A throwing
 * checker is reported through `onError` and contributes no findings. Output
 * order is the rule's position in `rules`, then entity id ascending, then
 * capability id.
 */
export function runCodeChecks(
  rules: readonly Rule[],
  context: CodeCheckContext,
  onError: (ruleId: string, error: unknown) => void = () => {},
): CodeFinding[] {
  const findings: CodeFinding[] = [];
  for (const rule of rules) {
    const checker = lookupChecker(rule.id);
    if (checker === undefined) continue;
    let raw: RawCodeFinding[];
    try {
      raw = checker(context);
    } catch (error) {
      onError(rule.id, error);
      continue;
    }
    const visibility = rule.visibility === 'gm' ? 'gm' : 'members';
    const ordered = [...raw].sort((a, b) =>
      compareText(a.entityId, b.entityId) || compareText(a.capabilityId ?? '', b.capabilityId ?? ''));
    for (const finding of ordered) findings.push({ ...finding, ruleId: rule.id, visibility });
  }
  return findings;
}

/** Narrator must-not list size: up to 8 lines in full, otherwise 7 plus `and N more`. */
export const MUST_NOT_LIST_LIMIT = 8;

/**
 * Render the narrator must-not lines from member-visible findings only
 * (never `gm`). The owning validator call still receives every finding; this
 * only shapes the narrator list.
 */
export function renderMustNotLines(findings: readonly CodeFinding[]): string[] {
  const visible = findings.filter((finding) => finding.visibility !== 'gm');
  if (visible.length <= MUST_NOT_LIST_LIMIT) return visible.map((finding) => finding.description);
  const shown = visible.slice(0, MUST_NOT_LIST_LIMIT - 1).map((finding) => finding.description);
  return [...shown, `and ${visible.length - shown.length} more`];
}
