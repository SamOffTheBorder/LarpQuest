'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckIcon } from 'lucide-react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  DEFAULT_LOOK_ID,
  LOOKS,
  applyLookToDom,
  nextLookIndex,
  readStoredLook,
  readStoredReduceMotion,
  tierLabel,
  writeStoredLook,
  writeStoredReduceMotion,
} from '@/lib/looks';

/** Look + reduce-motion chooser. Per-browser (localStorage); nothing is saved server-side. */
export function LookPicker() {
  const [lookId, setLookId] = useState(DEFAULT_LOOK_ID);
  const [reduce, setReduce] = useState(false);
  const [saved, setSaved] = useState(true);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Read storage after mount so server and first client render match.
  useEffect(() => {
    const id = readStoredLook();
    const motion = readStoredReduceMotion();
    setLookId(id);
    setReduce(motion);
    applyLookToDom(id, motion);
  }, []);

  function choose(id: string) {
    setLookId(id);
    applyLookToDom(id, reduce);
    setSaved(writeStoredLook(id));
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const next = nextLookIndex(index, e.key, LOOKS.length);
    if (next === null) return;
    e.preventDefault();
    const target = LOOKS[next];
    if (target === undefined) return;
    choose(target.id);
    buttons.current[next]?.focus();
  }

  function toggleReduce(on: boolean) {
    setReduce(on);
    applyLookToDom(lookId, on);
    setSaved(writeStoredReduceMotion(on));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Look</CardTitle>
        <p className="text-sm text-muted-foreground">
          Try a different look for the whole site. Saved in this browser only. The animated looks are
          samples of what a paid look could be; nothing is paid or locked.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Look">
          {LOOKS.map((look, index) => {
            const selected = look.id === lookId;
            const label = tierLabel(look);
            return (
              <button
                key={look.id}
                type="button"
                role="radio"
                aria-checked={selected}
                ref={(el) => {
                  buttons.current[index] = el;
                }}
                tabIndex={selected ? 0 : -1}
                onKeyDown={(e) => onKeyDown(e, index)}
                onClick={() => choose(look.id)}
                className={cn(
                  'flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors hover:bg-muted',
                  selected ? 'border-primary ring-2 ring-primary/40' : 'border-border',
                )}
              >
                <span
                  aria-hidden
                  className="relative flex h-10 w-full items-end overflow-hidden rounded-md border border-border"
                  style={{ background: look.swatch[0] }}
                >
                  <span className="absolute left-2 top-1.5 text-xs font-semibold" style={{ color: look.swatch[1] }}>
                    Aa
                  </span>
                  <span className="h-1.5 w-full" style={{ background: look.swatch[2] }} />
                </span>
                <span className="flex items-center justify-between gap-2 text-sm font-medium">
                  {look.name}
                  {selected ? <CheckIcon className="size-4 text-primary" aria-label="Selected" /> : null}
                </span>
                <span className="text-xs text-muted-foreground">{look.description}</span>
                {label !== null ? (
                  <span className="w-fit rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                    {label}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={reduce}
            onChange={(e) => toggleReduce(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Reduce motion (stops all look animations)
        </label>
        {!saved ? (
          <p className="text-xs text-muted-foreground">
            This browser blocks storage, so your choice applies to this page only.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
