import type { Breadcrumb, Event, init } from '@sentry/nextjs';

const TOKEN_PATH = /(\/(?:api\/creator\/overlay|viewers|overlay)\/)[^/\s?#"'<>]+/g;

/** Scrub paths in every SDK field, including nested span data and Referer. */
export function scrubSentry<T extends Event | Breadcrumb>(event: T): T | null {
  try {
    const seen = new WeakMap<object, unknown>();
    function scrub(value: unknown): unknown {
      if (typeof value === 'string') return value.replace(TOKEN_PATH, '$1[redacted]');
      if (typeof value !== 'object' || value === null) return value;
      if (seen.has(value)) return seen.get(value);
      if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return value;
      const copy: Record<string, unknown> | unknown[] = Array.isArray(value) ? [] : {};
      seen.set(value, copy);
      for (const key of Object.keys(value)) {
        Object.defineProperty(copy, key, { value: scrub((value as Record<string, unknown>)[key]), enumerable: true, writable: true, configurable: true });
      }
      return copy;
    }
    return scrub(event) as T;
  } catch {
    // Drop an unreadable payload rather than send a potentially exposed token.
    return null;
  }
}

type SentryOptions = NonNullable<Parameters<typeof init>[0]>;

export const sentryScrubHooks = {
  beforeSend: (event) => scrubSentry(event),
  beforeSendTransaction: (event) => scrubSentry(event),
  beforeBreadcrumb: (breadcrumb) => scrubSentry(breadcrumb),
} satisfies Pick<SentryOptions, 'beforeSend' | 'beforeSendTransaction' | 'beforeBreadcrumb'>;

export function withSentryScrubbing(options: SentryOptions): SentryOptions {
  return {
    ...options,
    beforeSend: options.beforeSend ? async (event, hint) => {
      const result = await options.beforeSend!(event, hint);
      return result === null ? null : scrubSentry(result);
    } : sentryScrubHooks.beforeSend,
    beforeSendTransaction: options.beforeSendTransaction ? async (event, hint) => {
      const result = await options.beforeSendTransaction!(event, hint);
      return result === null ? null : scrubSentry(result);
    } : sentryScrubHooks.beforeSendTransaction,
    beforeBreadcrumb: options.beforeBreadcrumb ? (breadcrumb, hint) => {
      const result = options.beforeBreadcrumb!(breadcrumb, hint);
      return result === null ? null : scrubSentry(result);
    } : sentryScrubHooks.beforeBreadcrumb,
  };
}
