"use client";

import { useEffect, useState } from "react";

/**
 * Sticky chapter navigator for the story page.
 *
 * The chapter list can get very long, and the only way to reach an early
 * chapter was to scroll the whole way. This gives a persistent jump list:
 * a sticky sidebar on wide screens, a sticky collapsible bar on narrow ones.
 * The entry for the chapter currently in the viewport is highlighted, tracked
 * with an IntersectionObserver over the `#chapter-<n>` anchors the page
 * renders — no scroll-position math, no effect on server rendering.
 */

export interface ChapterNavItem {
  id: string;
  turnNumber: number;
}

export function ChapterNav({ chapters }: { chapters: ChapterNavItem[] }) {
  const [activeTurn, setActiveTurn] = useState<number | null>(
    chapters[0]?.turnNumber ?? null,
  );
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (chapters.length === 0) return;

    const seen = new Map<number, number>(); // turnNumber -> intersectionRatio

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const turn = Number(entry.target.getAttribute("data-turn"));
          if (entry.isIntersecting) {
            seen.set(turn, entry.intersectionRatio);
          } else {
            seen.delete(turn);
          }
        }
        if (seen.size > 0) {
          // The topmost chapter that is currently on screen wins.
          const topmost = [...seen.keys()].sort((a, b) => b - a)[0];
          if (topmost !== undefined) setActiveTurn(topmost);
        }
      },
      { rootMargin: "-96px 0px -60% 0px", threshold: [0, 0.1, 0.5, 1] },
    );

    for (const chapter of chapters) {
      const el = document.getElementById(chapter.id);
      if (el !== null) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [chapters]);

  if (chapters.length === 0) return null;

  const jump = (id: string) => {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    setOpen(false);
  };

  return (
    <>
      {/* Wide screens: sticky sidebar rail. */}
      <div className="sticky top-24 hidden w-40 shrink-0 self-start rounded-md border bg-card lg:block">
        <div className="border-b px-3 py-2 text-sm font-semibold text-foreground">
          Chapters
        </div>
        <nav
          aria-label="Chapters"
          className="max-h-[calc(100vh-11rem)] overflow-y-auto p-2"
        >
        <ul className="flex flex-col">
          {chapters.map((chapter) => (
            <li key={chapter.id}>
              <button
                type="button"
                onClick={() => jump(chapter.id)}
                aria-current={
                  activeTurn === chapter.turnNumber ? "true" : undefined
                }
                className={[
                  "w-full rounded px-2 py-1 text-left text-sm transition-colors",
                  activeTurn === chapter.turnNumber
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                ].join(" ")}
              >
                Chapter {chapter.turnNumber}
              </button>
            </li>
          ))}
        </ul>
        </nav>
      </div>

      {/* Narrow screens: sticky collapsible bar that follows the scroll. */}
      <div className="sticky top-20 z-20 lg:hidden">
        <div className="rounded-md border bg-card/95 shadow-sm backdrop-blur">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium"
          >
            <span>
              {activeTurn !== null ? `Chapter ${activeTurn}` : "Chapters"}
              <span className="ml-2 font-normal text-muted-foreground">
                {chapters.length} total
              </span>
            </span>
            <ChevronIcon open={open} />
          </button>
          {open && (
            <ul className="max-h-64 overflow-y-auto border-t p-1">
              {chapters.map((chapter) => (
                <li key={chapter.id}>
                  <button
                    type="button"
                    onClick={() => jump(chapter.id)}
                    aria-current={
                      activeTurn === chapter.turnNumber ? "true" : undefined
                    }
                    className={[
                      "w-full rounded px-2 py-1.5 text-left text-sm transition-colors",
                      activeTurn === chapter.turnNumber
                        ? "bg-primary/10 font-medium text-primary"
                        : "hover:bg-muted",
                    ].join(" ")}
                  >
                    Chapter {chapter.turnNumber}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
