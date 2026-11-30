/**
 * Free measurement of the deterministic validator pre-checks (model-call-reduction 1.4).
 *
 * Makes NO model call. Default mode scores `runCodeChecks` against the
 * hand-built snapshots in scripts/fixtures/code-check-snapshots.json and
 * reports agreement, false positives and misses.
 *
 * Optional `--local <story-id>` reads that story's entities (read-only GET)
 * from the LOCAL Supabase stack and reports what the checks would flag. It
 * refuses any non-loopback URL. It reads SUPABASE_LOCAL_URL and
 * SUPABASE_LOCAL_SERVICE_ROLE_KEY from the process environment; it never
 * reads .env files.
 *
 * Run: npx tsx scripts/measure-code-checks.ts [--local <story-id>]
 */
import { readFileSync } from 'node:fs';
import { resolveProgressionModel } from '@/lib/engine/progression-models';
import { join } from 'node:path';
import {
  CODE_CHECKS,
  runCodeChecks,
  type CodeCheckContext,
  type CodeCheckProgression,
  type CodeCheckSubmission,
} from '../src/lib/engine/rules/code-checks';
import type { Rule, RuleEntity } from '../src/lib/engine/rules/types';

export interface SnapshotCase {
  id: string;
  rule: string;
  entities: RuleEntity[];
  submissions: CodeCheckSubmission[];
  expected: { ruleId: string; entityId: string; capabilityId?: string }[];
}

export interface SnapshotFile {
  progression: CodeCheckProgression;
  cases: SnapshotCase[];
}

export interface CaseResult {
  id: string;
  agreed: boolean;
  falsePositives: string[];
  misses: string[];
}

export interface Report {
  total: number;
  agreed: number;
  falsePositives: number;
  misses: number;
  cases: CaseResult[];
}

function makeRule(id: string): Rule {
  return { id, source: 'engine', check: 'measured', severity: 'block' } as Rule;
}

/** Capability list fields are the data keys holding arrays of `{id, status}` objects. */
export function inferCapabilityFieldKeys(entity: RuleEntity): string[] {
  return Object.entries(entity.data)
    .filter(
      ([, value]) =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((item) => item !== null && typeof item === 'object' && 'id' in item && 'status' in item),
    )
    .map(([name]) => name);
}

const keyOf = (f: { ruleId: string; entityId: string; capabilityId?: string | undefined }) =>
  `${f.ruleId}|${f.entityId}|${f.capabilityId ?? ''}`;

export function measure(file: SnapshotFile): Report {
  const results: CaseResult[] = file.cases.map((snapshot) => {
    const context: CodeCheckContext = {
      entities: snapshot.entities,
      submissions: snapshot.submissions,
      progression: file.progression,
      capabilityFieldKeys: inferCapabilityFieldKeys,
    };
    const actual = new Set(runCodeChecks([makeRule(snapshot.rule)], context).map(keyOf));
    const expected = new Set(snapshot.expected.map(keyOf));
    const falsePositives = [...actual].filter((k) => !expected.has(k));
    const misses = [...expected].filter((k) => !actual.has(k));
    return { id: snapshot.id, agreed: falsePositives.length === 0 && misses.length === 0, falsePositives, misses };
  });
  return {
    total: results.length,
    agreed: results.filter((r) => r.agreed).length,
    falsePositives: results.reduce((n, r) => n + r.falsePositives.length, 0),
    misses: results.reduce((n, r) => n + r.misses.length, 0),
    cases: results,
  };
}

/**
 * Loads the fixture. Progression facts come from the registry (never copied
 * into the fixture), and the `$usable` / `$unusable` status placeholders are
 * resolved against them so the fixture cannot drift from real values.
 */
export function loadSnapshots(path = join(__dirname, 'fixtures', 'code-check-snapshots.json')): SnapshotFile {
  const raw = JSON.parse(readFileSync(path, 'utf8')) as { progressionModel: string; cases: SnapshotCase[] };
  const model = resolveProgressionModel(raw.progressionModel);
  const description = model.describe?.() ?? null;
  if (description === null) throw new Error(`Progression model ${raw.progressionModel} has no description.`);
  const usableStatuses = model.usableStatuses ?? [];
  const usable = usableStatuses[0];
  const unusable = description.statuses.find((status) => !usableStatuses.includes(status));
  if (!usable || !unusable) throw new Error(`Progression model ${raw.progressionModel} has no usable and unusable status pair.`);
  const resolved = JSON.stringify(raw.cases).replaceAll('"$usable"', JSON.stringify(usable)).replaceAll('"$unusable"', JSON.stringify(unusable));
  return {
    progression: { statuses: description.statuses, usableStatuses },
    cases: JSON.parse(resolved) as SnapshotCase[],
  };
}

export function assertLoopback(rawUrl: string): URL {
  const url = new URL(rawUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error(`Refusing non-local URL host: ${url.hostname}`);
  }
  return url;
}

async function localEntities(storyId: string): Promise<RuleEntity[]> {
  const base = process.env.SUPABASE_LOCAL_URL;
  const serviceKey = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
  if (!base || !serviceKey) {
    throw new Error('Set SUPABASE_LOCAL_URL and SUPABASE_LOCAL_SERVICE_ROLE_KEY (local stack only).');
  }
  const url = assertLoopback(base);
  url.pathname = '/rest/v1/entities';
  url.search = `select=id,type,name,status,data&story_id=eq.${encodeURIComponent(storyId)}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!response.ok) throw new Error(`Local read failed with status ${response.status}`);
  return (await response.json()) as RuleEntity[];
}

async function main(): Promise<void> {
  const file = loadSnapshots();
  const report = measure(file);
  console.log(
    `Hand-built snapshots: ${report.agreed}/${report.total} cases agree, ${report.falsePositives} false positives, ${report.misses} misses.`,
  );
  for (const result of report.cases.filter((r) => !r.agreed)) {
    console.log(
      `  DISAGREE ${result.id}: false positives [${result.falsePositives.join(', ')}] misses [${result.misses.join(', ')}]`,
    );
  }
  const at = process.argv.indexOf('--local');
  if (at !== -1) {
    const storyId = process.argv[at + 1];
    if (!storyId) throw new Error('--local needs a story id');
    const entities = await localEntities(storyId);
    const findings = runCodeChecks(Object.keys(CODE_CHECKS).map(makeRule), {
      entities,
      submissions: entities.map((e) => ({ entityId: e.id })),
      progression: file.progression,
      capabilityFieldKeys: inferCapabilityFieldKeys,
    });
    console.log(
      `Local story ${storyId}: ${entities.length} entities, ${findings.length} findings if every entity acted (no known answers; review by hand).`,
    );
    for (const f of findings) console.log(`  ${f.ruleId} ${f.entityId} ${f.description}`);
  }
  if (report.falsePositives > 0 || report.misses > 0) process.exitCode = 1;
}

if (process.argv[1] && /measure-code-checks\.ts$/.test(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
