'use client';

import { useState, useTransition } from 'react';

import { ImageModelLine } from '@/app/stories/[storyId]/image-model-line';
import type { IllustratorNote } from '@/lib/ai/illustrator-note';
import { setIllustrationAction, setImageStyleAction } from '@/app/stories/[storyId]/illustration-actions';
import { DEFAULT_IMAGE_STYLE, MAX_IMAGE_STYLE_LENGTH } from '@/lib/engine/image-style';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Per-story switch for chapter illustration (stories.turn_config.media.illustration). */
export function IllustrationSwitch({
  storyId,
  enabled,
  imageStyle = DEFAULT_IMAGE_STYLE,
  bridgeStep,
  imageNote,
}: {
  storyId: string;
  enabled: boolean;
  /** The story's stored art style (the default when none is set). */
  imageStyle?: string | undefined;
  /** Plain "bridge not running" message, shown only when the illustrator model needs the bridge and it is down. */
  bridgeStep?: string | undefined;
  imageNote?: IllustratorNote | undefined;
}) {
  const [on, setOn] = useState(enabled);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  // Empty when the story uses the default; the field then shows the default as its placeholder.
  const [style, setStyle] = useState(imageStyle === DEFAULT_IMAGE_STYLE ? '' : imageStyle);
  const [stylePending, startStyleTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const result = await setIllustrationAction(storyId, !on);
      setMessage(result.message);
      if (result.status === 'ok') setOn(!on);
    });
  }

  function saveStyle() {
    startStyleTransition(async () => {
      const result = await setImageStyleAction(storyId, style);
      setMessage(result.message);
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
        <div className="flex flex-col gap-1">
          <label htmlFor="image-style" className="text-sm font-medium">Art style</label>
          <p className="text-xs text-muted-foreground">
            Added to the start of every image so the look stays the same. Leave empty for the default.
          </p>
          <div className="flex items-center gap-2">
            <input
              id="image-style"
              type="text"
              value={style}
              maxLength={MAX_IMAGE_STYLE_LENGTH}
              placeholder={DEFAULT_IMAGE_STYLE}
              onChange={(event) => setStyle(event.target.value)}
              className="h-8 flex-1 rounded-md border bg-transparent px-2 text-sm"
            />
            <Button variant="outline" size="sm" disabled={stylePending} onClick={saveStyle}>
              {stylePending ? 'Saving…' : 'Save style'}
            </Button>
          </div>
        </div>
        <ImageModelLine storyId={storyId} note={imageNote} />
        {bridgeStep !== undefined && <p className="text-sm text-destructive">{bridgeStep}</p>}
        {message !== null && <p className="text-xs text-muted-foreground">{message}</p>}
      </CardContent>
    </Card>
  );
}
