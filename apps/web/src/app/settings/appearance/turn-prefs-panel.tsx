'use client';

import { useState, useTransition } from 'react';
import { CheckIcon } from 'lucide-react';

import { persistTurnPrefsAction } from '@/lib/turn-prefs/actions';
import {
  characterActionHeading,
  type CharacterActionLabel,
} from '@/lib/turn-prefs/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const OPTIONS: { key: CharacterActionLabel; name: string }[] = [
  { key: 'player-prefixed', name: 'Player — Character action · Name' },
  { key: 'plain', name: 'Character action · Name' },
  { key: 'name-only', name: 'Name only' },
];

const SAMPLE_NAME = 'Sammy Uchiha';

export function TurnPrefsPanel({ initial }: { initial: CharacterActionLabel }) {
  const [label, setLabel] = useState<CharacterActionLabel>(initial);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function choose(next: CharacterActionLabel) {
    const prev = label;
    setLabel(next);
    setError(null);
    startTransition(async () => {
      try {
        await persistTurnPrefsAction(next);
      } catch {
        setLabel(prev);
        setError('Could not save that preference. Try again.');
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Character action label</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          How a character&rsquo;s action section is headed in the turn panel. Only you see
          your choice.
        </p>
        <div className="flex flex-col gap-2">
          {OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              disabled={pending}
              onClick={() => choose(option.key)}
              className={cn(
                'flex items-center justify-between rounded-lg border-2 px-3 py-2 text-left transition-colors',
                label === option.key ? 'border-primary' : 'border-border',
              )}
            >
              <span className="flex flex-col">
                <span className="text-xs font-medium">{option.name}</span>
                <span className="text-xs text-muted-foreground">
                  {characterActionHeading(option.key, SAMPLE_NAME)}
                </span>
              </span>
              {label === option.key && <CheckIcon className="size-4 text-primary" />}
            </button>
          ))}
        </div>
        {error !== null && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
