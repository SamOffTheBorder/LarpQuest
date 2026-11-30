'use client';

import { useState, useTransition } from 'react';

import { setDiceEnabledAction } from '@/app/stories/[storyId]/dice-switch-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Per-story dice switch (stories.turn_config.dice.enabled). Off by default. */
export function DiceSwitch({ storyId, enabled }: { storyId: string; enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function toggle() {
    startTransition(async () => {
      const result = await setDiceEnabledAction(storyId, !on);
      setMessage(result.message);
      if (result.status === 'ok') setOn(!on);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dice</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Rolls dice for checks and free rolls. Off by default. Turning it off hides dice everywhere and keeps your resolution settings and past rolls.
        </p>
        <div className="flex items-center gap-3">
          <Button variant={on ? 'default' : 'outline'} size="sm" disabled={pending} onClick={toggle}>
            {pending ? 'Saving…' : on ? 'On (click to turn off)' : 'Off (click to turn on)'}
          </Button>
        </div>
        {message !== null && <p className="text-xs text-muted-foreground">{message}</p>}
      </CardContent>
    </Card>
  );
}
