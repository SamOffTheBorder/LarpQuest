'use client';

import { useState, useTransition } from 'react';

import { setIllustrationAction } from '@/app/stories/[storyId]/illustration-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Per-story switch for chapter illustration (stories.turn_config.media.illustration). */
export function IllustrationSwitch({
  storyId,
  enabled,
  bridgeStep,
}: {
  storyId: string;
  enabled: boolean;
  /** Plain "bridge not running" message, shown only when the illustrator model needs the bridge and it is down. */
  bridgeStep?: string | undefined;
}) {
  const [on, setOn] = useState(enabled);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  function toggle() {
    startTransition(async () => {
      const result = await setIllustrationAction(storyId, !on);
      setMessage(result.message);
      if (result.status === 'ok') setOn(!on);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Chapter illustration</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Draws pictures for each chapter from its public text only. Images show beside the chapter. Pick the image model under Models (Antigravity runs on this computer).
        </p>
        <div className="flex items-center gap-3">
          <Button variant={on ? 'default' : 'outline'} size="sm" disabled={pending} onClick={toggle}>
            {pending ? 'Saving…' : on ? 'On (click to turn off)' : 'Off (click to turn on)'}
          </Button>
        </div>
        {bridgeStep !== undefined && <p className="text-sm text-destructive">{bridgeStep}</p>}
        {message !== null && <p className="text-xs text-muted-foreground">{message}</p>}
      </CardContent>
    </Card>
  );
}
