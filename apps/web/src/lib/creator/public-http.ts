import 'server-only';

import { NextResponse } from 'next/server';

import { RateLimitExceededError } from '@/lib/rate-limit';

/**
 * Shared response helpers for the public viewer and overlay routes. Every
 * response, errors included, carries the same two headers: nothing here may be
 * cached, and no referrer may leak the token-bearing URL.
 */

export const PUBLIC_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};

export function applyPublicHeaders<T extends Response>(response: T): T {
  for (const [name, value] of Object.entries(PUBLIC_HEADERS)) response.headers.set(name, value);
  return response;
}

export function publicJson(body: unknown, status = 200): NextResponse {
  return applyPublicHeaders(NextResponse.json(body, { status }));
}

/** The one not-found answer: identical for every reason, no body detail. */
export function publicNotFound(): NextResponse {
  return applyPublicHeaders(new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } }));
}

export function publicUnavailable(): NextResponse {
  return applyPublicHeaders(
    new NextResponse('Unavailable', { status: 503, headers: { 'Content-Type': 'text/plain' } }),
  );
}

export function publicRateLimited(error: RateLimitExceededError): NextResponse {
  return applyPublicHeaders(
    NextResponse.json(
      { error: 'rate_limited' },
      { status: 429, headers: { 'Retry-After': String(Math.max(1, Math.ceil(error.retryAfterSeconds))) } },
    ),
  );
}

/** A generic failure that never carries an error message. */
export function publicServerError(): NextResponse {
  return publicJson({ error: 'unavailable' }, 500);
}

/** Read one cookie value out of a raw Cookie header. */
export function readCookie(header: string | null, name: string): string | undefined {
  if (header === null) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return undefined;
}

/** Match the public host, including port, when TLS terminates at a proxy. */
export function isSameOrigin(origin: string | null, host: string | null, forwardedHost: string | null): boolean {
  if (origin === null) return false;
  try {
    const parsed = new URL(origin);
    const target = forwardedHost !== null ? forwardedHost.split(',')[0]?.trim() : host;
    if (parsed.origin === 'null' || !target || /[\s/@?#\\]/.test(target)) return false;
    return parsed.host === new URL(`${parsed.protocol}//${target}`).host;
  } catch {
    return false;
  }
}

/** Bound bytes consumed even if Content-Length is absent or dishonest. */
export async function readLimitedBody(request: Request, maxBytes: number): Promise<string | null> {
  const length = request.headers.get('content-length');
  if (length !== null && Number(length) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (reader === undefined) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}
