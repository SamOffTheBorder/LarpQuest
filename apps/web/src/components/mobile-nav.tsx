'use client';

import Link from 'next/link';
import { MenuIcon, XIcon } from 'lucide-react';

export function MobileNav({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <details className="relative sm:hidden">
      <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
        <MenuIcon className="size-5 group-open:hidden" aria-hidden="true" />
        <XIcon className="hidden size-5" aria-hidden="true" />
        <span className="sr-only">Open navigation</span>
      </summary>
      <div className="absolute right-0 top-11 z-50 min-w-48 rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-xl">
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
