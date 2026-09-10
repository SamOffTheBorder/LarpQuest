import Link from 'next/link';

import { getUser } from '@/lib/auth';
import { getProfile } from '@/lib/engine/profiles';
import { StoryForgeMark } from '@/components/storyforge-mark';
import { UserMenu } from '@/components/user-menu';
import { MobileNav } from '@/components/mobile-nav';
import { buttonVariants } from '@/components/ui/button';

export async function AppHeader() {
  const user = await getUser();
  const profile = user !== null ? await getProfile(user.id) : null;

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href={user !== null ? '/stories' : '/'}
          aria-label="StoryForge home"
          className="flex min-w-0 items-center gap-2"
        >
          <StoryForgeMark className="size-6 text-primary" />
          <span className="font-heading truncate text-sm font-semibold tracking-wide text-foreground">
            StoryForge
          </span>
        </Link>
        {user !== null ? (
          <div className="flex items-center gap-1">
            <nav aria-label="Primary" className="hidden items-center gap-1 sm:flex">
              <Link href="/stories" className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                Stories
              </Link>
              <Link href="/universes/marketplace" className="rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                Universes
              </Link>
            </nav>
            <UserMenu displayName={profile?.username ?? user.email ?? 'Account'} />
            <MobileNav signedIn />
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link href="/universes/marketplace" className="hidden rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground sm:inline-flex">
              Browse universes
            </Link>
            <Link href="/sign-in" className={buttonVariants({ variant: 'outline', size: 'sm' })}>Sign in</Link>
            <MobileNav />
          </div>
        )}
      </div>
    </header>
  );
}
