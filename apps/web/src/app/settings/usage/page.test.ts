import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Source-level guards: the page is an async server component backed by the service-role client,
// so these pin the two behaviours a reviewer flagged without rendering it.
const src = readFileSync(join(__dirname, 'page.tsx'), 'utf8').replace(/\r\n/g, '\n');

describe('usage page', () => {
  it('orders rows by created_at desc then id desc so paging is stable', () => {
    const a = src.indexOf(".order('created_at', { ascending: false })");
    const b = src.indexOf(".order('id', { ascending: false })");
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(src.indexOf('.range(from, to)')).toBeGreaterThan(b);
  });
  it("shows '-' instead of token counts for connections that report none", () => {
    for (const field of ['promptTokens', 'completionTokens', 'totalTokens']) {
      expect(src).toContain(`c.connection.tokensReported ? fmt.format(m.${field}) : '-'`);
    }
  });
});
