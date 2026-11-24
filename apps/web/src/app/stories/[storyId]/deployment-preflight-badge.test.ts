import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
vi.mock('@/lib/ai/deployment-preflight', () => ({ checkClaudeBridgeHealth: async () => undefined }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: vi.fn() }));
import type { PreflightReport } from '@/lib/ai/deployment-preflight';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { DeploymentPreflightBadge } from './deployment-preflight-badge';

it('shows missing-key memory notice only for a remote embedder with no key', async () => {
  const notice = 'Memory search is off for this story: no OpenRouter key is saved, and the memory search model needs one. Turns still run.';
  const report: PreflightReport = { roles: [{ role: 'embedder', model: 'openai/embedding', locality: 'remote', usedFallback: false }], embedderIsRemote: true, databaseIsLocal: true, siteOriginIsLocal: true, fullyLocal: false };
  vi.mocked(resolveStoryApiKey).mockResolvedValueOnce({ key: '', source: 'platform' }).mockResolvedValueOnce({ key: 'secret-test-value', source: 'owner' }).mockResolvedValueOnce({ key: '', source: 'platform' }).mockRejectedValueOnce(new Error('lookup failed'));
  const render = async (r: PreflightReport) => renderToStaticMarkup(await DeploymentPreflightBadge({ report: r, storyId: 'story-1' }));
  expect(await render(report)).toContain(notice);
  const withKey = await render(report);
  expect(withKey).not.toContain(notice);
  expect(withKey).not.toContain('secret-test-value');
  expect(await render({ ...report, roles: [{ ...report.roles[0]!, model: 'ollama/embedding', locality: 'local' }] })).not.toContain(notice);
  expect(await render(report)).not.toContain(notice);
});

it('shows a role refusal as an alert only when one is present', async () => {
  const report: PreflightReport = {
    roles: [
      { role: 'narrator', model: 'example/model', locality: 'remote', usedFallback: false, refusal: 'Narrator model refused.' },
      { role: 'validator', model: 'example/other', locality: 'remote', usedFallback: false },
    ],
    embedderIsRemote: true, databaseIsLocal: true, siteOriginIsLocal: true, fullyLocal: false,
  };
  const html = renderToStaticMarkup(await DeploymentPreflightBadge({ report, storyId: 'story-1' }));
  expect(html).toContain('<span role="alert"> ? Narrator model refused.</span>');
  expect(html).toContain('validator: remote');
  expect(html.match(/role="alert"/g)).toHaveLength(1);
  const withoutRefusal: PreflightReport = { ...report, roles: [report.roles[1]!] };
  const ordinaryHtml = renderToStaticMarkup(await DeploymentPreflightBadge({ report: withoutRefusal, storyId: 'story-1' }));
  expect(ordinaryHtml).not.toContain('role="alert"');
  expect(ordinaryHtml).not.toContain('Narrator model refused.');
});
