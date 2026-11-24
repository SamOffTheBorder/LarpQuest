import type { Breadcrumb, ErrorEvent, init } from '@sentry/nextjs';

type TransactionEvent = Parameters<NonNullable<NonNullable<Parameters<typeof init>[0]>['beforeSendTransaction']>>[0];
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { scrubSentry, sentryScrubHooks, withSentryScrubbing } from './sentry-scrub';

const token = 'SECRET_LINK_TOKEN';
const urls = [`https://public.example/viewers/${token}`, `/overlay/${token}`, `/api/creator/overlay/${token}`];

describe('Sentry token scrubbing', () => {
  it.each(urls)('scrubs an error and transaction everywhere a path occurs: %s', (url) => {
    const event = {
      type: undefined,
      request: { url, headers: { Referer: url, Accept: 'application/json' } },
      transaction: `GET ${url}`,
      exception: { values: [{ value: `Failed at ${url}` }] },
      extra: { arbitraryPath: url, count: 3 },
      breadcrumbs: [{ data: { url, from: url, to: url } }],
      contexts: { trace: { span_id: '123', trace_id: '456', data: { 'url.full': url } } },
      spans: [{ data: { 'http.url': url }, description: `GET ${url}`, span_id: '123', start_timestamp: 1, trace_id: '456' }],
    };
    for (const cleaned of [sentryScrubHooks.beforeSend(event), sentryScrubHooks.beforeSendTransaction({ ...event, type: 'transaction' })]) {
      expect(JSON.stringify(cleaned)).not.toContain(token);
      expect(cleaned?.request?.headers?.Accept).toBe('application/json');
      expect(cleaned?.extra?.count).toBe(3);
      expect(cleaned?.request?.url).toContain('[redacted]');
    }
    expect(event.request.url).toBe(url);
  });

  it.each(['fetch', 'xhr', 'navigation', 'console'])('scrubs %s breadcrumbs including navigation and nested URL data', (category) => {
    const crumb = { category, message: `GET ${urls[0]}`, data: { url: urls[0], from: urls[1], to: urls[2], nested: { path: urls[0] }, status_code: 200 } };
    const cleaned = sentryScrubHooks.beforeBreadcrumb(crumb);
    expect(JSON.stringify(cleaned)).not.toContain(token);
    expect(cleaned?.data?.status_code).toBe(200);
  });

  it('leaves unrelated fields and the tokenless viewer page readable', () => {
    const event = { message: 'normal', request: { url: '/viewers?s=story&c=creator' }, extra: { count: 1, values: [true, null, 'unchanged'] } };
    expect(scrubSentry(event)).toEqual(event);
    expect(scrubSentry({ message: `/viewers/${token}/tail?next=/overlay/${token}` })?.message)
      .toBe('/viewers/[redacted]/tail?next=/overlay/[redacted]');
  });

  it('never throws on malformed, cyclic or unreadable events', () => {
    for (const malformed of [null, undefined, 1, { request: 3, breadcrumbs: false }]) {
      expect(() => scrubSentry(malformed as never)).not.toThrow();
    }
    const cycle: { extra?: Record<string, unknown> } = {};
    cycle.extra = cycle;
    expect(() => scrubSentry(cycle)).not.toThrow();
    const unreadable = Object.defineProperty({}, 'request', { enumerable: true, get() { throw new Error('bad getter'); } });
    expect(scrubSentry(unreadable)).toBeNull();
  });

  it('beforeSend preserves a supplied drop', async () => {
    const payload = { type: undefined, message: 'original' };
    const hint = {};
    const supplied = vi.fn(async () => null);
    const options = withSentryScrubbing({ beforeSend: supplied });
    expect(await options.beforeSend!(payload, hint)).toBeNull();
    expect(supplied).toHaveBeenCalledOnce();
    expect(supplied).toHaveBeenCalledWith(payload, hint);
  });

  it('beforeSend scrubs a supplied transformation and preserves harmless changes', async () => {
    const payload = { type: undefined, message: 'original' };
    const hint = {};
    const supplied = vi.fn(async (original: ErrorEvent) => ({ ...original, message: urls[0]!, extra: { safe: 'retained' } }));
    const options = withSentryScrubbing({ beforeSend: supplied });
    const result = await options.beforeSend!(payload, hint);
    expect(supplied).toHaveBeenCalledOnce();
    expect(supplied).toHaveBeenCalledWith(payload, hint);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result?.message).toContain('[redacted]');
    expect(result?.extra?.safe).toBe('retained');
  });

  it('beforeSend scrubs when no hook is supplied', async () => {
    const options = withSentryScrubbing({});
    const result = await options.beforeSend!({ ...{ type: undefined, message: 'original' }, message: urls[0]! }, {});
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result?.message).toContain('[redacted]');
  });

  it('beforeSendTransaction preserves a supplied drop', async () => {
    const payload = { type: 'transaction' as const, message: 'original' };
    const hint = {};
    const supplied = vi.fn(async () => null);
    const options = withSentryScrubbing({ beforeSendTransaction: supplied });
    expect(await options.beforeSendTransaction!(payload, hint)).toBeNull();
    expect(supplied).toHaveBeenCalledOnce();
    expect(supplied).toHaveBeenCalledWith(payload, hint);
  });

  it('beforeSendTransaction scrubs a supplied transformation and preserves harmless changes', async () => {
    const payload = { type: 'transaction' as const, message: 'original' };
    const hint = {};
    const supplied = vi.fn(async (original: TransactionEvent) => ({ ...original, message: urls[0]!, extra: { safe: 'retained' } }));
    const options = withSentryScrubbing({ beforeSendTransaction: supplied });
    const result = await options.beforeSendTransaction!(payload, hint);
    expect(supplied).toHaveBeenCalledOnce();
    expect(supplied).toHaveBeenCalledWith(payload, hint);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result?.message).toContain('[redacted]');
    expect(result?.extra?.safe).toBe('retained');
  });

  it('beforeSendTransaction scrubs when no hook is supplied', async () => {
    const options = withSentryScrubbing({});
    const result = await options.beforeSendTransaction!({ ...{ type: 'transaction' as const, message: 'original' }, message: urls[0]! }, {});
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result?.message).toContain('[redacted]');
  });

  it('beforeBreadcrumb preserves a supplied drop', async () => {
    const payload = { message: 'original' };
    const hint = {};
    const supplied = vi.fn(() => null);
    const options = withSentryScrubbing({ beforeBreadcrumb: supplied });
    expect(await options.beforeBreadcrumb!(payload, hint)).toBeNull();
    expect(supplied).toHaveBeenCalledOnce();
    expect(supplied).toHaveBeenCalledWith(payload, hint);
  });

  it('beforeBreadcrumb scrubs a supplied transformation and preserves harmless changes', async () => {
    const payload = { message: 'original' };
    const hint = {};
    const supplied = vi.fn((original: Breadcrumb) => ({ ...original, message: urls[0]!, data: { safe: 'retained' } }));
    const options = withSentryScrubbing({ beforeBreadcrumb: supplied });
    const result = await options.beforeBreadcrumb!(payload, hint);
    expect(supplied).toHaveBeenCalledOnce();
    expect(supplied).toHaveBeenCalledWith(payload, hint);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result?.message).toContain('[redacted]');
    expect(result?.data?.safe).toBe('retained');
  });

  it('beforeBreadcrumb scrubs when no hook is supplied', async () => {
    const options = withSentryScrubbing({});
    const result = await options.beforeBreadcrumb!({ ...{ message: 'original' }, message: urls[0]! }, {});
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result?.message).toContain('[redacted]');
  });

  it('uses the options helper in all runtimes', () => {
    for (const file of ['instrumentation-client.ts', 'sentry.server.config.ts', 'sentry.edge.config.ts']) {
      expect(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')).toContain('Sentry.init(withSentryScrubbing(');
    }
  });

  it('request-error capture installs the scrubber as an event processor', async () => {
    const addEventProcessor = vi.fn();
    const captureRequestError = vi.fn();
    vi.doMock('@sentry/nextjs', () => ({ withScope: (callback: (scope: unknown) => void) => callback({ addEventProcessor }), captureRequestError }));
    const previous = process.env.SENTRY_DSN;
    process.env.SENTRY_DSN = 'test';
    try {
      const { onRequestError } = await import('../../instrumentation');
      await onRequestError(new Error('test'), { path: urls[0]!, method: 'GET', headers: {} }, { routerKind: 'App Router', routePath: '/overlay/[token]', routeType: 'render', revalidateReason: undefined });
      expect(addEventProcessor).toHaveBeenCalledWith(scrubSentry);
      const processor = addEventProcessor.mock.calls[0]![0];
      expect(JSON.stringify(processor({ request: { url: urls[0] } }))).not.toContain(token);
      expect(captureRequestError).toHaveBeenCalledOnce();
    } finally {
      if (previous === undefined) delete process.env.SENTRY_DSN;
      else process.env.SENTRY_DSN = previous;
      vi.doUnmock('@sentry/nextjs');
    }
  });
});
