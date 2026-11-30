import type { ReactNode } from 'react';

import { countTierOverrides, resolveModeration, resolvePostPublish, resolveRetrieval, resolveValidatorRules, type ModelConfig, type ModelTier } from '@/lib/ai/roles';

/**
 * model-call-reduction 5.1. Pass keys whose behaviour has shipped and may be
 * offered in settings. Each later slice adds its key here when it lands; until
 * then the select stays hidden (post_publish in particular, per the spec).
 */
export const SHIPPED_PASS_KEYS: readonly ('validator_rules' | 'retrieval' | 'moderation' | 'post_publish')[] = [];

type NewPassKey = (typeof SHIPPED_PASS_KEYS)[number];

const NEW_PASS_SELECTS: readonly {
  key: NewPassKey;
  field: string;
  label: string;
  options: readonly (readonly [string, string])[];
  current: (config: ModelConfig) => string;
}[] = [
  { key: 'validator_rules', field: 'validatorRulesPass', label: 'Validator rules', options: [['model', 'Model checks every rule'], ['code_assist', 'Code pre-checks standard rules']], current: resolveValidatorRules },
  { key: 'retrieval', field: 'retrievalPass', label: 'Retrieval', options: [['vector', 'Vector'], ['fts', 'Keyword (full text)'], ['hybrid', 'Hybrid']], current: resolveRetrieval },
  { key: 'moderation', field: 'moderationPass', label: 'Moderation', options: [['model', 'Model only'], ['prefilter', 'Term prefilter, then model']], current: resolveModeration },
  { key: 'post_publish', field: 'postPublishPass', label: 'Post-publication work', options: [['separate', 'Separate passes'], ['bookkeeper', 'Single bookkeeper pass']], current: resolvePostPublish },
];

/** Selects for the new pass keys; only shipped keys render. Renders nothing when none have shipped. */
export function NewPassSelects({ config, shipped = SHIPPED_PASS_KEYS }: { config: ModelConfig; shipped?: readonly string[] }) {
  const rows = NEW_PASS_SELECTS.filter((row) => shipped.includes(row.key));
  if (rows.length === 0) return null;
  return (
    <>
      {rows.map((row) => (
        <label key={row.key} className="flex flex-col gap-1 text-sm">
          {row.label}
          <select name={row.field} defaultValue={row.current(config)} className="rounded-md border p-2">
            {row.options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
      ))}
    </>
  );
}

/**
 * Collapsed "Advanced" wrapper for a tier's per-role pickers. The initial open
 * state follows the SAVED config, so clearing the last override in the unsaved
 * form does not close the section under the user; the label shows the live
 * (unsaved) count.
 */
export function AdvancedRoleDetails({ tier, explicit, saved, children }: { tier: ModelTier; explicit: ModelConfig; saved: ModelConfig; children: ReactNode }) {
  const count = countTierOverrides(tier, explicit);
  return (
    <details open={countTierOverrides(tier, saved) > 0} className="border-t border-border/60 pt-3">
      <summary className="cursor-pointer text-xs text-muted-foreground">Advanced: per-role models ({count} overridden)</summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{children}</div>
    </details>
  );
}
