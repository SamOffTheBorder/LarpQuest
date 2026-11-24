import base from '../../apps/web/vitest.config.mts';
const comparison = ' || ledger.spentUsd + reserved + entry.bound! > options.maxUsd! + 1e-12';
export default {
  ...base,
  plugins: [{ name: 'reviewer-reservation-mutation', enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (!id.replaceAll('\\', '/').endsWith('/scripts/model-bakeoff.ts')) return;
      if (!code.includes(comparison)) throw new Error('Expected dollar comparison absent; mutation invalid');
      return { code: code.replace(comparison, ''), map: null };
    },
  }],
};
