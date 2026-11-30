'use client';

/**
 * Next 16 guide (preventing-flash-before-hydration): React warns in dev about
 * rendered <script> tags, so the type differs between server and client.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
