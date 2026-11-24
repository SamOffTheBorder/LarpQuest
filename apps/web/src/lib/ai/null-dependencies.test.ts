import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, it } from 'vitest';

const root = join(process.cwd(), 'src');
const allowed = new Set([
  'lib/ai/usage.ts', // Defines the recorder.
  'lib/ai/spend.ts', // Defines the guard and documents the recorder.
  'lib/engine/universes.ts', // Defaults are rejected when a model call is needed.
]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.[cm]?[jt]sx?$/.test(entry.name) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
  });
}

it('limits null usage and budget dependencies to their definitions and guarded defaults', () => {
  const violations = sourceFiles(root).flatMap((path) => {
    const name = relative(root, path).replaceAll('\\', '/');
    return !allowed.has(name) && /\b(?:nullUsageRecorder|nullBudgetGuard)\b/.test(readFileSync(path, 'utf8')) ? [name] : [];
  });
  expect(violations).toEqual([]);
});
