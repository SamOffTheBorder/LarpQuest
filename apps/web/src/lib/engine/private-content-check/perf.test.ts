import { describe, expect, it } from 'vitest';
import { matchPrivateContent } from './index';

const unit = 'the man and the man and the man and ';
const rep = (n: number) => unit.repeat(n / unit.length + 1).slice(0, n);
const BUDGET_MS = 20_000; // generous; measured values are far lower

describe('hostile repetitive input stays bounded', () => {
  for (const [pc, gc] of [
    [50_000, 1_000_000],
    [200_000, 1_000_000],
  ] as const) {
    it(`prose ${pc} x private ${gc}: no throw, within budget`, () => {
      const t0 = performance.now();
      const r = matchPrivateContent({
        prose: rep(pc),
        gmOnlySources: [{ id: 'r', text: rep(gc) }],
        publicTexts: [rep(100_000)],
        publicEntityNames: [],
      });
      const ms = performance.now() - t0;
      console.log(`perf prose=${pc} private=${gc}: ${ms.toFixed(0)}ms status=${r.status} reasons=${r.truncationReasons.join(',')}`);
      expect(r.status).not.toBe('check-failed');
      // A budget-limited run must never claim a clean pass.
      expect(r.status).not.toBe('clean');
      if (r.truncated) expect(r.incomplete).toBe(true);
      expect(ms).toBeLessThan(BUDGET_MS);
    }, 60_000);
  }
});
