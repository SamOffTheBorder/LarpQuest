'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { MenuIcon, XIcon } from 'lucide-react';

import {
  storyIdFromPathname,
  storySectionHref,
  visibleStorySections,
} from '@/lib/story-sections';

export function MobileNav({ signedIn = false }: { signedIn?: boolean }) {
  const pathname = usePathname();
  const storyId = storyIdFromPathname(pathname);
  // The menu is open only for the path it was opened on, so navigating (which
  // changes the pathname) closes it without an effect.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;
  // The header sits outside the story layout and does not know the member's
  // role, so inside a story it lists only the sections every member sees.
  // GM-only sections are in the story shell's own section row.
  const storySections = storyId !== null && signedIn ? visibleStorySections('player') : [];

  return (
    <details
      className="group relative sm:hidden"
      open={open}
      onToggle={(event) => setOpenPath(event.currentTarget.open ? pathname : null)}
    >
      <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
        <MenuIcon className="size-5 group-open:hidden" aria-hidden="true" />
        <XIcon className="hidden size-5 group-open:block" aria-hidden="true" />
        <span className="sr-only">Open navigation</span>
      </summary>
      <div
        onClick={() => setOpenPath(null)}
        className="absolute right-0 top-11 z-50 min-w-48 rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-xl"
      >
        {storyId !== null && storySections.length > 0 && (
          <>
            <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">This story</p>
            {storySections.map((section) => (
              <Link
                key={section.path}
                href={storySectionHref(storyId, section)}
                className="block rounded-lg px-3 py-2 hover:bg-muted"
              >
                {section.label}
              </Link>
            ))}
            <div className="my-1 border-t border-border" />
          </>
        )}
        {signedIn && (
          <>
            <Link href="/stories" className="block rounded-lg px-3 py-2 hover:bg-muted">Stories</Link>
            <Link href="/stories/new" className="block rounded-lg px-3 py-2 hover:bg-muted">New story</Link>
          </>
        )}
        <Link href="/universes/marketplace" className="block rounded-lg px-3 py-2 hover:bg-muted">Browse universes</Link>
        {signedIn && <Link href="/settings/appearance" className="block rounded-lg px-3 py-2 hover:bg-muted">Settings</Link>}
      </div>
    </details>
  );
}
