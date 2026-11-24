import type { Metadata } from 'next';

import { OverlayClient } from './overlay-client';

export const metadata: Metadata = {
  title: 'Poll overlay',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

const OVERLAY_STYLE =
  'html, body { background: transparent !important; overflow: hidden; } body > header, body > footer, header, footer { display: none !important; }';

/**
 * Overlay page for streaming software. Transparent, fixed 1280x720 layout that
 * scales to the window. The inline style hides the site header and footer and
 * clears the page background; nothing external is loaded.
 */
export default async function OverlayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <style>{OVERLAY_STYLE}</style>
      <OverlayClient token={token} />
    </>
  );
}
