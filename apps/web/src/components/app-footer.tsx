import Link from 'next/link';

export function AppFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {year} StoryForge</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-2">
          <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link>
          <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link>
          <Link href="/acceptable-use" className="hover:text-foreground hover:underline">Acceptable use</Link>
        </nav>
      </div>
    </footer>
  );
}
