'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { VoiceLabWorkspace } from './workspace';

/**
 * Keeps the Voice Lab workspace mounted across story-section navigation. Rendered by the story layout
 * only for owner and GM. Nothing mounts (no iframe, sync or requests) until the Voice section is first
 * opened; after that it is hidden, not unmounted, on other sections. The layout keys it by story id.
 */
export function VoiceLabHost({ storyId, storyTitle }: { storyId: string; storyTitle: string }) {
  const pathname = usePathname();
  const base = `/stories/${storyId}/voice-lab`;
  const onVoice = pathname === base || pathname.startsWith(`${base}/`);
  const [opened, setOpened] = useState(false);
  if (onVoice && !opened) setOpened(true);
  if (!opened) return null;
  // `hidden` and `inert` keep it out of sight, focus order and the accessibility tree; no display class on this element.
  return <div hidden={!onVoice} inert={!onVoice}>
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4 sm:p-6"><VoiceLabWorkspace storyId={storyId} storyTitle={storyTitle} active={onVoice} /></main>
  </div>;
}
