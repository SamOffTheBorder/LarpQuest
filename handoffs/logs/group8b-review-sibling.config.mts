import { fileURLToPath } from 'node:url';
export default {
  resolve: { alias: {
    '@': fileURLToPath(new URL('../../apps/web/src', import.meta.url)),
    'server-only': fileURLToPath(new URL('../../apps/web/src/test/server-only-stub.ts', import.meta.url)),
  } },
  test: { environment: 'node', include: ['../../handoffs/logs/group8b-review-sibling.test.ts'] },
};
